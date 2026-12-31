import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { STAR } from "./fixtures/saved-drawings.mjs";
import { declaring } from "./fixtures/fonts.mjs";

const SCRIPT = join(process.cwd(), "scripts/save-folds.mjs");

/** A folder with a list in it, removed when the test ends. */
function project(t, entries, files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "save-folds-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  writeFileSync(join(dir, "folds.json"), JSON.stringify(entries));
  const run = (...args) =>
    spawnSync(process.execPath, [SCRIPT, join(dir, "folds.json"), ...args], { encoding: "utf8" });
  return { dir, run };
}

test("writes one saved fold per entry and prints its faces and sizes", (t) => {
  const { dir, run } = project(t, [{ name: "star", svg: "star.svg" }], { "star.svg": STAR });
  const out = run();
  assert.equal(out.status, 0, out.stderr);
  assert.equal(JSON.parse(readFileSync(join(dir, "star.fold.json"), "utf8")).format, 1);
  assert.match(out.stdout, /star: [\d,]+ paper faces, [\d.]+ kB, [\d.]+ kB gzip/);
  assert.doesNotMatch(out.stderr, /slowly/);
});

test("--check passes on what was just saved, writes nothing, and fails when the source changes", (t) => {
  const { dir, run } = project(t, [{ name: "star", svg: "star.svg" }], { "star.svg": STAR });
  assert.equal(run("--check").status, 1);
  assert.equal(existsSync(join(dir, "star.fold.json")), false);
  run();
  assert.equal(run("--check").status, 0);
  const before = readFileSync(join(dir, "star.fold.json"), "utf8");
  writeFileSync(join(dir, "star.svg"), STAR.replace("96 38", "96 30"));
  const out = run("--check");
  assert.equal(out.status, 1);
  assert.match(out.stderr, /star.fold.json does not match its source/);
  assert.equal(readFileSync(join(dir, "star.fold.json"), "utf8"), before);
});

test("warns about a drawing with more than 10,000 paper faces", async (t) => {
  const { saveFolds } = await import("../scripts/save-folds.mjs");
  const { dir } = project(t, [{ name: "star", svg: STAR }]);
  const said = [];
  const big = () => ({ format: 1, faces: 10001 });
  await saveFolds({ list: join(dir, "folds.json"), saveFold: big, log: () => {}, warn: (m) => said.push(m) });
  assert.match(said.join("\n"), /star has 10,001 paper faces.*slowly/);
});

for (const [what, entry, reason] of [
  ["an entry that is a file name", "star.svg", /Every entry must be an object/],
  ["an empty entry", null, /Every entry must be an object/],
  ["something that is not an SVG", { name: "word", svg: "Hello" }, /Give "svg" as SVG markup or a .svg file/],
  ["both an SVG and text", { name: "word", svg: STAR, text: "Hi", font: { file: "a.ttf" } }, /either "svg" or "text"/],
  ["neither an SVG nor text", { name: "word" }, /either "svg" or "text"/],
  ["empty text", { name: "word", text: "  ", font: { file: "a.ttf" } }, /"text" must be/],
  ["text without a font", { name: "word", text: "Hello" }, /font file/],
  ["a font name without a file", { name: "word", text: "Hi", font: "Arial" }, /font name.*depends on the computer/],
  ["a font family without a file", { name: "word", text: "Hi", font: { family: "Arial" } }, /depends on the computer/],
  ["emoji", { name: "word", text: "Hi 🦊", font: { file: "a.ttf" } }, /Emoji cannot be saved/],
  ["a font file that is not there", { name: "word", text: "Hi", font: { file: "gone.ttf" } }, /font file.*gone\.ttf.*does not exist/],
  ["cut mode", { name: "cut", svg: STAR, options: { morphMode: "cut" } }, /Cut mode cannot be saved/],
  ["a name that is a path", { name: "../out", svg: STAR }, /file name/],
]) {
  test(`refuses ${what}`, (t) => {
    const out = project(t, [entry]).run();
    assert.equal(out.status, 1);
    assert.match(out.stderr, reason);
  });
}

test("the saved folds of this site match their sources", () => {
  execFileSync(process.execPath, [SCRIPT, "app/_landing/folds/folds.json", "--check"], { stdio: "pipe" });
});

// ---- Text -------------------------------------------------------------------

/** A plain sans font every install of this repo has. */
const GEIST = "node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf";
/** "Hi" in that font, as the command recorded it. */
const DRAWN = readFileSync("tests/fixtures/drawn/hi-geist.drawing.json", "utf8");
const WORD = { name: "hi", text: "Hi", font: { file: "geist.ttf" } };
const chromiumHere = existsSync((await import("playwright")).chromium.executablePath());
const real = { skip: chromiumHere ? false : "Playwright's Chromium is not installed" };

