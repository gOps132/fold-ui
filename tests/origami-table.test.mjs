import assert from "node:assert/strict";
import { test } from "node:test";
import { compileChain } from "../registry/fold-ui/lib/fold-ui/origami/chain.ts";
import { map } from "../registry/fold-ui/lib/fold-ui/origami/geometry.ts";
import { standardTarget, svgTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { configJSON, reactSnippet } from "../lib/playground-export.ts";
import { FIX } from "./fixtures/uncut-shapes.mjs";

const compile = (names, options) =>
  compileChain([standardTarget(options.startShape ?? "square"), ...names.map((n) => svgTarget(FIX[n], {}, n))], options);
const cornersOf = (frame) => frame.panels.map((p) => p.poly.map((q) => map(p.pose, q)));
const lowest = (frame) => cornersOf(frame).flat().reduce((low, p) => Math.min(low, p[2]), Infinity);

/** Every fixture from the square, and two from each other start. */
const CASES = [
  ...Object.keys(FIX).map((name) => [name, "square"]),
  ...["strip", "circle"].flatMap((start) => ["heart", "star"].map((name) => [name, start])),
];

for (const [name, startShape] of CASES)
  test(`${name} from a ${startShape} folds on the table, never through it`, () => {
    const air = compile([name], { startShape });
    const table = compile([name], { startShape, surface: "table" });
    assert.equal(table.surface, "table");
    for (let k = 0; k <= 200; k++) {
      // All the paper at every tenth moment, the paper that is drawn at the rest.
      const low = lowest(table.evaluate(k / 200, undefined, k % 10 > 0));
      assert.ok(Math.abs(low) < 1e-6, `lowest point ${low} at ${k / 200}`);
    }

    // The folds are the ones made in the air: the paper is only held differently as a whole, so
    // every distance is kept. Hinges stay joined and no paper starts passing through paper.
    for (const t of [0.13, 0.37, 0.62, 0.88]) {
      const [a, b] = [air, table].map((c) => cornersOf(c.evaluate(t, undefined, true)).flat());
      assert.equal(a.length, b.length);
      for (let i = 0; i < a.length; i++) {
        const j = (i * 7 + 3) % a.length;
        const [p, q] = [a, b].map((c) => Math.hypot(...c[i].map((v, k) => v - c[j][k])));
        assert.ok(Math.abs(p - q) < 1e-6, `a distance changed at ${t}`);
      }
    }

    // The figure ends exactly where it did.
    const [a, b] = [air, table].map((c) => c.evaluate(1, undefined, true));
    const [p, q] = [a, b].map((f) => cornersOf(f).flat());
    p.forEach((v, i) => assert.ok(Math.hypot(v[0] - q[i][0], v[1] - q[i][1]) < 1e-6));
    assert.deepEqual(b.panels.map((x) => x.layer), a.panels.map((x) => x.layer));
  });

test("a chain stays on the table from one figure to the next, without a jump", () => {
  const chain = compile(["apple", "star"], { surface: "table" });
  let before;
  for (let k = 0; k <= 800; k++) {
    const frame = chain.evaluate((k / 800) * chain.maxProgress, undefined, true);
    assert.ok(Math.abs(lowest(frame)) < 1e-6);
    // Two figures are creased differently, so the outline is compared where one takes over.
    const box = cornersOf(frame).flat().reduce(
      (b, [x, y, z]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y), Math.max(b[4], z)],
      [Infinity, Infinity, -Infinity, -Infinity, 0],
    );
    if (before) box.forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 6, `moved ${v - before[i]} at ${k}`));
    before = box;
  }
});

test("there is no table unless asked for, and none in cut mode", () => {
  assert.equal(compile(["heart"], {}).surface, "none");
  const [plain, cut] = [{}, { surface: "table" }].map((o) => compile(["heart"], { morphMode: "cut", ...o }));
  assert.equal(cut.surface, "none");
  assert.deepEqual(cut.evaluate(0.4).panels, plain.evaluate(0.4).panels);
});

test("exports name the surface only when there is one", () => {
  const source = { scene: { text: "", mode: "fold" }, theme: { id: "1", name: "One" }, svg: FIX.heart };
  assert.doesNotMatch(reactSnippet(source) + configJSON(source), /surface/);
  assert.match(reactSnippet({ ...source, surface: "table" }), / surface="table"/);
  assert.equal(JSON.parse(configJSON({ ...source, surface: "table" })).surface, "table");
});
