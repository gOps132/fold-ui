/**
 * Band solver: one uncut square pleated into a strip and walked along its strokes or lap by lap over its area.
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
import { map } from "../registry/fold-ui/lib/fold-ui/origami/geometry.ts";
import { FIX } from "./fixtures/uncut-shapes.mjs";
import { crossings } from "./helpers/crossings.mjs";
import { runOracle } from "./helpers/final-pose-oracle.mjs";

const SQUARE = [[0, 0], [100, 0], [100, 100], [0, 100]];
const path = (d) => `<svg viewBox="0 0 100 100"><path fill-rule="evenodd" d="${d}"/></svg>`;

/** name -> [svg, lowest accepted predicted IoU] */
const SHAPES = {
  meta: [FIX.meta, 0.95],
  ring: [FIX.ring, 0.97],
  "letter-a": [FIX["letter-a"], 0.97],
  star: [FIX.star, 0.97],
  heart: [FIX.heart, 0.97],
  disc: [path("M50 10a40 40 0 1 0 .01 0Z"), 0.97],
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
  const { regions } = resolveTarget(svgTarget(SHAPES[name]?.[0] ?? HOSTILE[name], {}, name), {});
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

for (const name of ["letter-a", "star", "window", "eight"])
  test(`final pose (${name}): uncut, area conserved, hinges closed`, () => {
    const r = runOracle(SHAPES[name][0], name);
    assert.equal(r.cut, false);
    assert.ok(r.areaError < 1e-6, `area error ${r.areaError}`);
    assert.ok(r.worstGap < 1e-12, `hinge gap ${r.worstGap}`);
  });

// ---- Any silhouette --------------------------------------------------------

const draw = (body, box = "0 0 100 100") => `<svg viewBox="${box}">${body}</svg>`;
const dots = (n, r) =>
  Array.from({ length: n * n }, (_, i) => {
    const at = (k) => ((k + 0.5) * 100) / n;
    return `<circle cx="${at(i % n)}" cy="${at(Math.floor(i / n))}" r="${r}"/>`;
  }).join("");

/** Shapes chosen to break a stroke follower: solids, sharp tips, loose parts, nested holes, tiny gaps. */
const HOSTILE = {
  square: path("M10 10H90V90H10Z"),
  bolt: path("M58 4L18 56H46L38 96L82 40H52Z"),
  crescent: path("M70 10A42 42 0 1 0 70 90A34 34 0 1 1 70 10Z"),
  needle: path("M50 2L53 98L47 98Z"),
  hairline: draw('<rect x="5" y="49" width="90" height="1.5"/>'),
  bars: path("M8 60H28V92H8ZM40 36H60V92H40ZM72 8H92V92H72Z"),
  dots: draw(dots(5, 6)),
  specks: draw('<rect x="2" y="2" width="4" height="4"/><rect x="94" y="94" width="4" height="4"/>'),
  nested: path("M5 5h90v90h-90zM15 15h70v70h-70zM25 25h50v50h-50zM35 35h30v30h-30zM45 45h10v10h-10z"),
  face: path(
    "M50 6A44 44 0 1 0 50 94A44 44 0 1 0 50 6ZM30 32H40V46H30ZM60 32H70V46H60ZM26 58H74C70 84 30 84 26 58Z",
  ),
  wide: draw('<path d="M0 0h400v20h-400zM0 30h400v20h-400z"/>', "0 0 400 50"),
  overlap: draw(
    '<circle cx="35" cy="40" r="28" fill="red"/><circle cx="65" cy="40" r="28" fill="blue"/><circle cx="50" cy="65" r="28" fill="green"/>',
  ),
};

for (const [name, svg] of Object.entries(HOSTILE))
  test(`any silhouette folds from one uncut sheet (${name})`, () => {
    const r = runOracle(svg, name);
    assert.equal(r.cut, false);
    assert.ok(r.areaError < 1e-6, `area error ${r.areaError}`);
    assert.ok(r.worstGap < 1e-12, `hinge gap ${r.worstGap}`);
    assert.ok(r.iou >= 0.95, `IoU ${r.iou.toFixed(3)}`);
  });

test("a sheet at any angle folds the same figure, upright", () => {
  const { regions } = resolveTarget(svgTarget(FIX.heart, {}, "heart"), {});
  const fitted = normalizeRegionsToBox(regions, [8, 8, 92, 92], 72).regions;
  const straight = solveBand(SQUARE, fitted);
  for (const deg of [17, 45, 90, 200])
    for (const flip of [false, true]) {
      const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
      const turned = SQUARE.map(([x, y]) => [50 + c * (x - 50) - s * (y - 50), 50 + s * (x - 50) + c * (y - 50)]);
      const b = solveBand(flip ? turned.reverse() : turned, fitted);
      assert.ok(b, `no band at ${deg} degrees`);
      assert.equal(b.iou, straight.iou);
      const [got, want] = [b, straight].map((r) => r.sheet.outside.flatMap((f) => f.curPoly));
      got.forEach((p, i) => assert.ok(Math.hypot(p[0] - want[i][0], p[1] - want[i][1]) < 1e-9));
      // The motion starts on the sheet as given and ends on the final pose without a jump.
      const corners = (t) =>
        b.sheet.evaluateShown(t).flatMap(({ poly, pose }) => poly.map((p) => place(pose, p)));
      const first = corners(1e-9);
      corners(0).forEach((p, i) => assert.ok(Math.hypot(...sub(p, first[i])) < 1e-4, "jump at the start"));
      const last = corners(1 - 1e-9);
      corners(1).forEach((p, i) => assert.ok(Math.hypot(p[0] - last[i][0], p[1] - last[i][1]) < 1e-4, "jump at the end"));
    }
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

const boxOf = (quad) => [0, 1, 2].flatMap((k) => [Math.min(...quad.map((p) => p[k])), -Math.max(...quad.map((p) => p[k]))]);
const apart = (a, b) => [0, 2, 4].some((k) => a[k] > -b[k + 1] || b[k] > -a[k + 1]);

/** Deepest crossing between band pieces that are not neighbours. The plies of a piece coincide. */
function deepest(sheet, t) {
  const quads = sheet
    .evaluateShown(t)
    .filter((_, i) => sheet.outside[i].ply === 0)
    .map(({ poly, pose }) => poly.map((p) => place(pose, p)));
  const boxes = quads.map(boxOf);
  let worst = 0;
  for (let i = 0; i < quads.length; i++)
    for (let j = i + 2; j < quads.length; j++)
      if (!apart(boxes[i], boxes[j]))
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
      const t = 0.4 + (0.6 * (k + 0.5)) / 65;
      const depth = deepest(sheet, t);
      assert.equal(depth, 0, `crossing ${depth.toFixed(3)} deep at t=${t.toFixed(3)}`);
    }
  });

// ---- Parts that do not touch ------------------------------------------------

/** Every corner that shows, on the table. */
const corners = (sheet, t, angleScale = 1) =>
  sheet.evaluateShown(t, angleScale).map(({ face, poly, pose }) => ({ face, points: poly.map((p) => map(pose, p)) }));
const flat = ({ points }) => {
  const heights = points.map((p) => p[2]);
  return Math.max(...heights) - Math.min(...heights) < 1e-6;
};
const extent = (points, k) => Math.max(...points.map((p) => p[k])) - Math.min(...points.map((p) => p[k]));

for (const name of ["bars", "dots", "specks", "nested", "wide"]) {
  test(`the parts of ${name} end up almost on one level`, () => {
    const { sheet } = solve(name);
    const points = corners(sheet, 1).flatMap((f) => f.points);
    const size = Math.max(extent(points, 0), extent(points, 1));
    assert.ok(extent(points, 2) < 0.12 * size, `${extent(points, 2).toFixed(2)} deep, ${size.toFixed(2)} wide`);
  });

  test(`pressing the walls of ${name} moves its parts straight up and nowhere else`, () => {
    const { sheet } = solve(name);
    assert.ok(sheet.turnsEnd < 1);
    const before = new Map(corners(sheet, sheet.turnsEnd).filter(flat).map((f) => [f.face, f.points]));
    for (const share of [0.3, 0.6, 1 - 1e-6, 1]) {
      const now = corners(sheet, sheet.turnsEnd + (1 - sheet.turnsEnd) * share).filter((f) => before.has(f.face));
      assert.equal(now.length, before.size);
      for (const { face, points } of now)
        points.forEach((p, i) => {
          const from = before.get(face)[i];
          assert.ok(Math.hypot(p[0] - from[0], p[1] - from[1]) < 1e-6, `part moved sideways at ${share}`);
        });
    }
  });
}

for (const name of ["bars", "dots", "specks", "nested", "wide"])
  test(`the pressed walls of ${name} still join its parts when the fold is done`, () => {
    const { sheet } = solve(name);
    for (const [from, to, scale] of [[1 - 1e-6, 1, 1], [1, 1, 1 - 1e-9]]) {
      const [before, after] = [corners(sheet, from), corners(sheet, to, scale)];
      assert.deepEqual(after.map((f) => f.face), before.map((f) => f.face));
      after.forEach(({ points }, i) =>
        points.forEach((p, k) => assert.ok(Math.hypot(...sub(p, before[i].points[k])) < 1e-3, "paper jumps at the end")),
      );
    }
    const shown = new Set(corners(sheet, 1).map((f) => sheet.shell[f.face].piece));
    assert.equal(shown.size, new Set(sheet.shell.map((f) => f.piece)).size, "a piece of the strip is missing");
  });

for (const name of ["bars", "specks", "nested", "wide"])
  test(`paper never passes through itself while ${name} folds and its walls are pressed`, () => {
    const { sheet } = solve(name);
    const outer = (t) => sheet.evaluateShown(t).filter((f) => sheet.shell[f.face].ply === 0);
    const { turnsEnd } = sheet;
    for (let k = 0; k < 40; k++) {
      const t = k < 28 ? 0.4 + ((turnsEnd - 0.4) * (k + 0.5)) / 28 : turnsEnd + ((1 - turnsEnd) * (k - 27.5)) / 12;
      assert.equal(crossings(outer(t)), 0, `crossing at t=${t.toFixed(3)}`);
    }
  });
