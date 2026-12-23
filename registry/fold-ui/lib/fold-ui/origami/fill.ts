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
const turnOf = (a: Point, b: Point) =>
  Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);

type Rows = { y0: number; step: number; rows: number[][] };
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
  const made = { y0, step, rows };
  ROWS.set(rings, made);
  return made;
}

/** Even-odd test against a set of rings. The rings must not change afterwards. */
export function insideRings([x, y]: Point, rings: Point[][]): boolean {
  const { y0, step, rows } = rowsOf(rings);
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
  private stopped?: { step: number; stops: Stop[] };
  /** The samples with their place and direction, kept for the next lookup. */
  stops(step: number): Stop[] {
    if (this.stopped?.step !== step)
      this.stopped = { step, stops: this.samples(step).map((s) => ({ s, p: this.at(s), d: this.dir(s) })) };
    return this.stopped.stops;
  }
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
  const outers = rings.filter((r) => area(r) > 0).map((r) => [r]);
  for (const h of rings.filter((r) => area(r) <= 0)) {
    const home = outers
      .filter(([o]) => insideRings(h[0], [o]))
      .sort((a, b) => area(a[0]) - area(b[0]))[0];
    (home ?? outers[0])?.push(h);
  }
  return outers;
}

type Step = { from: number; to: number; cost: number };

const boxGap = (a: Lap["box"], b: Lap["box"]) =>
  Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));

