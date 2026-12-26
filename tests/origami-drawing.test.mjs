import assert from "node:assert/strict";
import test from "node:test";
import { drawingRegions, drawingStrips } from "../registry/fold-ui/lib/fold-ui/origami/drawing.ts";
import { DRAWING, OrigamiEngine, presets } from "../registry/fold-ui/lib/fold-ui/origami/engine.ts";
import { compileFromStandardStart, svgTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`;
const ARROW = svg('<path d="M10 40H55V15L92 50L55 85V60H10Z"/>');
const TWO = svg('<rect width="50" height="100" fill="#c0392b"/><rect x="50" width="50" height="100" fill="#2980b9"/>');

test("a drawing becomes real strips with somewhere to fold", () => {
  const glyph = drawingStrips({ svg: ARROW });
  assert.ok(glyph.strips.length >= 1);
  assert.ok(glyph.strips.some((strip) => strip.panels.length > 1), "at least one strip folds");
});

test("a drawing keeps its colours only when asked", () => {
  assert.equal(new Set(drawingRegions({ svg: TWO }).regions.map((r) => r.color)).size, 2);
  assert.equal(drawingStrips({ svg: TWO, preserveColors: true }).preserveColors, true);
  assert.ok(!drawingStrips({ svg: TWO }).preserveColors);
});

test("artwork that can't be read is a plain sheet, not a crash", () => {
  for (const bad of ["", "not svg", svg("")]) assert.ok(drawingStrips({ svg: bad }).strips.length >= 1);
});

test("a scene folds one drawing in place of its text, and saves it", () => {
  const engine = new OrigamiEngine({ ...presets[Object.keys(presets)[0]], text: "Folded drawing", drawing: { svg: ARROW } });
  assert.deepEqual(engine.glyphs.map((g) => g.char ?? g), [DRAWING]);
  assert.deepEqual(engine.toJSON().scene?.drawing ?? engine.toJSON().drawing, { svg: ARROW });
});

test("a scene with a broken drawing is refused", () => {
  const scene = { ...presets[Object.keys(presets)[0]], text: "a" };
  assert.doesNotThrow(() => new OrigamiEngine(scene));
  for (const drawing of [{}, { svg: 4 }, "x"]) assert.throws(() => new OrigamiEngine({ ...scene, drawing }));
});

test("a long figure folds from one uncut strip in a single go", () => {
  const LONG = svg('<path d="M0 40H100V43H0Z"/>');
  const program = compileFromStandardStart(svgTarget(LONG), { startShape: "strip" });
  assert.equal(program.phases.length, 1);
  assert.ok(Math.abs(program.totalArea - 10000) < 1e-3);
  assert.equal(compileFromStandardStart(svgTarget(ARROW), { startShape: "strip" }).phases.length > 1, true, "a square figure goes by way of a square");
});

test("a long figure keeps every stroke when it is cut from a strip", () => {
  const F = (x) => `M${x} 0h50v12h-36v22h30v12h-30v34h-14z`;
  const O = (x) => `M${x + 25} 20a25 30 0 1 1 -.1 0z M${x + 25} 34a12 16 0 1 0 .1 0z`;
  const word = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 80"><path fill-rule="evenodd" d="${[0, 1, 2].map((i) => F(i * 130) + O(i * 130 + 65)).join(" ")}"/></svg>`;
  const area = (p) => Math.abs(p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - a[1] * p[(i + 1) % p.length][0], 0)) / 2;
  const { sheet } = compileFromStandardStart(svgTarget(word), { startShape: "strip", morphMode: "cut" }).phases[0];
  const [x0, y0, x1, y1] = sheet.endBounds;
  assert.ok(x1 - x0 > 200, `the word is ${x1 - x0} units wide on a strip of 500`);
  // Three F bars, 12 of 80 tall: the figure's share of its box drops when a bar goes missing.
  const drawn = 3 * (50 * 12 + 14 * 68 + 30 * 12 + Math.PI * (25 * 30 - 12 * 16));
  const share = sheet.panels.filter((p) => p.cutRole !== "exit").reduce((s, p) => s + area(p.poly), 0) / ((x1 - x0) * (y1 - y0));
  assert.ok(Math.abs(share - drawn / (375 * 80)) < 0.02, `share ${share} against ${drawn / (375 * 80)}`);
});

test("a drawing that cannot be read says so and folds as a plain square", () => {
  for (const bad of ["<svg", svg(""), ""]) {
    const { regions, warnings } = drawingRegions({ svg: bad });
    assert.equal(regions.length, 1);
    assert.match(warnings.join(), /no filled or stroked area/);
  }
  assert.deepEqual(drawingRegions({ svg: ARROW }).warnings, []);
});
