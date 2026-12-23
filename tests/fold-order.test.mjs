import { test } from "node:test";
import assert from "node:assert/strict";
import { presets } from "../registry/fold-ui/lib/fold-ui/origami/engine";
import { EM, chain, plan, planWord } from "../registry/fold-ui/lib/fold-ui/origami/layout";
import { buildMesh } from "../registry/fold-ui/lib/fold-ui/origami/mesh";
import { designed } from "../registry/fold-ui/lib/fold-ui/origami/strip";
import { crossings } from "./helpers/crossings.mjs";

const scene = { ...presets.crisp, angle: 180 };
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const ring = (cx, cy, r, n = 28) =>
  Array.from({ length: n }, (_, i) => [
    cx + r * Math.cos((i / n) * 2 * Math.PI),
    cy + r * Math.sin((i / n) * 2 * Math.PI),
  ]);
const outlines = {
  ring: [ring(50, 50, 48), ring(50, 50, 28).reverse()],
  comb: [
    [[0, 0], [90, 0], [90, 80], [74, 80], [74, 16], [53, 16], [53, 80], [37, 80], [37, 16], [16, 16], [16, 80], [0, 80]],
  ],
  frame: [box(0, 0, 90, 90), box(20, 20, 50, 50).reverse()],
};
const meshes = Object.entries(outlines).map(([name, contours]) => [
  name,
  buildMesh([{ rings: contours, color: "#a62c37" }], { maxPanels: 280 }),
]);
const letters = [..."abcdefghijklmnopqrstuvwxyz"].map((c) => [c, designed(c, EM)]);

function through(glyph, visit) {
  const { placements } = plan(glyph);
  glyph.strips.forEach((strip, i) => {
    for (let f = 0; f <= 60; f++) visit(chain(strip, placements[i].root, f / 60, scene), f / 60);
  });
}

test("paper never passes through itself on the way from folded to flat", () => {
  for (const [name, glyph] of [...meshes, ...letters])
    through(glyph, (pieces, t) =>
      assert.equal(crossings(pieces), 0, `${name} passes through itself at ${t}`),
    );
});

test("every figure still ends flat, with all of its panels in place", () => {
  for (const [name, glyph] of [...meshes, ...letters]) {
    const { placements } = plan(glyph);
    glyph.strips.forEach((strip, i) => {
      const pieces = chain(strip, placements[i].root, 1, scene);
      assert.equal(pieces.length, strip.panels.length, name);
      if (strip.parents)
        for (const { pose } of pieces) {
          assert.ok(Math.abs(pose[2][2] - 1) < 1e-9, `${name} is not flat`);
          assert.ok(Math.hypot(...pose[3]) < 1e-6, `${name} has moved`);
        }
    });
  }
});

test("a letter inside a word folds in the same order as on its own", () => {
  const f = designed("f", EM);
  const word = planWord([designed("o", EM), f]);
  const alone = plan(f);
  const turns = (l, i, t) =>
    chain(l.glyph.strips[i], l.placements[i].root, t, scene).map(({ pose }) => pose[2]);
  const from = word.glyph.strips.length - f.strips.length;
  f.strips.forEach((_, i) => {
    if (word.placements[from + i].root !== alone.placements[i].root) return;
    for (const t of [0.2, 0.5, 0.8])
      turns(alone, i, t).forEach((n, k) =>
        n.forEach((v, a) => assert.ok(Math.abs(v - turns(word, from + i, t)[k][a]) < 1e-9)),
      );
  });
});
