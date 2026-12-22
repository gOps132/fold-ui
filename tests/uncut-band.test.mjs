/**
 * Band solver: one uncut square pleated into a strip and walked along the strokes of a shape.
 * Checks the fit at several sizes, that nothing is cut, and that the paper never passes
 * through itself while the turns fold.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { BandSheet, solveBand } from "../registry/fold-ui/lib/fold-ui/origami/band.ts";
import {
  normalizeRegionsToBox,
  resolveTarget,
  svgTarget,
} from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import { FIX } from "./fixtures/uncut-shapes.mjs";
import { runOracle } from "./helpers/final-pose-oracle.mjs";

const SQUARE = [[0, 0], [100, 0], [100, 100], [0, 100]];
const path = (d) => `<svg viewBox="0 0 100 100"><path fill-rule="evenodd" d="${d}"/></svg>`;

/** name -> [svg, lowest accepted predicted IoU] */
const SHAPES = {
  meta: [FIX.meta, 0.95],
  ring: [FIX.ring, 0.97],
  "letter-a": [FIX["letter-a"], 0.88],
  "star-evenodd": [FIX["star-evenodd"], 0.8],
  star: [FIX.star, 0.62],
  C: [path("M80 25A35 35 0 1 0 80 75L70 66A22 22 0 1 1 70 34Z"), 0.94],
  E: [path("M15 10H85V25H30V42H75V57H30V75H85V90H15Z"), 0.98],
  plus: [path("M42 10H58V42H90V58H58V90H42V58H10V42H42Z"), 0.98],
  frame: [path("M10 10H90V90H10ZM25 25V75H75V25Z"), 0.98],
  window: [path("M10 10H90V90H10ZM22 22V44H44V22ZM56 22V44H78V22ZM22 56V78H44V56ZM56 56V78H78V56Z"), 0.98],
  triangle: [path("M50 10L90 85H10ZM50 38L70 74H30Z"), 0.9],
  eight: [
    path(
      "M50 5a22 22 0 1 0 .01 0ZM50 16a11 11 0 1 1 -.01 0ZM50 45a25 25 0 1 0 .01 0ZM50 57a13 13 0 1 1 -.01 0Z",
    ),
    0.92,
  ],
};

const solve = (name, inset = 8, maxVerts = 72) => {
  const { regions } = resolveTarget(svgTarget(SHAPES[name][0], {}, name), {});
  const box = [inset, inset, 100 - inset, 100 - inset];
  return solveBand(SQUARE, normalizeRegionsToBox(regions, box, maxVerts).regions);
};

for (const [name, [, floor]] of Object.entries(SHAPES)) {
  test(`band fits ${name} (IoU >= ${floor}) at any size and outline detail`, () => {
    for (const [inset, verts] of [[8, 48], [8, 72], [30, 200]]) {
      const b = solve(name, inset, verts);
      assert.ok(b, `no band at inset ${inset}, ${verts} vertices`);
      assert.ok(b.iou >= floor, `IoU ${b.iou.toFixed(3)} at inset ${inset}, ${verts} vertices`);
    }
  });
}

test("a solid disc is not a band", () => {
  const { regions } = resolveTarget(svgTarget(path("M50 10a40 40 0 1 0 .01 0Z"), {}, "disc"), {});
  assert.equal(solveBand(SQUARE, normalizeRegionsToBox(regions, [8, 8, 92, 92], 72).regions), null);
});

for (const name of ["letter-a", "star-evenodd", "window", "eight"])
  test(`final pose (${name}): uncut, area conserved, hinges closed`, () => {
    const r = runOracle(SHAPES[name][0], name);
    assert.equal(r.cut, false);
    assert.ok(r.areaError < 1e-6, `area error ${r.areaError}`);
    assert.ok(r.worstGap < 1e-12, `hinge gap ${r.worstGap}`);
  });

// ---- Motion ----------------------------------------------------------------

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const place = (pose, [x, y]) => [0, 1, 2].map((i) => pose[0][i] * x + pose[1][i] * y + pose[3][i]);
/** Units on a 100-unit sheet; touching along a crease or lying flat is not a crossing. */
const SLACK = 0.02;

/** How far an edge of convex polygon `q` passes through the inside of convex polygon `r`. */
function pierce(q, r) {
  const raw = cross(sub(r[1], r[0]), sub(r[2], r[0]));
  const n = raw.map((v) => v / Math.hypot(...raw));
  let worst = 0;
  q.forEach((a, i) => {
    const b = q[(i + 1) % q.length];
    const da = dot(sub(a, r[0]), n);
    const db = dot(sub(b, r[0]), n);
    const depth = Math.min(Math.abs(da), Math.abs(db));
    if (da * db >= 0 || depth < SLACK) return;
    const p = a.map((v, k) => v + ((b[k] - v) * da) / (da - db));
    const inside = Math.min(
      ...r.map((c, j) => {
        const e = sub(r[(j + 1) % r.length], c);
        return dot(cross(e, sub(p, c)), n) / Math.hypot(...e);
      }),
    );
    if (inside > SLACK) worst = Math.max(worst, Math.min(depth, inside));
  });
  return worst;
}

/** Deepest crossing between band pieces that are not neighbours. The plies of a piece coincide. */
function deepest(sheet, poses) {
  const first = [];
  sheet.at.forEach((a, i) => a.ply === 0 && first.push(i));
  const quads = first.map((i) => sheet.faces[i].sheetPoly.map((p) => place(poses[i], p)));
  let worst = 0;
  for (let i = 0; i < quads.length; i++)
    for (let j = i + 2; j < quads.length; j++)
      worst = Math.max(worst, pierce(quads[i], quads[j]), pierce(quads[j], quads[i]));
  return worst;
}

test("the crossing check sees two sheets that really cross", () => {
  const floor = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]];
  const wall = [[5, 3, -4], [5, 7, -4], [5, 7, 4], [5, 3, 4]];
  assert.ok(pierce(wall, floor) > 1);
  assert.equal(pierce(wall.map(([x, y, z]) => [x, y, z + 4]), floor), 0);
});

for (const name of Object.keys(SHAPES))
  test(`paper never passes through itself while ${name} folds`, () => {
    const { sheet } = solve(name);
    assert.ok(sheet instanceof BandSheet);
    for (let k = 0; k <= 64; k++) {
      const t = 0.4 + (0.6 * k) / 64;
      const depth = deepest(sheet, sheet.evaluatePoses(t).poses);
      assert.equal(depth, 0, `crossing ${depth.toFixed(3)} deep at t=${t.toFixed(3)}`);
    }
  });
