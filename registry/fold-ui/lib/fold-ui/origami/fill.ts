/**
 * Fill router: one walk for a constant-width band that covers ANY shape.
 *
 * The band follows the outline at half its own width, so its outer edge lies exactly on the
 * outline and sharp corners come out sharp. Further laps run inside the first until the shape is
 * full. Holes are laps of their own. All laps run counter-clockwise, so neighbours run side by side
 * and a slanted step joins them; the walk visits them as a tree and only ever moves forward.
 * Separate parts of a shape are joined by hops the viewer sees edge-on.
 */
import { EndType, FillRule, JoinType, differenceD, inflatePathsD, unionD } from "clipper2-ts";
import type { Point } from "./geometry";
import type { PolygonRegion } from "./mesh";

type XY = { x: number; y: number };
const PRECISION = 6;
const toPaths = (rings: Point[][]): XY[][] => rings.map((r) => r.map(([x, y]) => ({ x, y })));
const toRings = (paths: XY[][]): Point[][] => paths.map((r) => r.map(({ x, y }): Point => [x, y]));
const area = (r: Point[]) =>
  r.reduce((s, [x, y], i) => {
    const [u, v] = r[(i + 1) % r.length];
    return s + (x * v - u * y) / 2;
  }, 0);
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const lerp = (a: Point, b: Point, k: number): Point => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
];
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const angleBetween = (ax: number, ay: number, bx: number, by: number) =>
  Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
const turnOf = (a: Point, b: Point) => angleBetween(a[0], a[1], b[0], b[1]);

type Rows = { y0: number; step: number; rows: Float64Array[] };
const ROWS = new WeakMap<Point[][], Rows>();

/** Edges sorted into horizontal rows, so a lookup only meets the few edges beside the point. */
function rowsOf(rings: Point[][]): Rows {
  const known = ROWS.get(rings);
  if (known) return known;
  let [y0, y1, count] = [Infinity, -Infinity, 0];
  for (const r of rings)
    for (const [, y] of r) {
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      count++;
    }
  const n = Math.min(256, Math.max(1, count));
  const step = (y1 - y0) / n || 1;
  const rows: number[][] = Array.from({ length: n }, () => []);
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[j];
      const [bx, by] = r[i];
      if (ay === by) continue;
      const from = Math.max(0, Math.floor((Math.min(ay, by) - y0) / step) - 1);
      const to = Math.min(n - 1, Math.floor((Math.max(ay, by) - y0) / step) + 1);
      for (let k = from; k <= to; k++) rows[k].push(ax, ay, bx, by);
    }
  const made = { y0, step, rows: rows.map((row) => Float64Array.from(row)) };
  ROWS.set(rings, made);
  return made;
}

/** Even-odd test against a set of rings. The rings must not change afterwards. */
export function insideRings(p: Point, rings: Point[][]): boolean {
  return insideRows(p[0], p[1], rowsOf(rings));
}

function insideRows(x: number, y: number, { y0, step, rows }: Rows): boolean {
  const row = rows[Math.floor((y - y0) / step)];
  let inside = false;
  if (row)
    for (let i = 0; i < row.length; i += 4) {
      const ay = row[i + 1];
      const by = row[i + 3];
      if (ay <= y !== by <= y && x < row[i] + ((y - ay) / (by - ay)) * (row[i + 2] - row[i]))
        inside = !inside;
    }
  return inside;
}

/** The same against one ring that is only asked about a few times, so sorting its edges does not pay. */
function insideRing([x, y]: Point, ring: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j];
    const [bx, by] = ring[i];
    if (ay <= y !== by <= y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside;
  }
  return inside;
}

/** One silhouette for all regions: outer rings positive, holes negative. */
export function silhouette(regions: PolygonRegion[]): Point[][] {
  const solid = regions.flatMap((r) =>
    toRings(differenceD(toPaths([r.outer]), toPaths(r.holes), FillRule.NonZero, PRECISION)),
  );
  const all = toRings(unionD(toPaths(solid), FillRule.NonZero, PRECISION));
  const total = Math.abs(all.reduce((s, r) => s + area(r), 0));
  return all.filter((r) => Math.abs(area(r)) > total * 1e-5);
}

function inset(rings: Point[][], by: number): Point[][] {
  return toRings(
    inflatePathsD(toPaths(rings), -by, JoinType.Miter, EndType.Polygon, 3, PRECISION),
  ).filter((r) => r.length > 2 && Math.abs(area(r)) > 1e-7);
}

// ---- Laps ------------------------------------------------------------------

type Stop = { s: number; p: Point; d: Point };

