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
