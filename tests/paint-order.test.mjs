import assert from "node:assert/strict";
import { test } from "node:test";
import { compileChain, pleatDetail } from "../registry/fold-ui/lib/fold-ui/origami/chain.ts";
import { presets } from "../registry/fold-ui/lib/fold-ui/origami/engine.ts";
import { map } from "../registry/fold-ui/lib/fold-ui/origami/geometry.ts";
import { standardTarget, svgTarget } from "../registry/fold-ui/lib/fold-ui/origami/morph.ts";
import {
  paintOrder,
  screenHeight,
  signedArea,
} from "../registry/fold-ui/lib/fold-ui/origami/paint-order.ts";
import { FIX } from "./fixtures/uncut-shapes.mjs";

const FOCAL = 520;
const GRID = 48;
const FRAMES = 60;

/** Every face of a frame as the canvas projects it, including those the renderer skips. */
function project(frame) {
  const active = frame.panels.filter((p) => p.opacity > 0);
  const placed = active.map((p) => p.poly.map((q) => map(p.pose, q)));
  const points = placed.flat();
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const [cx, cy] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  const faces = active.map((panel, i) => {
    const seen = placed[i].map(([x, y, z]) => {
      const k = FOCAL / (FOCAL - Math.min(z * (frame.perspective ?? 1), FOCAL * 0.8));
      return { at: [cx + (x - cx) * k, cy + (y - cy) * k], height: screenHeight(z, k) };
    });
    const shape = seen.map((s) => s.at);
    const up = signedArea(shape) * signedArea(panel.poly) >= 0;
    return {
      shape,
      heights: seen.map((s) => s.height),
      layer: panel.layer,
      skipped: Boolean(panel.outward) && panel.outward > 0 !== up,
    };
  });
  return { box, faces };
}

/** Height of a face at a point, or null outside it. */
function heightAt({ shape, heights }, [x, y]) {
  if (Math.abs(signedArea(shape)) < 1e-3) return null;
  for (let i = 1; i < shape.length - 1; i++) {
    const [a, b, c] = [shape[0], shape[i], shape[i + 1]];
    const det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(det) < 1e-9) continue;
    const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / det;
    const v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / det;
    if (u >= 0 && v >= 0 && u + v <= 1)
      return heights[0] + u * (heights[i] - heights[0]) + v * (heights[i + 1] - heights[0]);
  }
  return null;
}

for (const name of ["star", "heart", "ring", "arrow"])
  test(`${name}: the nearest paper is painted last, and skipped faces were never in view`, () => {
    const chain = compileChain(
      [standardTarget("square", "Square"), svgTarget(FIX[name], { preserveColors: true }, name)],
      { startShape: "square", morphMode: "fold" },
    );
    for (let k = 0; k <= FRAMES; k++) {
      const { box, faces } = project(chain.evaluate(k / FRAMES, presets.crisp, true));
      const kept = faces.filter((f) => !f.skipped);
      const order = paintOrder(kept);
      assert.equal(new Set(order).size, kept.length);
      for (let g = 0; g < GRID * GRID; g++) {
        const at = [
          box[0] + ((box[2] - box[0]) * ((g % GRID) + 0.5)) / GRID,
          box[1] + ((box[3] - box[1]) * (Math.floor(g / GRID) + 0.5)) / GRID,
        ];
        const painted = order.map((i) => heightAt(kept[i], at)).filter((h) => h !== null);
        const nearest = Math.max(...faces.map((f) => heightAt(f, at) ?? -Infinity));
        if (nearest === -Infinity) continue;
        assert.ok(painted.length, `frame ${k}: a skipped face left a hole at ${at}`);
        assert.ok(painted.at(-1) > nearest - 1e-2, `frame ${k}: wrong face on top at ${at}`);
      }
    }
  });

test("faces that only touch keep their order when the layers reverse", () => {
  const strip = (i, layer) => ({
    shape: [[0, i], [9, i], [9, i + 1], [0, i + 1]],
    heights: [0, 0, 0, 0],
    layer,
  });
  const rows = [0, 1, 2, 3];
  assert.deepEqual(paintOrder(rows.map((i) => strip(i, i))), rows);
  assert.deepEqual(paintOrder(rows.map((i) => strip(i, -i))), rows);
});

test("pressed faces go by layer", () => {
  const face = (layer) => ({ shape: [[0, 0], [9, 0], [9, 9], [0, 9]], heights: [0, 0, 0, 0], layer });
  assert.deepEqual(paintOrder([face(2), face(0), face(1)]), [1, 2, 0]);
});