/** A list with a word, its font, and no way to start a browser. */
function drawnProject(t, entry = WORD, files = { "hi.drawing.json": DRAWN }) {
  const made = project(t, [entry], files);
  writeFileSync(join(made.dir, "geist.ttf"), readFileSync(GEIST));
  const run = (...args) =>
    spawnSync(process.execPath, [SCRIPT, join(made.dir, "folds.json"), ...args], {
      encoding: "utf8",
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: join(made.dir, "no-browsers") },
    });
  return { ...made, run };
}

test("draws a word in headless Chromium, writes its drawing and its fold, and then checks them", real, (t) => {
  const { dir, run } = project(t, [WORD]);
  writeFileSync(join(dir, "geist.ttf"), readFileSync(GEIST));
  const out = run();
  assert.equal(out.status, 0, out.stderr);
  const drawn = JSON.parse(readFileSync(join(dir, "hi.drawing.json"), "utf8"));
  assert.equal(drawn.text, "Hi");
  assert.equal(drawn.weight, 400);
  assert.equal(drawn.style, "normal");
  assert.match(drawn.font, /^sha256:[0-9a-f]{64}$/);
  // Two letters: the H, and the stem and dot of the i, with capitals one EM tall.
  assert.equal(drawn.drawing.layers[0].rings.length, 3);
  assert.equal(drawn.drawing.coloured, false);
  const fold = JSON.parse(readFileSync(join(dir, "hi.fold.json"), "utf8"));
  assert.deepEqual(fold.labels, ["Square sheet", "Hi"]);
  assert.equal(run("--check").status, 0);
});

test("uses a drawing that already matches its entry, without a browser", (t) => {
  const { dir, run } = drawnProject(t);
  const out = run();
  assert.equal(out.status, 0, out.stderr);
  assert.equal(readFileSync(join(dir, "hi.drawing.json"), "utf8"), DRAWN);
  assert.ok(existsSync(join(dir, "hi.fold.json")));
  const checked = run("--check");
  assert.equal(checked.status, 0, checked.stderr);
});

for (const [what, change, reason] of [
  ["the text", ({ list }) => list({ ...WORD, text: "Ho" }), /hi\.drawing\.json does not match its entry/],
  ["the weight", ({ list }) => list({ ...WORD, font: { ...WORD.font, weight: 500 } }), /hi\.drawing\.json does not match/],
  ["the font file", ({ file }) => file("geist.ttf", (bytes) => Buffer.concat([bytes, Buffer.from([0])])), /hi\.drawing\.json does not match/],
  [
    "the drawing",
    ({ file }) =>
      file("hi.drawing.json", (bytes) => {
        const drawn = JSON.parse(bytes);
        drawn.drawing.layers[0].rings.pop();
        return JSON.stringify(drawn);
      }),
    /hi\.fold\.json does not match its source/,
  ],
  ["the drawing file going missing", ({ remove }) => remove("hi.drawing.json"), /hi\.drawing\.json is missing/],
  ["the fold going missing", ({ remove }) => remove("hi.fold.json"), /hi\.fold\.json does not match/],
]) {
  test(`--check fails after a change to ${what}, and writes nothing`, (t) => {
    const { dir, run } = drawnProject(t);
    assert.equal(run().status, 0);
    change({
      list: (entry) => writeFileSync(join(dir, "folds.json"), JSON.stringify([entry])),
      file: (name, edit) => writeFileSync(join(dir, name), edit(readFileSync(join(dir, name)))),
      remove: (name) => rmSync(join(dir, name)),
    });
    const held = () =>
      ["hi.drawing.json", "hi.fold.json"].map((name) => existsSync(join(dir, name)) && readFileSync(join(dir, name), "utf8"));
    const before = held();
    const out = run("--check");
    assert.equal(out.status, 1);
    assert.match(out.stderr, reason);
    assert.deepEqual(held(), before);
  });
}