class Lap {
  readonly pts: Point[];
  readonly acc: number[] = [0];
  readonly length: number;
  readonly box: [number, number, number, number];
  constructor(ring: Point[]) {
    this.pts = area(ring) >= 0 ? ring : [...ring].reverse();
    for (let i = 0; i < this.pts.length; i++)
      this.acc.push(this.acc[i] + dist(this.pts[i], this.pts[(i + 1) % this.pts.length]));
    this.length = this.acc[this.pts.length];
    const [xs, ys] = [this.pts.map((p) => p[0]), this.pts.map((p) => p[1])];
    this.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  private seg(s: number): number {
    let lo = 0;
    let hi = this.pts.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (this.acc[m] <= s) lo = m;
      else hi = m - 1;
    }
    return lo;
  }
  private wrap(s: number): number {
    const m = s % this.length;
    return m < 0 ? m + this.length : m;
  }
  at(s: number): Point {
    const m = this.wrap(s);
    const i = this.seg(m);
    const l = this.acc[i + 1] - this.acc[i] || 1;
    return lerp(this.pts[i], this.pts[(i + 1) % this.pts.length], (m - this.acc[i]) / l);
  }
  dir(s: number): Point {
    const i = this.seg(this.wrap(s));
    return sub(this.pts[(i + 1) % this.pts.length], this.pts[i]);
  }
  /** Points from `a` forward to `b` (b >= a), corners included. */
  slice(a: number, b: number): Point[] {
    const out = [this.at(a)];
    const base = Math.floor(a / this.length) * this.length;
    for (let turn = base; turn <= b; turn += this.length)
      for (let i = 0; i < this.pts.length; i++) {
        const s = turn + this.acc[i];
        if (s > a + 1e-9 && s < b - 1e-9) out.push(this.pts[i]);
      }
    out.push(this.at(b));
    return out;
  }
  /** Sample parameters spread over the edges, away from corners where possible. */
  samples(step: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.pts.length; i++) {
      const l = this.acc[i + 1] - this.acc[i];
      const n = Math.max(1, Math.round(l / step));
      for (let k = 0; k < n; k++) out.push(this.acc[i] + (l * (k + 0.5)) / n);
    }
    const skip = Math.ceil(out.length / 90);
    return out.filter((_, i) => i % skip === 0);
  }
  private stopped?: { step: number; stops: Stops };
  /** The samples with their place and direction, kept for the next lookup. */
  stops(step: number): Stops {
    if (this.stopped?.step !== step) this.stopped = { step, stops: stopsOf(this, this.samples(step)) };
    return this.stopped.stops;
  }
}

/** Neighbouring stops that share one box. */
const RUN = 8;
type Stops = {
  count: number;
  /** Per stop: s, x, y, direction x and y, and one over the length of the direction. */
  at: Float64Array;
  /** Per run of `RUN` stops: least x and y, greatest x and y. */
  boxes: Float64Array;
};

function stopsOf(lap: Lap, samples: number[]): Stops {
  const at = new Float64Array(samples.length * 6);
  const boxes = new Float64Array(Math.ceil(samples.length / RUN) * 4);
  samples.forEach((s, i) => {
    const [x, y] = lap.at(s);
    const [dx, dy] = lap.dir(s);
    at.set([s, x, y, dx, dy, 1 / Math.hypot(dx, dy)], i * 6);
    const k = Math.floor(i / RUN) * 4;
    if (i % RUN === 0) boxes.set([x, y, x, y], k);
    boxes[k] = Math.min(boxes[k], x);
    boxes[k + 1] = Math.min(boxes[k + 1], y);
    boxes[k + 2] = Math.max(boxes[k + 2], x);
    boxes[k + 3] = Math.max(boxes[k + 3], y);
  });
  return { count: samples.length, at, boxes };
}

/** Parts of `rings` that a band reaching `by` to both sides cannot enter. */
function tooThin(rings: Point[][], by: number): Point[][][] {
  const core = toPaths(inset(rings, by));
  const open = inflatePathsD(core, by * 1.02, JoinType.Miter, EndType.Polygon, 20, PRECISION);
  return components(toRings(differenceD(toPaths(rings), open, FillRule.EvenOdd, PRECISION))).filter(
    (part) => part.reduce((s, r) => s + area(r), 0) > by * by * 0.3,
  );
}

/** Lap spacing in band widths. Laps overlap a little, or slits open where a corner is thinned. */
const LAP = 0.94;

