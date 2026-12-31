#!/usr/bin/env node
/**
 * Works out the folds of drawings that never change, so a page can play them without the solver.
 *
 *   node scripts/save-folds.mjs [folds.json] [--check]
 *
 * The list is JSON: [{ "name": "star", "svg": "star.svg", "options": {} }]. `svg` is markup, or a
 * file beside the list, and `options` are the solve options of createOrigami (startShape, fidelity,
 * preserveColors). Each entry is written to `<name>.fold.json` beside the list.
 *
 * A word is { "name": "hello", "text": "Hello", "font": { "file": "fonts/A.ttf", "weight": 400,
 * "style": "normal" } }, with `file` relative to the list. It is first drawn in Playwright's headless
 * Chromium and written to `<name>.drawing.json`, then folded from that file. A drawing that still
 * matches its entry is used again without a browser.
 *
 * `--check` writes nothing, starts no browser and exits 1 when a saved file does not match its
 * source.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { faked, lacking, readFont } from "./font-file.mjs";

const SLOW = 10_000;
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const LIBRARIES = ["lib", "src/lib", "registry/fold-ui/lib"].map((dir) => join(ROOT, dir, "fold-ui/origami/save.ts"));

let typeScriptLoads = false;

/** Lets Node 22 load the solver's TypeScript, with imports that name no extension. */
function loadTypeScript() {
  if (typeScriptLoads) return;
  typeScriptLoads = true;
  const found = (base) =>
    ["", ".ts", ".tsx", "/index.ts"].map((end) => base + end).find((file) => /\.tsx?$/.test(file) && existsSync(file));
  nodeModule.registerHooks({
    resolve(specifier, context, next) {
      const bases = specifier.startsWith("@/")
        ? [join(ROOT, specifier.slice(2)), join(ROOT, "src", specifier.slice(2))]
        : specifier.startsWith(".") && context.parentURL
          ? [fileURLToPath(new URL(specifier, context.parentURL))]
          : [];
      const file = bases.map(found).find(Boolean);
      return file ? { url: pathToFileURL(file).href, shortCircuit: true } : next(specifier, context);
    },
    load(url, context, next) {
      if (!url.endsWith(".ts")) return next(url, context);
      const source = nodeModule.stripTypeScriptTypes(readFileSync(fileURLToPath(url), "utf8"));
      return { format: "module", source, shortCircuit: true };
    },
  });
}

function library() {
  const entry = LIBRARIES.find((file) => existsSync(file));
  if (!entry) throw new Error(`The fold-ui library was not found. Looked for:\n  ${LIBRARIES.join("\n  ")}`);
  loadTypeScript();
  return dirname(entry);
}

const load = (file) => import(pathToFileURL(join(library(), file)).href);

/** The SVG markup of an entry, or its word and font. */
function sourceOf(entry, dir, checkWord) {
  if (typeof entry !== "object" || !entry) {
    throw new Error(`Every entry must be an object like { "name", "svg" }, not ${JSON.stringify(entry)}.`);
  }
  const { name, svg, text } = entry;
  if (typeof name !== "string" || !/^[\w-][\w.-]*$/.test(name)) {
    throw new Error(`Every entry needs a "name" that can be a file name, not ${JSON.stringify(name)}.`);
  }
  if ((svg === undefined) === (text === undefined)) {
    throw new Error(`${name}: Give either "svg" or "text".`);
  }
  if (svg !== undefined) {
    const markup = typeof svg === "string" ? svg.trim() : "";
    if (markup.startsWith("<")) return { svg: markup };
    if (markup.endsWith(".svg")) return { svg: readFileSync(resolve(dir, markup), "utf8").trim() };
    throw new Error(`${name}: Give "svg" as SVG markup or a .svg file, or "text" with a "font".`);
  }
  return wordOf(entry, dir, checkWord);
}

function wordOf({ name, text, font, perLetter, options }, dir, checkWord) {
  if (typeof text !== "string" || !text.trim()) throw new Error(`${name}: "text" must be the word to fold.`);
  try {
    checkWord(text, { morphMode: options?.morphMode, perLetter: perLetter || options?.perLetter });
  } catch (error) {
    throw new Error(`${name}: ${error.message}`);
  }
  if (typeof font === "string" || (font && !font.file)) {
    throw new Error(
      `${name}: A font name alone depends on the computer. Give "font" a font file: { "file": "fonts/A.ttf" }.`,
    );
  }
  if (!font) throw new Error(`${name}: "text" needs a font file: "font": { "file": "fonts/A.ttf" }.`);
  const path = resolve(dir, font.file);
  if (!existsSync(path)) throw new Error(`${name}: The font file ${font.file} does not exist.`);
  const bytes = readFileSync(path);
  const { file, weight = 400, style = "normal" } = font;
  checkFont(name, text, bytes, { file, weight, style });
  const hash = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
  return { file, bytes, made: { text, weight, style, font: hash } };
}

