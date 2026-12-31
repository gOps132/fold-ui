import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { faked, lacking, readFont } from "../scripts/font-file.mjs";
import { asWoff, declaring, format12 } from "./fixtures/fonts.mjs";

const GEIST = readFileSync("node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf");
const MINCHO = readFileSync("app/fonts/shippori-mincho/600-latin.woff2");
/** One file for more than one weight. */
const CODE = readFileSync("app/fonts/m-plus-1-code/latin.woff2");

for (const [what, bytes] of [
  ["TTF", GEIST],
  ["OTF", Buffer.concat([Buffer.from("OTTO"), GEIST.subarray(4)])],
  ["WOFF", asWoff(GEIST)],
  ["WOFF2", MINCHO],
]) {
  test(`reads which characters a ${what} font has`, () => {
    const font = readFont(bytes);
    for (const c of "Hi©") assert.ok(font.has(c.codePointAt(0)), c);
    for (const c of "折\u035C\u{10FFFF}") assert.ok(!font.has(c.codePointAt(0)), c);
  });
}

test("reads a character table in format 12", () => {
  const font = readFont(format12(0x1f000, 0x1f010));
  assert.deepEqual([0x1efff, 0x1f000, 0x1f010, 0x1f011].map(font.has), [false, true, true, false]);
});

for (const [what, bytes] of [
  ["a font collection", Buffer.concat([Buffer.from("ttcf"), GEIST.subarray(4)])],
  ["a file that is not a font", Buffer.from('[{ "name": "hi" }]')],
  ["a font cut short", GEIST.subarray(0, 40)],
  ["a WOFF2 cut short", MINCHO.subarray(0, 200)],
  ["a font with no character table", Buffer.from(GEIST.toString("latin1").replace("cmap", "xmap"), "latin1")],
]) {
  test(`refuses ${what}`, () => {
    assert.throws(() => readFont(bytes), /collection|not a TTF, OTF, WOFF or WOFF2|could not be read/);
  });
}

test("a character passes composed or in parts, and spaces and invisible characters need nothing", () => {
  const only = (chars) => ({ has: (c) => chars.includes(String.fromCodePoint(c)) });
  assert.equal(lacking(only("é"), "e\u0301"), undefined);
  assert.equal(lacking(only("e\u0301"), "é"), undefined);
  assert.equal(lacking(only("H"), "H \u00A0\u200D\uFE0E\u00AD"), undefined);
  assert.equal(lacking(only("a"), "a\u035C"), "\u035C");
  assert.equal(lacking(only("a"), "a \u035C"), "\u035C");
  assert.equal(lacking(only("H"), "H折"), "折");
});

for (const [what, bytes, weight, style, expected] of [
  ["bold from a regular file", GEIST, 700, "normal", /weight 400.*700 was asked.*bold file/s],
  ["600, the first weight a browser thickens", GEIST, 600, "normal", /600 was asked/],
  ['"bold" from a regular file', GEIST, "bold", "normal", /weight 400/],
  ["italic from an upright file", GEIST, 400, "italic", /not italic.*italic file/s],
  ["oblique from an upright file", GEIST, 400, "oblique", /italic file/],
  ["a weight above a variable font's range", CODE, 900, "normal", /weights \d+ to \d+.*900 was asked/s],
  ["a weight below a variable font's range", CODE, 50, "normal", /50 was asked/],
  ["500, which no browser fakes", GEIST, 500, "normal"],
  ["a Medium file at the default weight", declaring(GEIST, { weight: 500 }), 400, "normal"],
  ["bold from a bold file", declaring(GEIST, { weight: 700 }), 700, "normal"],
  ["italic from an italic file", declaring(GEIST, { fsSelection: 1 }), 400, "italic"],
  ["italic from an oblique file", declaring(GEIST, { fsSelection: 1 << 9 }), 400, "italic"],
  ["a weight inside a variable font's range", CODE, 700, "normal"],
]) {
  test(`${expected ? "refuses" : "allows"} ${what}`, () => {
    const said = faked(readFont(bytes), weight, style);
    if (expected) assert.match(said, expected);
    else assert.equal(said, undefined);
  });
}
