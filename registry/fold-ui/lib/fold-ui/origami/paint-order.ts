/**
 * Back-to-front order for flat faces on a canvas, which has no depth buffer. Sorting by the mean
 * depth of a face flips neighbours as they turn, so wherever two faces overlap on screen they are
 * compared at that very spot. Paper never passes through paper, so the answer holds for the whole
 * overlap and only changes when the paper really moves past itself.
 */
import type { Point } from "./geometry";

export type PaintFace = {
  /** Convex outline on screen. */
  shape: Point[];
  /** Height towards the viewer at each corner, linear across the screen (see `screenHeight`). */
  heights: number[];
  /** Decides between faces that lie in one plane: the higher layer is on top. */
  layer: number;
};

/** Height of a point as seen on screen: z itself, scaled by the magnification `k` at that depth. */
export const screenHeight = (z: number, k: number) => z * k;

/** Faces closer than this are pressed together, and `layer` tells which is on top. */
const PRESSED = 1e-5;
/** Overlaps smaller than this (area) are shared edges and rounding. */
const SPECK = 1e-6;

type Plane = { at: Point; h: number; gx: number; gy: number; low: number; high: number };

/** The height of a face as a function of the place on screen, from its roomiest corner triangle. */
function planeOf({ shape, heights }: PaintFace): Plane {
  const [a] = shape;
  let [best, gx, gy] = [0, 0, 0];
  for (let i = 1; i < shape.length; i++)
    for (let j = i + 1; j < shape.length; j++) {
      const [ux, uy] = [shape[i][0] - a[0], shape[i][1] - a[1]];
      const [vx, vy] = [shape[j][0] - a[0], shape[j][1] - a[1]];
      const det = ux * vy - uy * vx;
      if (Math.abs(det) <= best) continue;
      best = Math.abs(det);
      const [hu, hv] = [heights[i] - heights[0], heights[j] - heights[0]];
      gx = (hu * vy - hv * uy) / det;
      gy = (hv * ux - hu * vx) / det;
    }
  return { at: a, h: heights[0], gx, gy, low: Math.min(...heights), high: Math.max(...heights) };
}

const rise = (p: Plane, x: number, y: number) => p.h + (x - p.at[0]) * p.gx + (y - p.at[1]) * p.gy;
const heightAt = (p: Plane, [x, y]: Point) => Math.min(p.high, Math.max(p.low, rise(p, x, y)));

export const signedArea = (shape: Point[]) => {
  let twice = 0;
  for (let i = 0; i < shape.length; i++) {
    const [a, b] = [shape[i], shape[(i + 1) % shape.length]];
    twice += a[0] * b[1] - b[0] * a[1];
  }
  return twice / 2;
};

/** The part of convex `a` inside convex `b`, whose signed area is `turn`. */
function overlap(a: Point[], b: Point[], turn: number): Point[] {
  const way = Math.sign(turn);
  let out = a;
  for (let i = 0; i < b.length && out.length; i++) {
    const [p, q] = [b[i], b[(i + 1) % b.length]];
    const [ex, ey] = [q[0] - p[0], q[1] - p[1]];
    const side = ([x, y]: Point) => way * (ex * (y - p[1]) - ey * (x - p[0]));
    const next: Point[] = [];
    let from = out[out.length - 1];
    let d0 = side(from);
    for (const to of out) {
      const d1 = side(to);
      if (d0 >= 0 !== d1 >= 0) {
        const u = d0 / (d0 - d1);
        next.push([from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u]);
      }
      if (d1 >= 0) next.push(to);
      from = to;
      d0 = d1;
    }
    out = next;
  }
  return out;
}

/** Numbers the outlines, the same for faces that lie exactly on each other, as in a deep stack. */
function outlineIds(faces: PaintFace[]) {
  const ids = new Map<string, number>();
  const outline = faces.map(({ shape }) => {
    const key = shape.map(([x, y]) => `${Math.round(x * 1e8)},${Math.round(y * 1e8)}`).sort().join(" ");
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key)!;
  });
  return { outline, distinct: ids.size };
}

/** Indices of `faces`, farthest first. */
export function paintOrder(faces: PaintFace[]): number[] {
  const n = faces.length;
  const areas = faces.map((f) => signedArea(f.shape));
  const planes = faces.map(planeOf);
  const boxes = faces.map(({ shape }) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of shape) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    return [x0, y0, x1, y1];
  });

  const { outline, distinct } = outlineIds(faces);
  /** For each pair of outlines whether they overlap: 1 for yes, -1 for no, 0 when not asked yet. */
  const known: Int8Array[] = [];

  // What lies directly or indirectly under each face, found by sweeping across the screen.
  const under: number[][] = faces.map(() => []);
  const sweep = faces.map((_, i) => i).filter((i) => Math.abs(areas[i]) > SPECK);
  sweep.sort((i, j) => boxes[i][0] - boxes[j][0]);
  let open: number[] = [];
  for (const i of sweep) {
    const box = boxes[i];
    open = open.filter((j) => boxes[j][2] > box[0]);
    for (const j of open) {
      if (boxes[j][1] >= box[3] || boxes[j][3] <= box[1]) continue;
      const row = (known[outline[i]] ??= new Int8Array(distinct));
      if (row[outline[j]] < 0) continue;
      // How far the one is above the other, first in the middle of the box both reach into.
      const [x0, x1] = [Math.max(box[0], boxes[j][0]), Math.min(box[2], boxes[j][2])];
      const [y0, y1] = [Math.max(box[1], boxes[j][1]), Math.min(box[3], boxes[j][3])];
      const [p, q] = [planes[i], planes[j]];
      let lead = rise(p, (x0 + x1) / 2, (y0 + y1) / 2) - rise(q, (x0 + x1) / 2, (y0 + y1) / 2);
      const vary = (Math.abs(p.gx - q.gx) * (x1 - x0) + Math.abs(p.gy - q.gy) * (y1 - y0)) / 2;
      // Pressed together all over, or clear of each other all over: no need to look closer.
      const settled = Math.abs(lead) + vary < PRESSED || Math.abs(lead) - vary >= PRESSED;
      if (!settled || !row[outline[j]]) {
        const shared = overlap(faces[i].shape, faces[j].shape, areas[j]);
        const meet = shared.length > 2 && Math.abs(signedArea(shared)) >= SPECK;
        row[outline[j]] = meet ? 1 : -1;
        if (!meet) continue;
        if (!settled) lead = 0;
        for (const at of settled ? [] : shared) {
          const d = heightAt(p, at) - heightAt(q, at);
          if (Math.abs(d) > Math.abs(lead)) lead = d;
        }
      }
      if (Math.abs(lead) < PRESSED) lead = faces[i].layer - faces[j].layer || i - j;
      if (lead > 0) under[i].push(j);
      else under[j].push(i);
    }
    open.push(i);
  }

  // Walk the faces in one fixed order, painting whatever lies under a face just before it, so
  // faces that do not overlap keep their places from frame to frame.
  const order: number[] = [];
  const seen = new Uint8Array(n);
  for (let root = 0; root < n; root++) {
    if (seen[root]) continue;
    seen[root] = 1;
    const stack: [face: number, next: number][] = [[root, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const [face, next] = top;
      if (next === 0) under[face].sort((i, j) => i - j);
      if (next < under[face].length) {
        top[1]++;
        const below = under[face][next];
        if (!seen[below]) {
          seen[below] = 1;
          stack.push([below, 0]);
        }
      } else {
        order.push(face);
        stack.pop();
      }
    }
  }
  return order;
}