for (const [what, entry, reason] of [
  ["a character the font lacks, which another font on the computer has", { ...WORD, text: "H折" }, /hi: geist\.ttf has no "折"/],
  ["a character no font has", { ...WORD, text: "H\u{E000}" }, /hi: geist\.ttf has no "\\u\{E000\}"/],
  ["a mark the font lacks, on a letter it has", { ...WORD, text: "a\u035C" }, /has no "\\u\{35C\}"/],
  ["a combining letter the font lacks", { ...WORD, text: "e\u0363" }, /has no "\\u\{363\}"/],
  ["a keycap the font lacks", { ...WORD, text: "1\u20E3" }, /has no "\\u\{20E3\}"/],
  ["a mark the font lacks, after a space", { ...WORD, text: "a \u035C" }, /has no "\\u\{35C\}"/],
  ["a font file that is not a font", { ...WORD, font: { file: "folds.json" } }, /folds\.json is not a TTF, OTF, WOFF or WOFF2/],
  ["bold from a regular file", { ...WORD, font: { ...WORD.font, weight: 700 } }, /geist\.ttf has weight 400 and 700 was asked.*bold file/],
  ["italic from an upright file", { ...WORD, font: { ...WORD.font, style: "italic" } }, /geist\.ttf is not italic.*italic file/],
]) {
  test(`refuses ${what}, before any browser`, (t) => {
    const { dir, run } = drawnProject(t, entry, {});
    const out = run();
    assert.equal(out.status, 1);
    assert.match(out.stderr, reason);
    assert.equal(existsSync(join(dir, "hi.drawing.json")), false);
  });
}

test("--check fails after a change to the style, and writes nothing", (t) => {
  // An italic file, so that both styles are its own.
  const { dir, run } = drawnProject(t);
  const italic = declaring(readFileSync(GEIST), { fsSelection: 1 });
  writeFileSync(join(dir, "geist.ttf"), italic);
  const drawn = { ...JSON.parse(DRAWN), font: `sha256:${createHash("sha256").update(italic).digest("hex")}` };
  writeFileSync(join(dir, "hi.drawing.json"), JSON.stringify(drawn));
  assert.equal(run().status, 0);
  writeFileSync(join(dir, "folds.json"), JSON.stringify([{ ...WORD, font: { ...WORD.font, style: "italic" } }]));
  const out = run("--check");
  assert.equal(out.status, 1);
  assert.match(out.stderr, /hi\.drawing\.json does not match its entry/);
});

test("accepts a sign the font has, though other fonts would draw it as an emoji", real, (t) => {
  const { dir, run } = project(t, [{ ...WORD, text: "©" }]);
  writeFileSync(join(dir, "geist.ttf"), readFileSync(GEIST));
  const out = run();
  assert.equal(out.status, 0, out.stderr);
  assert.ok(existsSync(join(dir, "hi.fold.json")));
});

test("a drawer whose library cannot be read fails with the cause, and can still be closed", real, async () => {
  const { openDrawer } = await import("../scripts/draw-text.mjs");
  const drawer = await openDrawer({ root: process.cwd(), library: "/no/such/library" });
  try {
    await assert.rejects(
      drawer.draw({ bytes: readFileSync(GEIST), file: "geist.ttf", text: "Hi", weight: 400, style: "normal" }),
      /ENOENT.*no\/such\/library/,
    );
  } finally {
    await drawer.close();
  }
});

test("a drawer refuses a word the browser would draw partly with another font", real, async () => {
  const { openDrawer } = await import("../scripts/draw-text.mjs");
  const drawer = await openDrawer({ root: process.cwd(), library: join(process.cwd(), "registry/fold-ui/lib/fold-ui/origami") });
  try {
    await assert.rejects(
      drawer.draw({ bytes: readFileSync(GEIST), file: "geist.ttf", text: "H折", weight: 400, style: "normal" }),
      /another font than geist\.ttf for "H折"/,
    );
  } finally {
    await drawer.close();
  }
});

test("finds clipper2-ts whatever its entry file is called", real, async (t) => {
  const { openDrawer } = await import("../scripts/draw-text.mjs");
  const { dir } = project(t, []);
  const installed = join(dir, "node_modules/clipper2-ts");
  cpSync("node_modules/clipper2-ts", installed, { recursive: true, dereference: true });
  renameSync(join(installed, "dist/index.js"), join(installed, "dist/entry.js"));
  writeFileSync(join(installed, "package.json"), '{ "name": "clipper2-ts", "type": "module", "main": "dist/entry.js" }');
  symlinkSync(join(process.cwd(), "node_modules/playwright"), join(dir, "node_modules/playwright"));
  const drawer = await openDrawer({ root: dir, library: join(process.cwd(), "registry/fold-ui/lib/fold-ui/origami") });
  try {
    const drawing = await drawer.draw({ bytes: readFileSync(GEIST), file: "geist.ttf", text: "Hi", weight: 400, style: "normal" });
    assert.equal(drawing.layers[0].rings.length, 3);
  } finally {
    await drawer.close();
  }
});

/** The names and contents of everything in a folder. */
const held = (dir) => Object.fromEntries(readdirSync(dir).map((name) => [name, readFileSync(join(dir, name), "utf8")]));