/** Every lap needed to cover `rings` with a band of width `w`. */
function lapsOf(rings: Point[][], w: number): Point[][] {
  const out: Point[][] = [];
  let left = components(rings);
  for (let k = 0; k < 200 && left.length; k++) {
    const next: Point[][] = [];
    // Narrower than the band: one lap as deep inside as it still fits. Limbs of a wider part only
    // get one when the band covers more than it spills; inside the shape nothing can spill.
    const cover = (part: Point[][], depths: number[], limb: boolean): void => {
      for (const [i, d] of depths.entries()) {
        if (limb && !k && d < 0.25) return;
        const lap = inset(part, w * d);
        if (!lap.length) continue;
        out.push(...lap);
        for (const rest of tooThin(part, w * d)) cover(rest, depths.slice(i + 1), true);
        return;
      }
    };
    for (const part of left) {
      cover(part, [0.5, 0.4, 0.3, 0.2, 0.1, 0.04], false);
      next.push(...inset(part, w * LAP));
    }
    left = components(next);
  }
  return out;
}

/** Group outer rings with the holes inside them. */
export function components(rings: Point[][]): Point[][][] {
  const sizes = rings.map(area);
  const outers = rings.flatMap((r, i) => (sizes[i] > 0 ? [{ part: [r], size: sizes[i] }] : []));
  rings.forEach((h, i) => {
    if (sizes[i] > 0) return;
    let home: (typeof outers)[number] | undefined;
    for (const o of outers)
      if ((!home || o.size < home.size) && insideRing(h[0], o.part[0])) home = o;
    (home ?? outers[0])?.part.push(h);
  });
  return outers.map((o) => o.part);
}

type Step = { from: number; to: number; cost: number };

const boxGap = (a: Lap["box"], b: Lap["box"]) =>
  Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));

/** Cheapest forward step from lap `a` to lap `b`; leaving `room` costs extra. */
function stepBetween(a: Lap, b: Lap, room: Point[][], w: number, bound = Infinity): Step {
  let best: Step = { from: 0, to: 0, cost: bound };
  if (boxGap(a.box, b.box) >= bound) return best;
  const starts = a.stops(w * 0.4);
  const ends = b.stops(w * 0.4);
  const [A, B, boxes] = [starts.at, ends.at, ends.boxes];
  const [x0, y0, x1, y1] = b.box;
  const bend = w * 0.35 * 0.6;
  const rows = rowsOf(room);
  // A step never costs less than its length, so most pairs are out on distance alone.
  let reach = best.cost * best.cost * (1 + 1e-9);
  for (let i = 0; i < starts.count * 6; i += 6) {
    const px = A[i + 1];
    const py = A[i + 2];
    const gx = Math.max(0, x0 - px, px - x1);
    const gy = Math.max(0, y0 - py, py - y1);
    if (gx * gx + gy * gy > reach) continue;
    for (let j = 0; j < ends.count; j++) {
      if (j % RUN === 0) {
        const k = (j / RUN) * 4;
        const hx = Math.max(0, boxes[k] - px, px - boxes[k + 2]);
        const hy = Math.max(0, boxes[k + 1] - py, py - boxes[k + 3]);
        if (hx * hx + hy * hy > reach) {
          j += RUN - 1;
          continue;
        }
      }
      const e = j * 6;
      const dx = B[e + 1] - px;
      const dy = B[e + 2] - py;
      const square = dx * dx + dy * dy;
      if (square > reach) continue;
      // The first terms of an angle squared, by its cosine: a cheap floor before the exact angles.
      const long = Math.sqrt(square);
      const u = 1 - ((A[i + 3] * dx + A[i + 4] * dy) * A[i + 5]) / long;
      const v2 = 1 - ((B[e + 3] * dx + B[e + 4] * dy) * B[e + 5]) / long;
      // Turns over 2.6 are never taken.
      if (u > 1.8569 || v2 > 1.8569) continue;
      const floor =
        u * (2 + u * (1 / 3 + u * (4 / 45 + u / 35))) + v2 * (2 + v2 * (1 / 3 + v2 * (4 / 45 + v2 / 35)));
      if ((long + bend * floor) * (1 - 1e-9) > best.cost) continue;
      const l = Math.hypot(dx, dy);
      const t1 = Math.abs(angleBetween(A[i + 3], A[i + 4], dx, dy));
      const t2 = Math.abs(angleBetween(dx, dy, B[e + 3], B[e + 4]));
      if (t1 > 2.6 || t2 > 2.6) continue;
      const cost = l + w * 0.35 * (t1 * t1 + t2 * t2) * 0.6;
      if (cost >= best.cost) continue;
      const n = Math.max(2, Math.ceil(l / (w * 0.3)));
      let out = 0;
      let total = cost;
      for (let k = 1; k < n && total < best.cost; k++)
        if (!insideRows(px + dx * (k / n), py + dy * (k / n), rows)) total = cost + (++out / n) * l * 20;
      if (total >= best.cost) continue;
      best = { from: A[i], to: B[e], cost: total };
      reach = best.cost * best.cost * (1 + 1e-9);
    }
  }
  return best;
}

