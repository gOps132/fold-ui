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
  /** Opaque and without effect outside its outline, so it is left out when another face covers it. */
  coverable?: boolean;
};

/** Height of a point as seen on screen: z itself, scaled by the magnification `k` at that depth. */
export const screenHeight = (z: number, k: number) => z * k;

/** Faces closer than this are pressed together, and `layer` tells which is on top. */
const PRESSED = 1e-5;
/** Overlaps smaller than this (area) are shared edges and rounding. */
const SPECK = 1e-6;
/** Faces that reach into each other this far, whichever way it is measured, do overlap. */
const DEEP = 1e-3;

/** What `Faces.meet` can tell without cutting. */
const CLEAR = 0;
const MEET = 1;
const INSIDE = 2;
const UNSURE = 3;

export function signedArea(shape: Point[]) {
  let twice = 0;
  let a = shape[shape.length - 1];
  for (const b of shape) {
    twice += a[0] * b[1] - b[0] * a[1];
    a = b;
  }
  return twice / 2;
}

/** Two whole numbers side by side in a list that grows as needed. */
class Pairs {
  first = new Int32Array(4096);
  second = new Int32Array(4096);
  length = 0;
  add(a: number, b: number) {
    if (this.length === this.first.length) {
      const [first, second] = [this.first, this.second];
      this.first = new Int32Array(first.length * 2);
      this.second = new Int32Array(first.length * 2);
      this.first.set(first);
      this.second.set(second);
    }
    this.first[this.length] = a;
    this.second[this.length++] = b;
  }
}

/** Pairs in the order of `first`, those with the same one as they came. Number `k` starts at `start[k]`. */
function sorted(first: Int32Array, second: Int32Array, length: number, n: number) {
  const start = new Int32Array(n + 1);
  for (let i = 0; i < length; i++) start[first[i] + 1]++;
  for (let k = 0; k < n; k++) start[k + 1] += start[k];
  const next = start.slice();
  const out = { first: new Int32Array(length), second: new Int32Array(length), start };
  for (let i = 0; i < length; i++) {
    const to = next[first[i]]++;
    out.first[to] = first[i];
    out.second[to] = second[i];
  }
  return out;
}

/** Room for the outline of an overlap while it is cut out, reused by every pair. */
let cut = new Float64Array(128);
let spare = new Float64Array(128);

/**
 * All faces in flat arrays: a word has thousands, which are compared on every frame, so nothing here
 * may leave garbage behind.
 */
class Faces {
  readonly n: number;
  /** Corner `k` of face `i` is at `xy[2 * (first[i] + k)]`. */
  readonly first: Int32Array;
  readonly xy: Float64Array;
  /** The edge that ends at each corner, as `x * a + y * b + c`: how far a point is inside of it. */
  readonly edges: Float64Array;
  readonly area: Float64Array;
  /** Height at the first corner, its rise along x and y, the lowest and highest corner, and where the first is. */
  readonly plane: Float64Array;
  /** Left, top, right, bottom. */
  readonly box: Float64Array;

  constructor(faces: PaintFace[]) {
    const n = (this.n = faces.length);
    this.first = new Int32Array(n + 1);
    let most = 0;
    for (let i = 0; i < n; i++) {
      const { length } = faces[i].shape;
      this.first[i + 1] = this.first[i] + length;
      if (length > most) most = length;
    }
    // Cutting by a line adds one corner at most.
    if (cut.length < most * 4 + 4) [cut, spare] = [new Float64Array(most * 4 + 4), new Float64Array(most * 4 + 4)];
    this.xy = new Float64Array(this.first[n] * 2);
    this.edges = new Float64Array(this.first[n] * 3);
    this.area = new Float64Array(n);
    this.plane = new Float64Array(n * 7);
    this.box = new Float64Array(n * 4);
    for (let i = 0; i < n; i++) this.measure(i, faces[i]);
  }