/** Refuses a font file that a browser would have to help out, with another font or by faking. */
function checkFont(name, text, bytes, { file, weight, style }) {
  let held;
  try {
    held = readFont(bytes);
  } catch (error) {
    throw new Error(`${name}: ${file} ${error.message}`);
  }
  const missing = lacking(held, text);
  if (missing !== undefined) {
    // A mark or a code with no picture of its own is named, not printed.
    const shown = /^[\p{C}\p{M}]/u.test(missing) ? `\\u{${missing.codePointAt(0).toString(16).toUpperCase()}}` : missing;
    throw new Error(`${name}: ${file} has no "${shown}". Use a font file that has every character of the text.`);
  }
  const why = faked(held, weight, style);
  if (why) throw new Error(`${name}: ${file} ${why}`);
}

/** The drawing in a drawing file, if it was made from what the entry says now. */
function matching(path, made) {
  try {
    const { drawing, ...from } = JSON.parse(readFileSync(path, "utf8"));
    const same = Object.entries(made).every(([key, value]) => from[key] === value);
    return same && drawing?.layers?.some((layer) => layer.rings?.length) ? drawing : undefined;
  } catch {
    return undefined;
  }
}

const kilobytes = (bytes) => `${(bytes / 1000).toFixed(1)} kB`;

/** What a heavy entry means for the visitor. It suggests only what has been measured to help. */
function slowness({ made }, startShape) {
  const limit = `Above ${SLOW.toLocaleString("en-US")}`;
  if (!made) return `${limit} a drawing animates slowly.`;
  const strip = startShape !== "strip" && [...made.text.trim()].length > 1;
  return (
    `${limit} a word animates slowly on phones. What helps: fewer letters or a plainer font` +
    (strip ? '; for a serif font, also "startShape": "strip" in "options".' : ".")
  );
}

/** Saves, or checks, every entry of a list. Returns the number of entries that do not match. */
export async function saveFolds({ list, check = false, saveFold, openDrawer, log = console.log, warn = console.warn }) {
  const dir = dirname(resolve(list));
  const entries = JSON.parse(readFileSync(list, "utf8"));
  if (!Array.isArray(entries)) throw new Error(`${list} must hold a list of { "name", "svg" } entries.`);
  const save = await load("save.ts");
  saveFold ??= save.saveFold;
  openDrawer ??= async (where) => (await import("./draw-text.mjs")).openDrawer(where);
  let stale = 0;
  let drawer;
  const out = (name, reason) => {
    stale++;
    warn(`${name} ${reason} Run the save command again, without --check.`);
  };

  /** What to fold for a word: its target and its drawing, drawn now if there is none yet. */
  async function word(name, { file: fontFile, bytes, made }) {
    const path = join(dir, `${name}.drawing.json`);
    let drawing = matching(path, made);
    let file;
    if (!drawing) {
      if (check) return out(`${name}.drawing.json`, existsSync(path) ? "does not match its entry." : "is missing.");
      try {
        drawer ??= await openDrawer({ root: ROOT, library: library() });
        drawing = await drawer.draw({ ...made, bytes, file: fontFile });
      } catch (error) {
        throw new Error(`${name}: ${error.message}`);
      }
      // Written only once it has folded, so that a refused word leaves no file.
      file = { path, text: `${JSON.stringify({ ...made, drawing })}\n` };
      // Fold what the file will hold, so that --check folds the same.
      drawing = JSON.parse(file.text).drawing;
    }
    const { drawingKey } = await load("glyph.ts");
    // The name only tells drawings apart: nothing is drawn with it here.
    const font = { family: "saved", weight: made.weight, style: made.style };
    return {
      file,
      target: { type: "text", text: made.text, font, label: made.text.trim() },
      drawings: [[drawingKey(made.text, font), drawing]],
    };
  }

  try {
    for (const entry of entries) {
      const source = sourceOf(entry, dir, save.checkWord);
      const { name } = entry;
      let fold;
      let drawn;
      if (source.svg !== undefined) fold = saveFold(source.svg, entry.options);
      else {
        const found = await word(name, source);
        if (!found) continue;
        try {
          fold = saveFold(found.target, { ...entry.options, drawings: found.drawings });
        } catch (error) {
          throw new Error(`${name}: ${error.message}`);
        }
        drawn = found.file;
      }
      const text = `${JSON.stringify(fold)}\n`;
      const file = join(dir, `${name}.fold.json`);
      const faces = fold.faces.toLocaleString("en-US");
      log(`${name}: ${faces} paper faces, ${kilobytes(Buffer.byteLength(text))}, ${kilobytes(gzipSync(text).length)} gzip`);
      if (fold.faces > SLOW) {
        warn(`Warning: ${name} has ${faces} paper faces. ${slowness(source, entry.options?.startShape)}`);
      }
      if (drawn) writeFileSync(drawn.path, drawn.text);
      if (!check) writeFileSync(file, text);
      else if (!existsSync(file) || readFileSync(file, "utf8") !== text) {
        out(`${name}.fold.json`, "does not match its source.");
      }
    }
  } finally {
    await drawer?.close();
  }
  return stale;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    const list = args.find((arg) => !arg.startsWith("--")) ?? "folds.json";
    process.exitCode = (await saveFolds({ list, check: args.includes("--check") })) ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