/** Outer mitre corner of a band of width `w` that arrives at `p` along `a` and leaves along `b`. */
function mitre(p: Point, a: Point, b: Point, w: number, share = 1): Point {
  const turn = turnOf(a, b);
  const side = -Math.sign(turn) || 1;
  const h = Math.atan2(a[1], a[0]) + turn / 2;
  const l = (share * w) / 2 / Math.max(0.05, Math.cos(turn / 2));
  return [p[0] - Math.sin(h) * l * side, p[1] + Math.cos(h) * l * side];
}

/**
 * Split corners whose outer mitre would poke out of the shape: hairpins, and tips of thin laps.
 * Corners that follow a sharp corner of the outline keep it.
 */
function soften(pts: Point[], rings: Point[][], w: number): Point[] {
  const out: Point[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = sub(pts[i], pts[i - 1]);
    const b = sub(pts[i + 1], pts[i]);
    const turn = turnOf(a, b);
    const size = Math.abs(turn);
    if (
      size < 1.2 ||
      (size < 2.87 && [0.5, 0.75, 0.96].every((k) => insideRings(mitre(pts[i], a, b, w, k), rings)))
    ) {
      out.push(pts[i]);
      continue;
    }
    const parts = size > 2 ? 2 : 1;
    const h = Math.atan2(a[1], a[0]);
    // A tiny polygon around the corner: `parts + 1` equal turns instead of one.
    const e = w * 0.04;
    const steps = Array.from({ length: parts }, (_, k): Point => {
      const to = h + (turn * (k + 1)) / (parts + 1);
      return [Math.cos(to) * e, Math.sin(to) * e];
    });
    let at: Point = [
      pts[i][0] - steps.reduce((s, d) => s + d[0], 0) / 2,
      pts[i][1] - steps.reduce((s, d) => s + d[1], 0) / 2,
    ];
    out.push(at);
    for (const d of steps) out.push((at = [at[0] + d[0], at[1] + d[1]]));
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Drop vertices while every dropped one stays within `eps` of its chord. */
export function thinOut(pts: Point[], eps: number): Point[] {
  const keep = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = i + 1;
    for (let k = i + 2; k < pts.length; k++) {
      const c = sub(pts[k], pts[i]);
      const l = Math.hypot(...c);
      if (l < 1e-9) break;
      let ok = true;
      for (let m = i + 1; m < k && ok; m++) {
        const v = sub(pts[m], pts[i]);
        const u = (v[0] * c[0] + v[1] * c[1]) / l;
        ok = Math.abs(v[0] * c[1] - v[1] * c[0]) / l <= eps && u >= -eps && u <= l + eps;
      }
      if (!ok) break;
      j = k;
    }
    keep.push(pts[j]);
    i = j;
  }
  return keep;
}

type Part = {
  rings: Point[][];
  laps: Lap[];
  /** The cheapest step from one lap to another, by lap numbers. */
  step(from: number, to: number, bound?: number): Step;
};

function partOf(rings: Point[][], laps: Lap[], w: number): Part {
  const room = inset(rings, w * 0.49);
  // A walk is tried from several starts, and each asks for the same steps again.
  const known = new Map<number, Step & { bound: number }>();
  const step = (from: number, to: number, bound = Infinity): Step => {
    const key = from * laps.length + to;
    const old = known.get(key);
    // One found below its bound is the cheapest of all; otherwise only a higher bound can find one.
    if (old && (old.cost < old.bound || bound <= old.bound)) return old;
    const made = { ...stepBetween(laps[from], laps[to], room, w, bound), bound };
    known.set(key, made);
    return made;
  };
  return { rings, laps, step };
}

/** Walk through every lap of one connected part, from `entry` to wherever the last lap ends. */
function tour({ laps, step }: Part, w: number, entry?: { lap: number; at: number }) {
  // Spanning tree over the cheapest steps.
  const n = laps.length;
  const root = entry?.lap ?? 0;
  const parent = new Array<number>(n).fill(-1);
  const out: Step[] = [];
  const best = new Array<number>(n).fill(Infinity);
  const done = new Array<boolean>(n).fill(false);
  best[root] = 0;
  const kids: number[][] = laps.map(() => []);
  // Few steps end up in the tree, so each waits until nothing cheaper is left, and is then looked
  // for within a growing cost. `low` is what it costs at least.
  const waiting: { u: number; round: number; low: number }[][] = laps.map(() => []);
  const lowest = new Array<number>(n).fill(Infinity);
  const since = new Array<number>(n).fill(-1);
  const look = (v: number) => {
    const list = waiting[v];
    let k = 0;
    for (let i = 1; i < list.length; i++) if (list[i].low < list[k].low) k = i;
    const edge = list[k];
    const wider = Math.max(edge.low, w) * 2;
    // Of two equal steps the one from the lap reached first counts, so look a hair past the best.
    const enough = best[v] * (1 + 1e-9);
    const bound = wider > w * 1e4 || wider > enough ? enough : wider;
    const s = step(edge.u, v, bound);
    const found = s.cost < bound;
    if (found && (s.cost < best[v] || (s.cost === best[v] && edge.round < since[v]))) {
      best[v] = s.cost;
      parent[v] = edge.u;
      out[v] = s;
      since[v] = edge.round;
    }
    if (found || bound === enough) list.splice(k, 1);
    else edge.low = bound;
    lowest[v] = list.reduce((least, e) => Math.min(least, e.low), Infinity);
  };
  for (let round = 0; round < n; round++) {
    let u = -1;
    for (;;) {
      u = -1;
      let next = -1;
      for (let i = 0; i < n; i++) {
        if (done[i]) continue;
        if (best[i] < Infinity && (u < 0 || best[i] < best[u])) u = i;
        if (lowest[i] < Infinity && (next < 0 || lowest[i] < lowest[next])) next = i;
      }
      if (next < 0 || (u >= 0 && lowest[next] > best[u])) break;
      look(next);
    }
    if (u < 0) return null;
    done[u] = true;
    if (parent[u] >= 0) kids[parent[u]].push(u);
    for (let v = 0; v < n; v++) {
      if (done[v]) continue;
      const low = boxGap(laps[u].box, laps[v].box) * (1 - 1e-9);
      waiting[v].push({ u, round, low });
      lowest[v] = Math.min(lowest[v], low);
    }
  }
  const depth = (u: number): number => 1 + Math.max(0, ...kids[u].map(depth));
  const path: Point[] = [];
  const push = (ps: Point[]) => {
    for (const p of ps) if (!path.length || dist(p, path[path.length - 1]) > 1e-6) path.push(p);
  };
  const ahead = (lap: Lap, from: number, to: number) => {
    const d = (((to - from) % lap.length) + lap.length) % lap.length;
    return from + d;
  };
  let end = { lap: root, at: 0 };
  const visit = (u: number, start: number, exit: number | null) => {
    const lap = laps[u];
    const last = exit === null ? [...kids[u]].sort((a, b) => depth(b) - depth(a))[0] : undefined;
    // The lap first, then a second pass that only goes as far as the steps to the children need.
    let at = start + lap.length;
    push(lap.slice(start, at));
    const go = (to: number) => {
      const next = ahead(lap, at, to);
      if (next - at > 1e-9) push(lap.slice(at, next));
      at = next;
    };
    const order = kids[u]
      .filter((k) => k !== last)
      .sort((a, b) => ahead(lap, at, out[a].from) - ahead(lap, at, out[b].from));
    for (const k of order) {
      let back = step(k, u, w * 2);
      for (let bound = w * 2; back.cost >= bound && bound < Infinity; ) {
        bound = bound > w * 1e4 ? Infinity : bound * 2;
        back = step(k, u, bound);
      }
      go(out[k].from);
      visit(k, out[k].to, back.from);
      at = back.to;
    }
    if (last !== undefined) {
      go(out[last].from);
      visit(last, out[last].to, null);
    } else if (exit !== null) go(exit);
    else end = { lap: u, at };
  };
  const first = [...kids[root]].sort((a, b) => depth(b) - depth(a))[0];
  visit(root, entry?.at ?? (first === undefined ? laps[root].samples(w)[0] : out[first].from - 1e-6), null);
  return { path, end };
}

/** Pairs of creases a turn needs so that no sector of its fan is wider than the tip. */
export const fanPairs = (tip: number) => Math.max(1, Math.ceil((Math.PI / tip - 1) / 2 - 1e-6));

/** Angles of the first and last sector of a turn's fan, and of the forward sectors between them. */
export function fanSectors(tip: number, pairs: number): { rim: number; toward: number } {
  const total = (Math.PI + tip) / 2;
  const even = total / (pairs + 1);
  if (pairs < 2) return { rim: even, toward: even };
  const rim = Math.max(even, Math.min(tip, (total - (pairs - 1) * 0.1) / 2));
  return { rim, toward: (total - 2 * rim) / (pairs - 1) };
}

/**
 * Straight run, in band widths, between a turn and the slanted crease of a hop so that their creases
 * do not cross. `lean` is how far that crease moves forward per unit to the left. The same number
 * holds for the turn after a hop, seen backwards. Of the two limits returned, with `left` the sign of
 * the turn, the run is the larger of `inner - left * lean / 2` and `outer + left * lean / 2`.
 */
function runLimits(turn: number): [inner: number, outer: number] {
  const size = Math.abs(turn);
  const tip = Math.PI - size;
  const outer = size < 1e-7 ? 0 : -Math.tan(size / 2) / 2;
  const inner = size < 1e-7 ? 0 : outer + 1 / Math.tan(fanSectors(tip, fanPairs(tip)).rim);
  return [inner, outer];
}

type Hop = { from: number; lap: number; to: number; pts: [Point, Point, Point, Point]; cost: number };

/** Directions a hop may fold along. */
const HEADINGS = Array.from({ length: 24 }, (_, k): Point => [
  Math.cos((k * Math.PI) / 12),
  Math.sin((k * Math.PI) / 12),
]);
/** Cheapest hops of one pair of parts that get the full test. */
const TESTED = 4000;

/** Places on a lap where a hop may start or end, and what every heading asks of the turn there. */
type Landing = {
  stops: Stop[];
  /** Per stop and heading: the turn (NaN when too sharp) and the two halves of `runFor`. */
  turn: Float64Array;
  inner: Float64Array;
  outer: Float64Array;
};

function landing(lap: Lap, w: number, most: number, arriving: boolean): Landing {
  const all = lap.samples(w * 0.4);
  const skip = Math.ceil(all.length / most);
  const stops = all.filter((_, i) => i % skip === 0).map((s) => ({ s, p: lap.at(s), d: lap.dir(s) }));
  const size = stops.length * HEADINGS.length;
  const [turn, inner, outer] = [new Float64Array(size), new Float64Array(size), new Float64Array(size)];
  stops.forEach(({ d }, i) =>
    HEADINGS.forEach((h, k) => {
      const at = i * HEADINGS.length + k;
      const t = arriving ? turnOf(h, d) : turnOf(d, h);
      turn[at] = Math.abs(t) < 2.4 ? t : NaN;
      if (Math.abs(t) < 2.4) [inner[at], outer[at]] = runLimits(t);
    }),
  );
  return { stops, turn, inner, outer };
}

/** Numbers in a growing typed array: a hop search weighs far too many hops to make an object of each. */
class Numbers {
  data = new Float64Array(1024);
  size = 0;
  push(v: number) {
    if (this.size === this.data.length) {
      const more = new Float64Array(this.size * 2);
      more.set(this.data);
      this.data = more;
    }
    this.data[this.size++] = v;
  }
}

/** Visits 0..n-1 from low to high cost, equal costs in order, sorting no further than asked. */
function cheapestFirst(cost: Float64Array, n: number, visit: (i: number) => boolean) {
  const heap = Uint32Array.from({ length: n }, (_, i) => i);
  const before = (a: number, b: number) => cost[a] < cost[b] || (cost[a] === cost[b] && a < b);
  const sink = (at: number, size: number) => {
    const v = heap[at];
    for (;;) {
      let kid = 2 * at + 1;
      if (kid >= size) break;
      if (kid + 1 < size && before(heap[kid + 1], heap[kid])) kid++;
      if (!before(heap[kid], v)) break;
      heap[at] = heap[kid];
      at = kid;
    }
    heap[at] = v;
  };
  for (let i = (n >> 1) - 1; i >= 0; i--) sink(i, n);
  for (let size = n; size > 0; ) {
    if (!visit(heap[0])) return;
    heap[0] = heap[--size];
    sink(0, size);
  }
}

/**
 * Cheapest hop from lap `a` to a separate part of the shape. The band folds straight down along a
 * line, runs behind as a vertical wall and folds flat again further along the same line. Seen from
 * the front the wall is only that line. Both creases must lie inside the shape, and the band must
 * cross them at a slant: that slant is what carries it sideways.
 *
 * Hops that cost more than `bound` may be left out: the caller already has a cheaper one.
 */
function hopTo(
  a: Lap,
  from: Landing,
  laps: Lap[],
  to: Landing[],
  here: Point[][],
  there: Point[][],
  w: number,
  bound = Infinity,
): Hop | null {
  const heads = HEADINGS.length;
  // A hop is never shorter than the way it covers, less the runs its cost leaves out.
  const spare = w * 1.2;
  const slack = 1 + 1e-9;
  /** Every hop that costs more than `over`, up to `limit`; `more` tells whether dearer ones are left. */
  const gather = (over: number, limit: number) => {
    const cost = new Numbers();
    const which = new Numbers();
    const runs = new Numbers();
    let more = false;
    let base = 0;
    laps.forEach((b, lap) => {
      const ends = to[lap];
      const near = new Uint8Array(from.stops.length * ends.stops.length);
      let any = boxGap(a.box, b.box) - spare <= limit * slack;
      if (any) {
        any = false;
        from.stops.forEach((f, i) =>
          ends.stops.forEach((t, j) => {
            const gap = Math.sqrt((t.p[0] - f.p[0]) ** 2 + (t.p[1] - f.p[1]) ** 2) - spare;
            if (gap <= limit * slack) any = !!(near[i * ends.stops.length + j] = 1);
            else more = true;
          }),
        );
      } else more = true;
      if (any)
        for (let k = 0; k < heads; k++) {
          const [dx, dy] = HEADINGS[k];
          for (let i = 0; i < from.stops.length; i++) {
            const fk = i * heads + k;
            const turnF = from.turn[fk];
            if (turnF !== turnF) continue;
            const [fx, fy] = from.stops[i].p;
            const leftF = Math.sign(turnF) || 1;
            for (let j = 0; j < ends.stops.length; j++) {
              if (!near[i * ends.stops.length + j]) continue;
              const tk = j * heads + k;
              const turnT = ends.turn[tk];
              if (turnT !== turnT) continue;
              const [tx, ty] = ends.stops[j].p;
              // The way left after the shortest runs must still lead forward.
              if ((tx - fx) * dx + (ty - fy) * dy <= 0) continue;
              const leftT = Math.sign(turnT) || 1;
              // Longer runs change the slant, and the slant decides how long the runs must be.
              let run = w * 0.6;
              for (let tries = 0; tries < 4; tries++) {
                const cx = tx - dx * run - (fx + dx * run);
                const cy = ty - dy * run - (fy + dy * run);
                const dot = cx * dx + cy * dy;
                // The same test as below with room for rounding, without the slow square root.
                const square = cx * cx + cy * cy;
                if (dot <= 0 || dot * dot < 0.159 * square || dot * dot > 0.811 * square) break;
                const l = Math.hypot(cx, cy);
                const cos = dot / (l || 1);
                if (l < w * 0.1 || cos < 0.4 || cos > 0.9) break;
                const lean = (cos * l) / (dx * cy - dy * cx);
                const needF = Math.max(from.inner[fk] - (leftF * lean) / 2, from.outer[fk] + (leftF * lean) / 2);
                const needT = Math.max(ends.inner[tk] - (leftT * lean) / 2, ends.outer[tk] + (leftT * lean) / 2);
                const need = w * (0.04 + Math.max(needF, needT));
                if (need > run + 1e-9) {
                  run = need + w * 0.02;
                  continue;
                }
                const c = l / cos + 2 * (run - w * 0.6) + w * 0.3 * (turnF ** 2 + turnT ** 2);
                if (c > limit) more = true;
                else if (c > over) {
                  cost.push(c);
                  which.push(((base + j) * from.stops.length + i) * heads + k);
                  runs.push(run);
                }
                break;
              }
            }
          }
        }
      base += ends.stops.length;
    });
    return { cost, which, runs, more };
  };
  const hopAt = (code: number, run: number, cost: number): Hop => {
    const [dx, dy] = HEADINGS[code % heads];
    let rest = Math.floor(code / heads);
    const f = from.stops[rest % from.stops.length];
    rest = Math.floor(rest / from.stops.length);
    let lap = 0;
    while (rest >= to[lap].stops.length) rest -= to[lap++].stops.length;
    const t = to[lap].stops[rest];
    const p: Point = [f.p[0] + dx * run, f.p[1] + dy * run];
    const q: Point = [t.p[0] - dx * run, t.p[1] - dy * run];
    return { from: f.s, lap, to: t.s, pts: [f.p, p, q, t.p], cost };
  };
  /** How many test points of a hop miss the shape: the whole crease and the run up to it must not. */
  const missed = (hop: Hop, enough: number): number => {
    const [f, p, q, t] = hop.pts;
    const c = sub(q, p);
    const l = Math.hypot(...c);
    const d = sub(p, f);
    const run = Math.hypot(...d);
    const sin = Math.abs(d[0] * c[1] - d[1] * c[0]) / (l * run);
    const half = w / 2 / sin / l;
    let out = 0;
    for (const k of [-0.98, -0.6, 0, 0.6, 0.98]) {
      if (!insideRings([p[0] + c[0] * half * k, p[1] + c[1] * half * k], here)) out++;
      if (!insideRings([q[0] + c[0] * half * k, q[1] + c[1] * half * k], there)) out++;
      if (out >= enough) return out;
    }
    // The turns next to the hop must not poke out either.
    if (!insideRings(mitre(f, a.dir(hop.from), d, w, 0.96), here)) out++;
    if (!insideRings(mitre(t, d, laps[hop.lap].dir(hop.to), w, 0.96), there)) out++;
    if (out >= enough) return out;
    const n: Point = [(-d[1] / run) * w * 0.48, (d[0] / run) * w * 0.48];
    for (const side of [-1, 1]) {
      if (!insideRings([f[0] + n[0] * side, f[1] + n[1] * side], here)) out++;
      if (!insideRings([t[0] + n[0] * side, t[1] + n[1] * side], there)) out++;
    }
    return out;
  };
  // Look close by first. Only when nothing there fits is it worth weighing longer hops.
  let least = Infinity;
  for (const b of laps) least = Math.min(least, boxGap(a.box, b.box));
  const total = (b: { hop: Hop; out: number }) => b.hop.cost + b.out * w * 5;
  if (least - spare > bound * slack) return null;
  let best: { hop: Hop; out: number } | null = null;
  let seen = 0;
  for (let over = -Infinity, limit = least + w * 4; ; over = limit, limit = least + (limit - least) * 3) {
    const { cost, which, runs, more } = gather(over, limit);
    cheapestFirst(cost.data, cost.size, (i) => {
      if (cost.data[i] > bound * slack && (!best || total(best) > bound * slack)) return false;
      const hop = hopAt(which.data[i], runs.data[i], cost.data[i]);
      const out = missed(hop, best ? best.out : Infinity);
      if (!best || out < best.out) best = { hop, out };
      return best.out > 0 && ++seen < TESTED;
    });
    const found = best as { hop: Hop; out: number } | null;
    const settled = !more || found?.out === 0 || seen >= TESTED;
    if (settled || (limit >= bound * slack && (!found || total(found) > bound * slack)))
      return found && { ...found.hop, cost: total(found) };
  }
}

export type FillWalk = {
  points: Point[];
  /** `hops[i]`: the band goes from point i to i + 1 as a vertical wall. */
  hops: boolean[];
};

/** Centre line of one band of width `w` covering `rings`. */
export function fillWalk(rings: Point[][], w: number): FillWalk | null {
  const eps = w * 0.03;
  const parts = components(rings).map((part) => {
    const laps = lapsOf(part, w)
      .map((r) => thinOut([...r, r[0]], eps).slice(0, -1))
      .filter((r) => r.length > 1)
      .map((r) => new Lap(r));
    return partOf(part, laps, w);
  });
  const total = parts.reduce((s, p) => s + p.laps.length, 0);
  if (!total || total > 400 || parts.some((p) => !p.laps.length)) return null;
  const clean = (path: Point[], rings: Point[][]) => soften(thinOut(path, eps * 0.5), rings, w);
  const landings: Landing[][] = [];
  const landingsOf = (part: number) => {
    const { laps } = parts[part];
    const most = Math.max(12, Math.ceil(60 / laps.length));
    return (landings[part] ??= laps.map((l) => landing(l, w, most, true)));
  };
  const chain = (start: number): (FillWalk & { cost: number }) | null => {
    const points: Point[] = [];
    const hops: boolean[] = [];
    const add = (ps: Point[]) => {
      for (const p of ps) {
        points.push(p);
        hops.push(false);
      }
    };
    const open = new Set(parts.keys());
    let at = start;
    let entry: { lap: number; at: number } | undefined;
    let cost = 0;
    for (;;) {
      open.delete(at);
      const part = parts[at];
      const t = tour(part, w, entry);
      if (!t) return null;
      const lap = part.laps[t.end.lap];
      if (!open.size) {
        add(clean([...t.path, lap.at(t.end.at + Math.min(w * 0.3, lap.length * 0.1))], part.rings));
        return { points, hops, cost };
      }
      let next: { hop: Hop; to: number } | null = null;
      const from = landing(lap, w, 40, false);
      // Nearest first, so that most of the others are out on distance alone.
      const ways = [...open].map((to) => ({ to, gap: Math.min(...parts[to].laps.map((l) => boxGap(lap.box, l.box))) }));
      for (const { to } of ways.sort((a, b) => a.gap - b.gap || a.to - b.to)) {
        const hop = hopTo(lap, from, parts[to].laps, landingsOf(to), part.rings, parts[to].rings, w, next?.hop.cost);
        if (!hop) continue;
        if (!next || hop.cost < next.hop.cost || (hop.cost === next.hop.cost && to < next.to)) next = { hop, to };
      }
      if (!next) return null;
      const gap = (((next.hop.from - t.end.at) % lap.length) + lap.length) % lap.length;
      add(clean([...t.path, ...(gap > 1e-9 ? lap.slice(t.end.at, t.end.at + gap).slice(1) : [])], part.rings));
      add(next.hop.pts.slice(1, 3));
      hops[hops.length - 2] = true;
      cost += next.hop.cost;
      entry = { lap: next.hop.lap, at: next.hop.to };
      at = next.to;
    }
  };
  let best: ReturnType<typeof chain> = null;
  for (const start of parts.length > 5 ? [0] : parts.keys()) {
    const next = chain(start);
    if (next && (!best || next.cost < best.cost)) best = next;
  }
  return best && { points: best.points, hops: best.hops };
}