/** Cheapest forward step from lap `a` to lap `b`; leaving `room` costs extra. */
function stepBetween(a: Lap, b: Lap, room: Point[][], w: number, bound = Infinity): Step {
  let best: Step = { from: 0, to: 0, cost: bound };
  if (boxGap(a.box, b.box) >= bound) return best;
  const ends = b.stops(w * 0.4);
  for (const { s, p, d } of a.stops(w * 0.4)) {
    // A step never costs less than its length, so most pairs are out on distance alone.
    let reach = best.cost * best.cost * (1 + 1e-9);
    for (const { s: t, p: q, d: e } of ends) {
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      if (dx * dx + dy * dy > reach) continue;
      const l = dist(p, q);
      const v = sub(q, p);
      const [t1, t2] = [Math.abs(turnOf(d, v)), Math.abs(turnOf(v, e))];
      if (Math.max(t1, t2) > 2.6) continue;
      const cost = l + w * 0.35 * (t1 * t1 + t2 * t2) * 0.6;
      if (cost >= best.cost) continue;
      const n = Math.max(2, Math.ceil(l / (w * 0.3)));
      const withOut = (out: number) => cost + (out / n) * l * 20;
      let out = 0;
      for (let k = 1; k < n && withOut(out) < best.cost; k++) if (!insideRings(lerp(p, q, k / n), room)) out++;
      if (withOut(out) >= best.cost) continue;
      best = { from: s, to: t, cost: withOut(out) };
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

/** Walk through every lap of one connected part, from `entry` to wherever the last lap ends. */
function tour(laps: Lap[], rings: Point[][], w: number, entry?: { lap: number; at: number }) {
  const room = inset(rings, w * 0.49);
  // Spanning tree over the cheapest steps.
  const n = laps.length;
  const root = entry?.lap ?? 0;
  const parent = new Array<number>(n).fill(-1);
  const out: Step[] = [];
  const best = new Array<number>(n).fill(Infinity);
  const done = new Array<boolean>(n).fill(false);
  best[root] = 0;
  const kids: number[][] = laps.map(() => []);
  for (let round = 0; round < n; round++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && best[i] < Infinity && (u < 0 || best[i] < best[u])) u = i;
    if (u < 0) return null;
    done[u] = true;
    if (parent[u] >= 0) kids[parent[u]].push(u);
    for (let v = 0; v < n; v++) {
      if (done[v]) continue;
      const s = stepBetween(laps[u], laps[v], room, w, best[v]);
      if (s.cost >= best[v]) continue;
      best[v] = s.cost;
      parent[v] = u;
      out[v] = s;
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
      const back = stepBetween(laps[k], lap, room, w);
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
 * holds for the turn after a hop, seen backwards.
 */
function runFor(turn: number, lean: number): number {
  const size = Math.abs(turn);
  const tip = Math.PI - size;
  const outer = size < 1e-7 ? 0 : -Math.tan(size / 2) / 2;
  const inner = size < 1e-7 ? 0 : outer + 1 / Math.tan(fanSectors(tip, fanPairs(tip)).rim);
  const left = Math.sign(turn) || 1;
  return Math.max(inner - (left * lean) / 2, outer + (left * lean) / 2);
}

type Hop = { from: number; lap: number; to: number; pts: [Point, Point, Point, Point]; cost: number };

/**
 * Cheapest hop from lap `a` to a separate part of the shape. The band folds straight down along a
 * line, runs behind as a vertical wall and folds flat again further along the same line. Seen from
 * the front the wall is only that line. Both creases must lie inside the shape, and the band must
 * cross them at a slant: that slant is what carries it sideways.
 */
function hopTo(a: Lap, laps: Lap[], here: Point[][], there: Point[][], w: number): Hop | null {
  const thinned = (l: Lap, n: number) => {
    const all = l.samples(w * 0.4);
    const skip = Math.ceil(all.length / n);
    return all.filter((_, i) => i % skip === 0).map((s) => ({ s, p: l.at(s), d: l.dir(s) }));
  };
  const from = thinned(a, 40);
  const found: Hop[] = [];
  laps.forEach((b, lap) => {
    const to = thinned(b, Math.max(12, Math.ceil(60 / laps.length)));
    for (let k = 0; k < 24; k++) {
      const h = (k * Math.PI) / 12;
      const d: Point = [Math.cos(h), Math.sin(h)];
      const near = (turn: number) => Math.abs(turn) < 2.4;
      const starts = from.map((f) => ({ ...f, turn: turnOf(f.d, d) })).filter((f) => near(f.turn));
      const ends = to.map((t) => ({ ...t, turn: turnOf(d, t.d) })).filter((t) => near(t.turn));
      for (const f of starts)
        for (const t of ends) {
          // Longer runs change the slant, and the slant decides how long the runs must be.
          let run = w * 0.6;
          for (let tries = 0; tries < 4; tries++) {
            const p: Point = [f.p[0] + d[0] * run, f.p[1] + d[1] * run];
            const q: Point = [t.p[0] - d[0] * run, t.p[1] - d[1] * run];
            const c = sub(q, p);
            const l = Math.hypot(...c);
            const cos = (c[0] * d[0] + c[1] * d[1]) / (l || 1);
            if (l < w * 0.1 || cos < 0.4 || cos > 0.9) break;
            const lean = (cos * l) / (d[0] * c[1] - d[1] * c[0]);
            const need = w * (0.04 + Math.max(runFor(f.turn, lean), runFor(t.turn, lean)));
            if (need > run + 1e-9) {
              run = need + w * 0.02;
              continue;
            }
            const cost = l / cos + 2 * (run - w * 0.6) + w * 0.3 * (f.turn ** 2 + t.turn ** 2);
            found.push({ from: f.s, lap, to: t.s, pts: [f.p, p, q, t.p], cost });
            break;
          }
        }
    }
  });
  found.sort((x, y) => x.cost - y.cost);
  // The whole crease and the run up to it stay inside the shape.
  let best: { hop: Hop; out: number } | null = null;
  for (const hop of found.slice(0, 4000)) {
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
    }
    // The turns next to the hop must not poke out either.
    if (!insideRings(mitre(f, a.dir(hop.from), d, w, 0.96), here)) out++;
    if (!insideRings(mitre(t, d, laps[hop.lap].dir(hop.to), w, 0.96), there)) out++;
    const n: Point = [(-d[1] / run) * w * 0.48, (d[0] / run) * w * 0.48];
    for (const side of [-1, 1]) {
      if (!insideRings([f[0] + n[0] * side, f[1] + n[1] * side], here)) out++;
      if (!insideRings([t[0] + n[0] * side, t[1] + n[1] * side], there)) out++;
    }
    if (!best || out < best.out) best = { hop, out };
    if (!best.out) break;
  }
  return best && { ...best.hop, cost: best.hop.cost + best.out * w * 5 };
}

export type FillWalk = {
  points: Point[];
  /** `hops[i]`: the band goes from point i to i + 1 as a vertical wall. */
  hops: boolean[];
};

/** Centre line of one band of width `w` covering `rings`. */
export function fillWalk(rings: Point[][], w: number): FillWalk | null {
  const eps = w * 0.03;
  const parts = components(rings).map((part) => ({
    rings: part,
    laps: lapsOf(part, w)
      .map((r) => thinOut([...r, r[0]], eps).slice(0, -1))
      .filter((r) => r.length > 1)
      .map((r) => new Lap(r)),
  }));
  const total = parts.reduce((s, p) => s + p.laps.length, 0);
  if (!total || total > 400 || parts.some((p) => !p.laps.length)) return null;
  const clean = (path: Point[], rings: Point[][]) => soften(thinOut(path, eps * 0.5), rings, w);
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
      const t = tour(part.laps, part.rings, w, entry);
      if (!t) return null;
      const lap = part.laps[t.end.lap];
      if (!open.size) {
        add(clean([...t.path, lap.at(t.end.at + Math.min(w * 0.3, lap.length * 0.1))], part.rings));
        return { points, hops, cost };
      }
      let next: { hop: Hop; to: number } | null = null;
      for (const to of open) {
        const hop = hopTo(lap, parts[to].laps, part.rings, parts[to].rings, w);
        if (hop && (!next || hop.cost < next.hop.cost)) next = { hop, to };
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
