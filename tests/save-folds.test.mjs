import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { STAR } from "./fixtures/saved-drawings.mjs";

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
  ["text", { name: "word", text: "Hello" }, /Text and emoji cannot be saved/],
  ["something that is not an SVG", { name: "word", svg: "Hello" }, /Text and emoji cannot be saved/],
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