test("deep stacks that share outlines go by height, and by layer where they are pressed", () => {
  // Two crossing strips, a triangle beside their crossing, and a square clear of all of them.
  const outlines = [
    [[0, 40], [100, 40], [100, 60], [0, 60]],
    [[40, 0], [60, 0], [60, 100], [40, 100]],
    [[62, 62], [98, 62], [62, 98]],
    [[200, 0], [240, 0], [240, 40], [200, 40]],
  ];
  const spots = { "0,0": [50, 50], "1,1": [50, 50], "0,1": [50, 50], "2,2": [70, 70], "3,3": [220, 20] };
  for (const slope of [0, 0.4, 3]) {
    // Sheets on eight levels a hair apart, dealt out of order; each level holds several layers.
    const faces = Array.from({ length: 96 }, (_, i) => {
      const [kind, level] = [i % 4, (i * 5) % 8];
      const shape = outlines[kind];
      const heights = shape.map(([x, y]) => slope * (x - y / 2) + level * 1e-3);
      return { shape, heights, kind, level, layer: (i * 37) % 96 };
    });
    const place = [];
    paintOrder(faces).forEach((face, at) => (place[face] = at));
    let pairs = 0;
    faces.forEach((a, i) =>
      faces.forEach((b, j) => {
        if (i === j || !spots[`${a.kind},${b.kind}`]) return;
        const above = a.level - b.level || a.layer - b.layer;
        if (above <= 0) return;
        pairs++;
        assert.ok(place[i] > place[j], `slope ${slope}: face ${i} lies on face ${j}`);
      }),
    );
    assert.ok(pairs > 1000);
  }
});

test("strips that cross at a slant go by the height where they cross, not at their middles", () => {
  // The first strip climbs to the right. Its middle is above the second strip, the crossing below.
  const rising = { shape: [[0, 40], [100, 40], [100, 60], [0, 60]], heights: [0, 100, 100, 0], layer: 1 };
  const flat = { shape: [[5, 0], [15, 0], [15, 100], [5, 100]], heights: [30, 30, 30, 30], layer: 0 };
  assert.deepEqual(paintOrder([rising, flat]), [0, 1]);
  assert.deepEqual(paintOrder([flat, rising]), [1, 0]);
});

test("pleats too fine for the pixels share one tone, wide ones keep their own", () => {
  const row = (width) =>
    Array.from({ length: 21 }, (_, i) => ({
      size: 100 * width,
      length: 100,
      color: i % 2 ? [200, 200, 200] : [100, 100, 100],
    }));
  const fine = pleatDetail(row(1));
  assert.ok(fine.detail.every((d) => d === 0));
  assert.ok(Math.abs(fine.average[0] - 147.6) < 0.1);
  assert.ok(pleatDetail(row(6)).detail.every((d) => d === 1));
});

test("only paper hidden under a single face is left out, and only when it may be", () => {
  const square = (x, y, size, height, coverable) => ({
    shape: [[x, y], [x + size, y], [x + size, y + size], [x, y + size]],
    heights: [height, height, height, height],
    layer: height,
    coverable,
  });
  const top = square(0, 0, 100, 5, true);
  const inside = square(10, 10, 20, 0, true);
  const reachingOut = square(90, 90, 20, 0, true);
  const kept = square(40, 40, 20, 0);
  assert.deepEqual(paintOrder([inside, reachingOut, kept, top]).sort(), [1, 2, 3]);
  // Two faces that hide it together do not count: their shared edge lets a hair of light through.
  const halves = [square(0, 0, 50, 5, true), square(50, 0, 50, 5, true)];
  assert.equal(paintOrder([square(40, 10, 20, 0, true), ...halves]).length, 3);
});

test("scattered faces of every shape and size: the nearest one is on top", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let tried = 0;
  for (let round = 0; round < 40; round++) {
    const faces = Array.from({ length: 40 }, (_, i) => {
      const [cx, cy, size] = [random() * 100, random() * 100, 0.5 + random() ** 3 * 60];
      const [corners, start] = [3 + Math.floor(random() * 5), random() * 7];
      const shape = Array.from({ length: corners }, (_, k) => {
        const a = start + ((round % 2 ? k : -k) / corners) * Math.PI * 2;
        return [cx + size * Math.cos(a), cy + size * Math.sin(a)];
      });
      // Every face leans a little but stays between its neighbours.
      const lean = random() * 0.002;
      return { shape, heights: shape.map(([x]) => i + lean * x), layer: 0, coverable: round % 4 > 1 };
    });
    const dealt = faces.map((face) => [random(), face]).sort((a, b) => a[0] - b[0]).map(([, face]) => face);
    const order = paintOrder(dealt);
    for (let g = 0; g < 900; g++) {
      const at = [(g % 30) * 3.3 + 1.71, Math.floor(g / 30) * 3.3 + 1.37];
      const nearest = Math.max(...dealt.map((f) => heightAt(f, at) ?? -Infinity));
      if (nearest === -Infinity) continue;
      tried++;
      const painted = order.map((i) => heightAt(dealt[i], at)).filter((h) => h !== null);
      assert.ok(Math.abs(painted.at(-1) - nearest) < 1e-6, `round ${round}: wrong face on top at ${at}`);
    }
  }
  assert.ok(tried > 10000);
});