for (const [what, entry, drawing, reason, saveFold] of [
  ["cut mode", { ...WORD, options: { morphMode: "cut" } }, undefined, /hi: Cut mode cannot be saved/],
  ["perLetter in its options", { ...WORD, options: { perLetter: true } }, undefined, /hi: "Hi" cannot be saved letter by letter/],
  ["perLetter on the entry", { ...WORD, perLetter: true }, undefined, /cannot be saved letter by letter/],
  ["a coloured drawing", WORD, { layers: [{ rings: [[[0, 0], [1, 0], [1, 1]]] }], width: 1, coloured: true }, /hi: Emoji cannot be saved/],
  ["a drawing with no rings", WORD, { layers: [{ rings: [] }], width: 1, coloured: false }, /without its drawing/],
  ["a drawing with no layers", WORD, { layers: [], width: 1, coloured: false }, /without its drawing/],
  ["a fold that cannot be worked out", WORD, JSON.parse(DRAWN).drawing, /hi: no fold/, () => { throw new Error("no fold"); }],
]) {
  test(`writes and changes no file for a word with ${what}`, async (t) => {
    const { saveFolds } = await import("../scripts/save-folds.mjs");
    // An old drawing of another word, which must be left as it is.
    const { dir } = drawnProject(t, entry, { "hi.drawing.json": '{ "text": "Ho" }' });
    const before = held(dir);
    let opened = 0;
    const openDrawer = async () => (opened++, { draw: async () => drawing, close: async () => {} });
    await assert.rejects(saveFolds({ list: join(dir, "folds.json"), openDrawer, saveFold, log: () => {}, warn: () => {} }), reason);
    assert.deepEqual(held(dir), before);
    // What the entry alone shows to be refused starts no browser.
    assert.equal(opened, drawing ? 1 : 0);
  });
}

test("a drawing file with no rings does not count as the word drawn", (t) => {
  const empty = { ...JSON.parse(DRAWN), drawing: { layers: [{ rings: [] }], width: 1, coloured: false } };
  const { run } = drawnProject(t, WORD, { "hi.drawing.json": JSON.stringify(empty) });
  const out = run("--check");
  assert.equal(out.status, 1);
  assert.match(out.stderr, /hi\.drawing\.json does not match its entry/);
});

test("warns that a heavy word animates slowly on phones, and says what helps", async (t) => {
  const { saveFolds } = await import("../scripts/save-folds.mjs");
  const { dir } = drawnProject(t);
  const said = [];
  const big = () => ({ format: 1, faces: 10001 });
  await saveFolds({ list: join(dir, "folds.json"), saveFold: big, log: () => {}, warn: (m) => said.push(m) });
  assert.match(said.join("\n"), /hi has 10,001 paper faces.*slowly on phones.*fewer letters.*plainer font.*"startShape": "strip"/s);
});

test("says how to install Chromium when Playwright has none", (t) => {
  const { run } = drawnProject(t, WORD, {});
  const out = run();
  assert.equal(out.status, 1);
  assert.match(out.stderr, /Chromium.*not installed.*npx playwright install chromium/);
});

/** The command in a project of its own, whose Playwright, if it has one, only says it was loaded. */
function elsewhere(t, entries, playwright) {
  const made = project(t, entries);
  const home = join(made.dir, "app");
  cpSync("scripts", join(home, "scripts"), { recursive: true });
  cpSync("registry/fold-ui/lib", join(home, "lib"), { recursive: true });
  mkdirSync(join(home, "node_modules"));
  for (const name of ["clipper2-ts", "earcut"]) symlinkSync(join(process.cwd(), "node_modules", name), join(home, "node_modules", name));
  if (playwright) {
    mkdirSync(join(home, "node_modules/playwright"));
    writeFileSync(join(home, "node_modules/playwright/index.js"), 'throw new Error("Playwright was loaded");');
  }
  const run = () =>
    spawnSync(process.execPath, [join(home, "scripts/save-folds.mjs"), join(made.dir, "folds.json")], { encoding: "utf8" });
  return { ...made, run };
}

test("says how to install Playwright when the project has none", (t) => {
  const { dir, run } = elsewhere(t, [WORD], false);
  writeFileSync(join(dir, "geist.ttf"), readFileSync(GEIST));
  const out = run();
  assert.equal(out.status, 1);
  assert.match(out.stderr, /needs Playwright.*npm install -D playwright && npx playwright install chromium/s);
});

test("a list of SVG drawings, and of words already drawn, never loads Playwright", (t) => {
  const { dir, run } = elsewhere(t, [{ name: "star", svg: STAR }, WORD], true);
  writeFileSync(join(dir, "geist.ttf"), readFileSync(GEIST));
  writeFileSync(join(dir, "hi.drawing.json"), DRAWN);
  const out = run();
  assert.equal(out.status, 0, out.stderr);
});
