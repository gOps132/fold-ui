#!/usr/bin/env node
/**
 * Works out the folds of drawings that never change, so a page can play them without the solver.
 *
 *   node scripts/save-folds.mjs [folds.json] [--check]
 *
 * The list is JSON: [{ "name": "star", "svg": "star.svg", "options": {} }]. `svg` is markup, or a
 * file beside the list, and `options` are the solve options of createOrigami (startShape, fidelity,
 * preserveColors). Each entry is written to `<name>.fold.json` beside the list. `--check` writes
 * nothing and exits 1 when a saved file does not match its source.
 */
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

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

async function solver() {
  const entry = LIBRARIES.find((file) => existsSync(file));
  if (!entry) throw new Error(`The fold-ui library was not found. Looked for:\n  ${LIBRARIES.join("\n  ")}`);
  loadTypeScript();
  return (await import(pathToFileURL(entry).href)).saveFold;
}

function sourceOf(entry, dir) {
  if (typeof entry !== "object" || !entry) {
    throw new Error(`Every entry must be an object like { "name", "svg" }, not ${JSON.stringify(entry)}.`);
  }
  const { name, svg, text } = entry;
  if (typeof name !== "string" || !/^[\w-][\w.-]*$/.test(name)) {
    throw new Error(`Every entry needs a "name" that can be a file name, not ${JSON.stringify(name)}.`);
  }
  const markup = typeof svg === "string" && svg.trim();
  if (text === undefined && markup && markup.startsWith("<")) return markup;
  if (text === undefined && markup && markup.endsWith(".svg")) return readFileSync(resolve(dir, markup), "utf8").trim();
  throw new Error(`${name}: Text and emoji cannot be saved. Give "svg" as SVG markup or a .svg file.`);
}

const kilobytes = (bytes) => `${(bytes / 1000).toFixed(1)} kB`;

/** Saves, or checks, every entry of a list. Returns the number of saved files that do not match. */
export async function saveFolds({ list, check = false, saveFold, log = console.log, warn = console.warn }) {
  const dir = dirname(resolve(list));
  const entries = JSON.parse(readFileSync(list, "utf8"));
  if (!Array.isArray(entries)) throw new Error(`${list} must hold a list of { "name", "svg" } entries.`);
  saveFold ??= await solver();
  let stale = 0;
  for (const entry of entries) {
    const fold = saveFold(sourceOf(entry, dir), entry.options);
    const text = `${JSON.stringify(fold)}\n`;
    const file = join(dir, `${entry.name}.fold.json`);
    const faces = fold.faces.toLocaleString("en-US");
    log(`${entry.name}: ${faces} paper faces, ${kilobytes(Buffer.byteLength(text))}, ${kilobytes(gzipSync(text).length)} gzip`);
    if (fold.faces > SLOW) {
      warn(`Warning: ${entry.name} has ${faces} paper faces. Above ${SLOW.toLocaleString("en-US")} a drawing animates slowly.`);
    }
    if (!check) writeFileSync(file, text);
    else if (!existsSync(file) || readFileSync(file, "utf8") !== text) {
      stale++;
      warn(`${entry.name}.fold.json does not match its source. Run the save command again, without --check.`);
    }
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