  private measure(i: number, { shape, heights }: PaintFace) {
    const { xy, plane, box } = this;
    const start = this.first[i] * 2;
    const m = shape.length;
    let [x0, y0, x1, y1, low, high] = [Infinity, Infinity, -Infinity, -Infinity, Infinity, -Infinity];
    for (let k = 0; k < m; k++) {
      const x = (xy[start + k * 2] = shape[k][0]);
      const y = (xy[start + k * 2 + 1] = shape[k][1]);
      const h = heights[k];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (h < low) low = h;
      if (h > high) high = h;
    }
    const area = (this.area[i] = signedArea(shape));
    for (let k = 0, p = m - 1; k < m; p = k++) {
      const [px, py] = [xy[start + p * 2], xy[start + p * 2 + 1]];
      const [ex, ey] = [xy[start + k * 2] - px, xy[start + k * 2 + 1] - py];
      const long = Math.sqrt(ex * ex + ey * ey) * Math.sign(area);
      const at = (this.first[i] + k) * 3;
      // An edge without length says nothing.
      const [a, b] = long ? [-ey / long, ex / long] : [0, 0];
      this.edges[at] = a;
      this.edges[at + 1] = b;
      this.edges[at + 2] = long ? -a * px - b * py : Infinity;
    }
    box[i * 4] = x0;
    box[i * 4 + 1] = y0;
    box[i * 4 + 2] = x1;
    box[i * 4 + 3] = y1;

    // The height as a function of the place on screen, from the roomiest corner triangle.
    const [ax, ay, h] = [xy[start], xy[start + 1], heights[0]];
    let [best, gx, gy] = [0, 0, 0];
    for (let j = 1; j < m; j++) {
      const ux = xy[start + j * 2] - ax;
      const uy = xy[start + j * 2 + 1] - ay;
      for (let k = j + 1; k < m; k++) {
        const vx = xy[start + k * 2] - ax;
        const vy = xy[start + k * 2 + 1] - ay;
        const det = ux * vy - uy * vx;
        if (Math.abs(det) <= best) continue;
        best = Math.abs(det);
        const hu = heights[j] - h;
        const hv = heights[k] - h;
        gx = (hu * vy - hv * uy) / det;
        gy = (hv * ux - hu * vx) / det;
      }
    }
    plane[i * 7] = h;
    plane[i * 7 + 1] = gx;
    plane[i * 7 + 2] = gy;
    plane[i * 7 + 3] = low;
    plane[i * 7 + 4] = high;
    plane[i * 7 + 5] = ax;
    plane[i * 7 + 6] = ay;
  }

  rise(i: number, x: number, y: number) {
    const { plane } = this;
    const at = i * 7;
    return plane[at] + (x - plane[at + 5]) * plane[at + 1] + (y - plane[at + 6]) * plane[at + 2];
  }

  heightAt(i: number, x: number, y: number) {
    return Math.min(this.plane[i * 7 + 4], Math.max(this.plane[i * 7 + 3], this.rise(i, x, y)));
  }

  /**
   * How convex `i` lies to the edges of convex `j`: outside one of them, across, or inside them all.
   * Without `whole` it does not look for the last. This runs a hundred thousand times per frame, so
   * an edge is done with at the first corner that settles it.
   */
  private against(i: number, j: number, whole: boolean): number {
    const { xy, edges, first } = this;
    const from = first[i] * 2;
    const to = first[i + 1] * 2;
    const end = first[j + 1] * 3;
    let inside = whole;
    let deep = true;
    for (let e = first[j] * 3; e < end; e += 3) {
      const a = edges[e];
      const b = edges[e + 1];
      const c = edges[e + 2];
      let most = -Infinity;
      for (let k = from; k < to; k += 2) {
        const d = a * xy[k] + b * xy[k + 1] + c;
        if (d > most) most = d;
        if (d < -1e-7) inside = false;
        if (!inside && most >= DEEP) break;
      }
      if (most <= 0) return CLEAR;
      if (most < DEEP) deep = false;
    }
    return !deep ? UNSURE : inside ? INSIDE : MEET;
  }

  /** Whether `upper` and `lower` overlap, or `lower` is even inside `upper`. */
  meet(upper: number, lower: number): number {
    const one = this.against(lower, upper, true);
    if (one === CLEAR || one === INSIDE) return one;
    const other = this.against(upper, lower, false);
    return other === MEET ? one : other;
  }

  /** Leaves the part of convex `i` inside convex `j` in `cut`, and returns how many corners it has. */
  overlap(i: number, j: number): number {
    const { xy, first } = this;
    const way = Math.sign(this.area[j]);
    let count = first[i + 1] - first[i];
    for (let k = 0, from = first[i] * 2; k < count * 2; k++) cut[k] = xy[from + k];
    const end = first[j + 1] * 2;
    let [px, py] = [xy[end - 2], xy[end - 1]];
    for (let k = first[j] * 2; k < end && count; k += 2) {
      const [qx, qy] = [xy[k], xy[k + 1]];
      const [ex, ey] = [way * (qx - px), way * (qy - py)];
      let left = 0;
      let [fx, fy] = [cut[count * 2 - 2], cut[count * 2 - 1]];
      let d0 = ex * (fy - py) - ey * (fx - px);
      for (let c = 0; c < count; c++) {
        const [tx, ty] = [cut[c * 2], cut[c * 2 + 1]];
        const d1 = ex * (ty - py) - ey * (tx - px);
        if (d0 >= 0 !== d1 >= 0) {
          const u = d0 / (d0 - d1);
          spare[left++] = fx + (tx - fx) * u;
          spare[left++] = fy + (ty - fy) * u;
        }
        if (d1 >= 0) {
          spare[left++] = tx;
          spare[left++] = ty;
        }
        [fx, fy, d0] = [tx, ty, d1];
      }
      count = left / 2;
      [cut, spare] = [spare, cut];
      [px, py] = [qx, qy];
    }
    return count;
  }
}

/** Area of the first `count` corners in `cut`. */
function cutArea(count: number) {
  let twice = 0;
  for (let k = 0, p = count - 1; k < count; p = k++)
    twice += cut[p * 2] * cut[k * 2 + 1] - cut[k * 2] * cut[p * 2 + 1];
  return Math.abs(twice) / 2;
}

/** Indices of `faces`, farthest first, without those covered by another. */
export function paintOrder(faces: PaintFace[]): number[] {
  const all = new Faces(faces);
  const { n, area, box, plane } = all;
  // What lies under each face, found by sweeping across the screen.
  const under = new Pairs();
  const sweep: number[] = [];
  for (let i = 0; i < n; i++) if (Math.abs(area[i]) > SPECK) sweep.push(i);
  sweep.sort((i, j) => box[i * 4] - box[j * 4]);
  const open = new Int32Array(sweep.length);
  let opened = 0;
  const seen = new Uint8Array(n);
  /** Leaves out `lower` if the part of it below another face, of this area, is all of it. */
  const cover = (lower: number, shared: number) => {
    if (faces[lower].coverable && shared >= Math.abs(area[lower]) * (1 - 1e-6)) seen[lower] = 1;
  };
  for (const i of sweep) {
    const [left, top, right, bottom] = [box[i * 4], box[i * 4 + 1], box[i * 4 + 2], box[i * 4 + 3]];
    let kept = 0;
    for (let s = 0; s < opened; s++) {
      const j = open[s];
      if (seen[j]) continue;
      if (seen[i]) {
        open[kept++] = j;
        continue;
      }
      const x1 = Math.min(right, box[j * 4 + 2]);
      if (box[j * 4 + 2] <= left) continue;
      open[kept++] = j;
      if (box[j * 4 + 1] >= bottom || box[j * 4 + 3] <= top) continue;
      // How far the one is above the other, first in the middle of the box both reach into.
      const x0 = Math.max(left, box[j * 4]);
      const y0 = Math.max(top, box[j * 4 + 1]);
      const y1 = Math.min(bottom, box[j * 4 + 3]);
      let lead = all.rise(i, (x0 + x1) / 2, (y0 + y1) / 2) - all.rise(j, (x0 + x1) / 2, (y0 + y1) / 2);
      const vary =
        (Math.abs(plane[i * 7 + 1] - plane[j * 7 + 1]) * (x1 - x0) +
          Math.abs(plane[i * 7 + 2] - plane[j * 7 + 2]) * (y1 - y0)) / 2;
      // Pressed together all over, or clear of each other all over: no need to look closer.
      const settled = Math.abs(lead) + vary < PRESSED || Math.abs(lead) - vary >= PRESSED;
      if (Math.abs(lead) < PRESSED) lead = faces[i].layer - faces[j].layer || i - j;
      // Most pairs are far enough apart, or far enough into each other, to tell from their edges.
      const meets = lead > 0 ? all.meet(i, j) : all.meet(j, i);
      if (meets === CLEAR) continue;
      let shared = meets === INSIDE ? Infinity : 0;
      if (!settled || meets === UNSURE) {
        const count = all.overlap(i, j);
        shared = count > 2 ? cutArea(count) : 0;
        if (shared < SPECK) continue;
        if (!settled) {
          lead = 0;
          for (let k = 0; k < count; k++) {
            const [x, y] = [cut[k * 2], cut[k * 2 + 1]];
            const d = all.heightAt(i, x, y) - all.heightAt(j, x, y);
            if (Math.abs(d) > Math.abs(lead)) lead = d;
          }
          if (Math.abs(lead) < PRESSED) lead = faces[i].layer - faces[j].layer || i - j;
        }
      }
      const [upper, lower] = lead > 0 ? [i, j] : [j, i];
      under.add(upper, lower);
      if (settled) cover(lower, shared);
    }
    if (!seen[i]) open[kept++] = i;
    opened = kept;
  }

  // The faces under each face, lowest index first: sorted by what lies below, then by what is above.
  const once = sorted(under.second, under.first, under.length, n);
  const { second: below, start } = sorted(once.second, once.first, under.length, n);
  const next = start.slice();

  // Walk the faces in one fixed order, painting whatever lies under a face just before it, so
  // faces that do not overlap keep their places from frame to frame.
  const order: number[] = [];
  const stack = new Int32Array(n);
  for (let root = 0; root < n; root++) {
    if (seen[root]) continue;
    seen[root] = 1;
    stack[0] = root;
    let depth = 1;
    while (depth) {
      const face = stack[depth - 1];
      if (next[face] < start[face + 1]) {
        const lower = below[next[face]++];
        if (!seen[lower]) {
          seen[lower] = 1;
          stack[depth++] = lower;
        }
      } else {
        order.push(face);
        depth--;
      }
    }
  }
  return order;
}
