/**
 * Band solver: folds ONE uncut square into a stroke-like silhouette of any topology.
 *
 * 1. Route: thin the shape to a stroke graph, recentre it on the exact outline and plan one walk
 *    that covers every stroke (dead ends turn back with a flip fold).
 * 2. Band: pleat the square into a strip as wide as the stroke and as long as one sheet side.
 * 3. Turns: a turn of angle a is two creases through the outer mitre corner, a/2 apart. Two
 *    reflections make a rotation, so the same side of the paper stays in front and the folded
 *    outline is exactly the mitred stroke.
 *
 * Every piece folds below the one before it, so the final state is a valid layer order by
 * construction. Holes are the ground the band walks around: nothing is ever cut.
 */
import { flat, map, rotateAboutEdge, type Joint, type Point, type Pose } from "./geometry";
import type { PolygonRegion } from "./mesh";
import { label, median, simplify, strokeGraph, thin, type Edge } from "./skeleton";
import type { Strip } from "./strip";
import {
  FoldableSheet,
  applyIso,
  assignFaceColors,
  compileUncutTarget,
  composeIso,
  isoToFlatPose,
  reflectIso,
  smoothStep,
  type Iso2,
  type SheetFace,
  type UncutCompileResult,
} from "./uncut";

/** Below this predicted match the shape is not a band and the other solvers do better. */
const MIN_BAND_IOU = 0.6;
const RASTER = 256;
const MARGIN = 4;
/** Pieces further apart than twice this many pixels cannot be joined without showing it. */
const MAX_BRIDGE = 2;
/** Turns sharper than this cannot use the mitre pair (the mitre runs away) and must flip. */
const MAX_TURN = (165 * Math.PI) / 180;
const MIN_FLIP = Math.PI / 4;
/** Skeleton branches shorter than this many widths, measured to the outline, are thinning noise. */
const SPUR = 0.9;

const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const along = (p: Point, d: Point, k: number): Point => [p[0] + d[0] * k, p[1] + d[1] * k];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const unit = (v: Point): Point => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};
const spin = ([x, y]: Point, a: number): Point => [
  x * Math.cos(a) - y * Math.sin(a),
  x * Math.sin(a) + y * Math.cos(a),
];
const turnOf = (a: Point, b: Point) => Math.atan2(cross(a, b), dot(a, b));
const pathLength = (p: Point[]) => p.reduce((s, q, i) => (i ? s + dist(q, p[i - 1]) : 0), 0);

// ---- Raster helpers --------------------------------------------------------

type Raster = { mask: Uint8Array; toWorld(p: Point): Point };

function rasterRings(rings: Point[][], box: [number, number, number, number]): Raster {
  const [x0, y0, x1, y1] = box;
  const scale = (RASTER - 2 * MARGIN) / Math.max(x1 - x0, y1 - y0, 1e-9);
  const mask = new Uint8Array(RASTER * RASTER);
  for (let py = 0; py < RASTER; py++) {
    const y = y0 + (py + 0.5 - MARGIN) / scale;
    const xs: number[] = [];
    for (const ring of rings)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j];
        const [bx, by] = ring[i];
        if (ay <= y !== by <= y) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil((xs[k] - x0) * scale + MARGIN - 0.5));
      const to = Math.min(RASTER - 1, Math.floor((xs[k + 1] - x0) * scale + MARGIN - 0.5));
      for (let px = from; px <= to; px++) mask[py * RASTER + px] = 1;
    }
  }
  return {
    mask,
    toWorld: ([px, py]) => [x0 + (px + 0.5 - MARGIN) / scale, y0 + (py + 0.5 - MARGIN) / scale],
  };
}

/** Distance from `p` along `d` to the nearest ring crossing. */
function rayToOutline(p: Point, d: Point, rings: Point[][]): number {
  let best = Infinity;
  for (const ring of rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j];
      const e = sub(ring[i], a);
      const den = cross(d, e);
      if (Math.abs(den) < 1e-12) continue;
      const r = sub(a, p);
      const t = cross(r, e) / den;
      const u = cross(r, d) / den;
      if (t > 1e-9 && t < best && u >= -1e-9 && u <= 1 + 1e-9) best = t;
    }
  return best;
}

// ---- Stroke graph on the exact outline -------------------------------------

type Stroke = { a: number; b: number; line: Point[]; length: number };
type Strokes = { width: number; nodes: Point[]; degree: number[]; edges: Stroke[]; rings: Point[][] };

function resample(path: Point[], step: number): Point[] {
  const total = pathLength(path);
  const n = Math.max(2, Math.round(total / step));
  const out: Point[] = [path[0]];
  let seg = 1;
  let done = 0;
  for (let k = 1; k < n; k++) {
    const want = (total * k) / n;
    while (seg < path.length - 1 && done + dist(path[seg - 1], path[seg]) < want)
      done += dist(path[seg - 1], path[seg++]);
    const l = dist(path[seg - 1], path[seg]) || 1;
    out.push(along(path[seg - 1], sub(path[seg], path[seg - 1]), (want - done) / l));
  }
  out.push(path[path.length - 1]);
  return out;
}

/** Tangent of a polyline end over roughly `reach`, pointing in walking direction. */
function endTangent(line: Point[], atEnd: boolean, reach: number): Point {
  const l = atEnd ? [...line].reverse() : line;
  let k = 1;
  while (k < l.length - 1 && dist(l[0], l[k]) < reach) k++;
  const d = unit(sub(l[k], l[0]));
  return atEnd ? [-d[0], -d[1]] : d;
}

function meet(p: Point, d: Point, q: Point, e: Point): Point | null {
  const den = cross(d, e);
  if (Math.abs(den) < 1e-6) return null;
  return along(p, d, cross(sub(q, p), e) / den);
}

/** Join two polylines across a gap: mitre when they really turn, straight otherwise. */
function join(a: Point[], b: Point[], width: number): Point[] {
  if (!a.length) return b;
  if (!b.length) return a;
  if (a.length > 1 && b.length > 1) {
    const da = endTangent(a, true, width * 0.4);
    const db = endTangent(b, false, width * 0.4);
    if (Math.abs(turnOf(da, db)) > 0.35) {
      const pa = a[a.length - 1];
      const m = meet(pa, da, b[0], db);
      if (m && dot(sub(m, pa), da) > -width && dot(sub(b[0], m), db) > -width && dist(m, pa) < 4 * width)
        return [...a, m, ...b];
    }
  }
  return [...a, ...b];
}

/** Snap a pixel path to the middle of the outline; drop samples where the stroke is not a plain band. */
function recentre(path: Point[], rings: Point[][], width: number): { p: Point; ok: boolean }[] {
  let pts = resample(path, width * 0.12);
  let ok = pts.map(() => true);
  for (let pass = 0; pass < 3; pass++) {
    const reach = 4;
    const next = pts.map((p, i) => {
      const d = unit(sub(pts[Math.min(pts.length - 1, i + reach)], pts[Math.max(0, i - reach)]));
      const n: Point = [-d[1], d[0]];
      const l = rayToOutline(p, n, rings);
      const r = rayToOutline(p, [-n[0], -n[1]], rings);
      const w = l + r;
      ok[i] = w > width * 0.75 && w < width * 1.2;
      return ok[i] ? along(p, n, (l - r) / 2) : p;
    });
    pts = next;
  }
  ok = ok.map((v, i) => v && (ok[i - 1] ?? true) && (ok[i + 1] ?? true));
  return pts.map((p, i) => ({ p, ok: ok[i] }));
}

/** Stretches of a path that lie on plain band. */
function plainRuns(path: Point[], rings: Point[][], width: number): Point[][] {
  const runs: Point[][] = [];
  let run: Point[] = [];
  for (const { p, ok } of recentre(path, rings, width)) {
    if (ok) run.push(p);
    else {
      if (run.length > 2) runs.push(run);
      run = [];
    }
  }
  if (run.length > 2) runs.push(run);
  return runs;
}

/** Grow the mask a pixel at a time until pieces that only touch at a point are one piece. */
function bridge(mask: Uint8Array): Uint8Array | null {
  let now = mask;
  for (let grow = 0; grow <= MAX_BRIDGE; grow++) {
    if (label(now, RASTER, RASTER).count === 1) return now;
    const next = now.slice();
    for (let i = RASTER; i < now.length - RASTER; i++)
      if (now[i]) next[i - 1] = next[i + 1] = next[i - RASTER] = next[i + RASTER] = 1;
    now = next;
  }
  return null;
}

function strokesOf(regions: PolygonRegion[]): Strokes | null {
  const rings = regions.flatMap((r) => [r.outer, ...r.holes]);
  const xs = rings.flat().map((p) => p[0]);
  const ys = rings.flat().map((p) => p[1]);
  const raster = rasterRings(rings, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
  const mask = bridge(raster.mask);
  if (!mask) return null;
  const graph = strokeGraph(thin(mask, RASTER, RASTER), RASTER, RASTER);
  if (!graph.edges.length || graph.edges.length > 400) return null;
  let edges: Edge[] = graph.edges.map((e) => ({ ...e, path: e.path.map(raster.toWorld) }));
  for (const e of edges) e.length = pathLength(e.path);
  const nodes = graph.nodes.map(raster.toWorld);

  // Stroke width: median chord across the outline, measured at right angles to the skeleton.
  const chords: number[] = [];
  for (const e of edges) {
    if (e.path.length < 9) continue;
    for (let i = 4; i < e.path.length - 4; i += 2) {
      const d = unit(sub(e.path[i + 4], e.path[i - 4]));
      const w =
        rayToOutline(e.path[i], [-d[1], d[0]], rings) + rayToOutline(e.path[i], [d[1], -d[0]], rings);
      if (Number.isFinite(w)) chords.push(w);
    }
  }
  const width = median(chords);
  if (!(width > 0)) return null;

  const root = nodes.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  const degrees = () => {
    const d = new Array<number>(nodes.length).fill(0);
    for (const e of edges) {
      d[find(e.a)]++;
      d[find(e.b)]++;
    }
    return d;
  };
  // An edge with no plain stretch of band on it is the inside of a junction, not a stroke.
  const solid = new Map<Edge, boolean>();
  for (const e of edges) solid.set(e, plainRuns(e.path, rings, width).length > 0);
  const inner = (e: Edge) => e.length < width * (solid.get(e) ? 1.1 : 2.5);
  // Thinning breaks one stroke into many edges, leaves spurs at corners and splits one crossing into
  // several nodes. Join plain bends first so an edge's length means something, then clean up.
  for (;;) {
    const d = degrees();
    const at = d.findIndex((n, v) => n === 2 && !edges.some((e) => find(e.a) === v && find(e.b) === v));
    if (at >= 0) {
      const pair = edges.filter((e) => find(e.a) === at || find(e.b) === at);
      const [p, q] = pair;
      const first = find(p.b) === at ? p.path : [...p.path].reverse();
      const second = find(q.a) === at ? q.path : [...q.path].reverse();
      const path = [...first.slice(0, -1), ...second];
      const merged: Edge = {
        a: find(p.b) === at ? p.a : p.b,
        b: find(q.a) === at ? q.b : q.a,
        path,
        length: pathLength(path),
      };
      solid.set(merged, plainRuns(path, rings, width).length > 0);
      edges = [...edges.filter((e) => !pair.includes(e)), merged];
      continue;
    }
    const drop = edges.findIndex((e) => {
      if (edges.length < 2) return false;
      const [a, b] = [find(e.a), find(e.b)];
      if (a === b) return inner(e);
      if ((d[a] === 1) === (d[b] === 1)) return false;
      // Measured to the outline, a corner spur is under 0.75 widths; a real stub is longer.
      const path = d[b] === 1 ? e.path : [...e.path].reverse();
      const tail = rayToOutline(path[path.length - 1], endTangent(path, true, width * 0.3), rings);
      return e.length + tail < width * SPUR;
    });
    if (drop >= 0) {
      edges.splice(drop, 1);
      continue;
    }
    const short = edges.findIndex((e) => inner(e) && d[find(e.a)] >= 3 && d[find(e.b)] >= 3);
    if (short < 0) break;
    const [e] = edges.splice(short, 1);
    const [a, b] = [find(e.a), find(e.b)];
    nodes[b] = [(nodes[a][0] + nodes[b][0]) / 2, (nodes[a][1] + nodes[b][1]) / 2];
    root[a] = b;
  }
  edges = edges.map((e) => ({ ...e, a: find(e.a), b: find(e.b) }));

  const degree = degrees();
  const out: Stroke[] = [];
  for (const e of edges) {
    // Mitre the plain runs together across the corners between them.
    let line = plainRuns(e.path, rings, width).reduce<Point[]>((acc, r) => join(acc, r, width), []);
    if (line.length < 2) line = [e.path[0], e.path[e.path.length - 1]];
    // Dead ends run on to the outline.
    for (const [node, atEnd] of [
      [e.a, false],
      [e.b, true],
    ] as const) {
      if (degree[node] !== 1) continue;
      const tip = atEnd ? line[line.length - 1] : line[0];
      const t = endTangent(line, atEnd, width * 0.5);
      const d: Point = atEnd ? t : [-t[0], -t[1]];
      const reach = rayToOutline(tip, d, rings);
      if (reach < width * 3) {
        const end = along(tip, d, reach);
        if (atEnd) line.push(end);
        else line.unshift(end);
      }
    }
    out.push({ a: e.a, b: e.b, line, length: pathLength(line) });
  }
  return { width, nodes, degree, edges: out, rings };
}

// ---- Walk planning ---------------------------------------------------------

type Visit = { edge: number; reversed: boolean; flipBefore: boolean };

/** Cheapest walk covering every stroke, tracking which side of the paper is in front. */
function planWalk(s: Strokes): Visit[] | null {
  const E = s.edges.length;
  if (E > 12) return null;
  const arcs = s.edges.flatMap((e, i) =>
    [false, true].map((reversed) => {
      const line = reversed ? [...e.line].reverse() : e.line;
      return {
        edge: i,
        reversed,
        from: reversed ? e.b : e.a,
        to: reversed ? e.a : e.b,
        out: endTangent(line, false, s.width * 0.6),
        in: endTangent(line, true, s.width * 0.6),
      };
    }),
  );
  type State = { cost: number; arc: number; back: boolean; counts: number; prev: State | null; flip: boolean };
  const pow = arcs.map((a) => 3 ** a.edge);
  const count = (c: number, e: number) => Math.floor(c / 3 ** e) % 3;
  const covered = (c: number) => {
    for (let e = 0; e < E; e++) if (!count(c, e)) return false;
    return true;
  };
  // Binary heap on cost.
  const heap: State[] = [];
  const push = (x: State) => {
    heap.push(x);
    for (let i = heap.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (heap[p].cost <= heap[i].cost) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c].cost < heap[m].cost) m = c;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const enter = (prev: State | null, k: number, back: boolean, flip: boolean, extra: number) => {
    const a = arcs[k];
    const counts = prev?.counts ?? 0;
    const seen = count(counts, a.edge);
    if (seen >= 2) return;
    // The first pass over a stroke is the one you see: strongly prefer the front of the paper.
    const cost =
      (prev?.cost ?? 0) + extra + s.edges[a.edge].length / s.width + (!seen && back ? 40 : 0);
    push({ cost, arc: k, back, counts: counts + pow[k], prev, flip });
  };
  arcs.forEach((_, k) => enter(null, k, false, false, 0));
  const best = new Set<string>();
  for (let guard = 0; heap.length && guard < 300000; guard++) {
    const st = pop();
    const key = `${st.arc}|${st.back ? 1 : 0}|${st.counts}`;
    if (best.has(key)) continue;
    best.add(key);
    if (covered(st.counts)) {
      const out: Visit[] = [];
      for (let x: State | null = st; x; x = x.prev)
        out.push({ edge: arcs[x.arc].edge, reversed: arcs[x.arc].reversed, flipBefore: x.flip });
      return out.reverse();
    }
    const at = arcs[st.arc];
    arcs.forEach((a, k) => {
      if (a.from !== at.to) return;
      const turn = Math.abs(turnOf(at.in, a.out));
      const uturn = a.edge === at.edge && a.reversed !== at.reversed;
      if (!uturn && turn <= MAX_TURN) enter(st, k, st.back, false, turn > 0.35 ? 0.3 + turn : 0);
      if (uturn || turn >= MIN_FLIP) enter(st, k, !st.back, true, 0.8);
    });
  }
  return null;
}

// ---- Route -----------------------------------------------------------------

export type BandRoute = { points: Point[]; flips: boolean[]; width: number; closed: boolean };

function routeOf(s: Strokes, walk: Visit[]): BandRoute {
  const { width } = s;
  const lineOf = (v: Visit) =>
    v.reversed ? [...s.edges[v.edge].line].reverse() : [...s.edges[v.edge].line];
  // Legs between flips; a flip point ends one leg and starts the next.
  const legs: Point[][] = [];
  let leg = lineOf(walk[0]);
  const reachNode = (line: Point[], node: number, atEnd: boolean) => {
    if (s.degree[node] === 1) return;
    const tip = atEnd ? line[line.length - 1] : line[0];
    const t = endTangent(line, atEnd, width * 0.5);
    const d: Point = atEnd ? t : [-t[0], -t[1]];
    const far = dot(sub(s.nodes[node], tip), d);
    if (far > 1e-3) {
      if (atEnd) line.push(along(tip, d, far));
      else line.unshift(along(tip, d, far));
    }
  };
  const nodeAt = (v: Visit, end: boolean) =>
    v.reversed !== end ? s.edges[v.edge].b : s.edges[v.edge].a;
  const single = s.edges.length === 1 && s.edges[0].a === s.edges[0].b && walk.length === 1;
  if (!single) reachNode(leg, nodeAt(walk[0], false), false);
  for (let k = 1; k < walk.length; k++) {
    const next = lineOf(walk[k]);
    if (!walk[k].flipBefore) {
      leg = join(leg, next, width);
      continue;
    }
    if (walk[k].edge === walk[k - 1].edge) {
      reachNode(leg, nodeAt(walk[k - 1], true), true);
      legs.push(leg);
      leg = [leg[leg.length - 1], ...next.slice(1)];
    } else {
      const m =
        meet(
          leg[leg.length - 1],
          endTangent(leg, true, width * 0.5),
          next[0],
          endTangent(next, false, width * 0.5),
        ) ?? s.nodes[nodeAt(walk[k], false)];
      legs.push([...leg, m]);
      leg = [m, ...next];
    }
  }
  if (!single) reachNode(leg, nodeAt(walk[walk.length - 1], true), true);
  legs.push(leg);

  let closed = false;
  const eps = width * 0.045;
  const points: Point[] = [];
  const flips: boolean[] = [];
  legs.forEach((raw, li) => {
    let line = raw;
    if (single) {
      closed = true;
      line = closeLoop(raw, width, eps);
    } else line = fitPolyline(raw, eps);
    if (li) {
      flips[flips.length - 1] = true;
      line = line.slice(1);
    }
    for (const p of line) {
      points.push(p);
      flips.push(false);
    }
  });
  return { points, flips, width, closed };
}

/** Simplify, then push curve vertices out by half the sagitta so the error is shared by both sides. */
function fitPolyline(raw: Point[], eps: number): Point[] {
  const keep = simplify(raw, eps);
  let from = 0;
  const bulge: number[] = [0];
  for (let i = 1; i < keep.length; i++) {
    const to = raw.indexOf(keep[i], from + 1);
    const [a, b] = [keep[i - 1], keep[i]];
    const d = unit(sub(b, a));
    let worst = 0;
    for (let k = from + 1; k < to; k++) {
      const h = cross(d, sub(raw[k], a));
      if (Math.abs(h) > Math.abs(worst)) worst = h;
    }
    bulge.push(worst);
    from = to;
  }
  return keep.map((p, i) => {
    if (i === 0 || i === keep.length - 1) return p;
    const a = unit(sub(p, keep[i - 1]));
    const b = unit(sub(keep[i + 1], p));
    const n = unit([-a[1] - b[1], a[0] + b[0]]);
    return along(p, n, (bulge[i] + bulge[i + 1]) / 4);
  });
}

/** A lone loop starts and ends in the middle of its longest side, where the butt joint is straight. */
function closeLoop(raw: Point[], width: number, eps: number): Point[] {
  const ring = join(raw, raw.slice(0, 1), width);
  // Close through the seam with the same mitre rule used at any corner.
  const seam = join(raw, raw, width).slice(raw.length, -raw.length);
  const loop = seam.length ? [...raw, ...seam] : ring.slice(0, -1);
  const n = loop.length;
  // Split at the point farthest from the centroid so the simplifier has two honest anchors.
  const c: Point = [loop.reduce((s, p) => s + p[0], 0) / n, loop.reduce((s, p) => s + p[1], 0) / n];
  let far = 0;
  loop.forEach((p, i) => {
    if (dist(p, c) > dist(loop[far], c)) far = i;
  });
  const turned: Point[] = [...loop.slice(far), ...loop.slice(0, far)].map((p) => [p[0], p[1]]);
  turned.push([turned[0][0], turned[0][1]]);
  const keep = fitPolyline(turned, eps).slice(0, -1);
  let best = 0;
  for (let i = 0; i < keep.length; i++)
    if (dist(keep[i], keep[(i + 1) % keep.length]) > dist(keep[best], keep[(best + 1) % keep.length]))
      best = i;
  const a = keep[best];
  const b = keep[(best + 1) % keep.length];
  const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return [mid, ...keep.slice(best + 1), ...keep.slice(0, best + 1), [mid[0], mid[1]]];
}

// ---- Creases ---------------------------------------------------------------

/** Flat crease across the strip: x on the y = 0 side and on the y = width side. */
type Crease = { x0: number; x1: number };
export type BandPlan = {
  width: number;
  length: number;
  creases: Crease[];
  /** Flat strip -> folded plane for every piece (creases.length + 1). */
  isos: Iso2[];
};

const invert = ([a, b, c, d, e, f]: Iso2): Iso2 => {
  // Orthogonal part: the inverse is the transpose.
  return [a, c, b, d, -(a * e + b * f), -(c * e + d * f)];
};

/** `fault.at` reports the route corner whose creases do not fit. */
export function planCreases(route: BandRoute, fault?: { at: number }): BandPlan | null {
  const { points: V, flips, width: W } = route;
  if (V.length < 2) return null;
  const d0 = unit(sub(V[1], V[0]));
  let T: Iso2 = [d0[0], d0[1], -d0[1], d0[0], V[0][0] + (d0[1] * W) / 2, V[0][1] - (d0[0] * W) / 2];
  const isos: Iso2[] = [T];
  const creases: Crease[] = [];
  const gap = 1e-3 * W;
  const add = (p: Point, dir: Point, pivot?: { side: 0 | 1; x: number }): boolean => {
    const inv = invert(T);
    const q = applyIso(inv, p);
    const r = applyIso(inv, along(p, dir, W));
    const dy = r[1] - q[1];
    if (Math.abs(dy) < 1e-6 * W) return false;
    const at = (y: number) => q[0] + ((y - q[1]) / dy) * (r[0] - q[0]);
    const c = { x0: at(0), x1: at(W) };
    if (pivot) c[pivot.side ? "x1" : "x0"] = pivot.x;
    const last = creases[creases.length - 1];
    if (last) {
      if (c.x0 < last.x0 + (pivot?.side === 0 ? 0 : gap)) return false;
      if (c.x1 < last.x1 + (pivot?.side === 1 ? 0 : gap)) return false;
    } else if (c.x0 < gap || c.x1 < gap) return false;
    creases.push(c);
    T = composeIso(reflectIso([p, along(p, dir, W)]), T);
    isos.push(T);
    return true;
  };
  for (let i = 1; i < V.length - 1; i++) {
    if (fault) fault.at = i;
    const a = unit(sub(V[i], V[i - 1]));
    const b = unit(sub(V[i + 1], V[i]));
    const turn = turnOf(a, b);
    if (flips[i]) {
      const u = Math.abs(turn) > Math.PI - 1e-3 ? ([-a[1], a[0]] as Point) : unit([a[0] + b[0], a[1] + b[1]]);
      if (!add(V[i], u)) return null;
      continue;
    }
    if (Math.abs(turn) < 1e-7) continue;
    if (Math.abs(turn) > MAX_TURN + 0.05) return null;
    const s = Math.sign(turn);
    const n: Point = [-a[1] * s, a[0] * s];
    const mitre = spin(n, turn / 2);
    const P = along(V[i], mitre, -W / 2 / Math.cos(turn / 2));
    if (!add(P, spin(n, turn / 4))) return null;
    const last = creases[creases.length - 1];
    const onZero = applyIso(invert(T), P)[1] < W / 2;
    if (!add(P, spin(n, (3 * turn) / 4), { side: onZero ? 0 : 1, x: onZero ? last.x0 : last.x1 }))
      return null;
  }
  const end = applyIso(invert(T), V[V.length - 1])[0];
  const last = creases[creases.length - 1];
  if (last && (end < last.x0 + gap || end < last.x1 + gap)) return null;
  return { width: W, length: end, creases, isos };
}

/** Folded outline of every piece in target units. */
export function bandPieces(plan: BandPlan): Point[][] {
  const cuts = [{ x0: 0, x1: 0 }, ...plan.creases, { x0: plan.length, x1: plan.length }];
  return plan.isos.map((T, k) =>
    (
      [
        [cuts[k].x0, 0],
        [cuts[k + 1].x0, 0],
        [cuts[k + 1].x1, plan.width],
        [cuts[k].x1, plan.width],
      ] as Point[]
    ).map((p) => applyIso(T, p)),
  );
}

// ---- Sheet -----------------------------------------------------------------

const mulPose = (a: Pose, b: Pose): Pose => {
  const v = (p: Pose[0]): Pose[0] => [
    a[0][0] * p[0] + a[1][0] * p[1] + a[2][0] * p[2],
    a[0][1] * p[0] + a[1][1] * p[1] + a[2][1] * p[2],
    a[0][2] * p[0] + a[1][2] * p[1] + a[2][2] * p[2],
  ];
  const o = v(b[3]);
  return [v(b[0]), v(b[1]), v(b[2]), [o[0] + a[3][0], o[1] + a[3][1], o[2] + a[3][2]]];
};
/** Share of the timeline spent pleating the square into the band. */
const PLEAT_SHARE = 0.4;

/** One uncut square pleated into a band, then folded along a route. */
export class BandSheet extends FoldableSheet {
  private readonly at: { ply: number; piece: number }[] = [];
  private readonly corner: Point;
  private readonly plies: number;
  private readonly band: number;
  private readonly flatCreases: Joint[];
  private readonly finals: Iso2[];
  private readonly root: number;
  private readonly heading: number;
  private readonly start: Point;
  private readonly finish: Point;

  constructor(sheetPoly: Point[], plan: BandPlan, centre: Point) {
    super(sheetPoly);
    const xs = this.sheetPoly.map((p) => p[0]);
    const ys = this.sheetPoly.map((p) => p[1]);
    const side = Math.max(...xs) - Math.min(...xs);
    this.corner = [Math.min(...xs), Math.min(...ys)];
    this.start = [this.corner[0] + side / 2, this.corner[1] + side / 2];
    this.finish = centre;
    const scale = side / plan.length;
    const w = plan.width * scale;
    this.band = w;
    this.plies = Math.ceil(side / w - 1e-6);

    // Similarity from route units to the final position on the table.
    const all = bandPieces(plan).flat();
    const mid = (k: 0 | 1) =>
      (Math.min(...all.map((p) => p[k])) + Math.max(...all.map((p) => p[k]))) / 2;
    const [tx, ty] = [centre[0] - mid(0) * scale, centre[1] - mid(1) * scale];
    this.root = 2 * Math.round((plan.isos.length - 1) / 4);
    const [a, b, c, d, e, f] = plan.isos[this.root];
    this.heading = Math.atan2(b, a);

    const cuts = [
      { x0: 0, x1: 0 },
      ...plan.creases.map((c) => ({ x0: c.x0 * scale, x1: c.x1 * scale })),
      { x0: side, x1: side },
    ];
    this.flatCreases = cuts.slice(1, -1).map((c) => [
      [c.x0, 0],
      [c.x1, w],
    ]);
    // Chained from the flat creases themselves, so neighbours agree along each crease to rounding.
    this.finals = [];
    this.finals[this.root] = [a, b, c, d, e * scale + tx, f * scale + ty];
    for (let k = this.root; k < this.flatCreases.length; k++)
      this.finals[k + 1] = composeIso(this.finals[k], reflectIso(this.flatCreases[k]));
    for (let k = this.root - 1; k >= 0; k--)
      this.finals[k] = composeIso(this.finals[k + 1], reflectIso(this.flatCreases[k]));
    this.steps = [0, 1].map((k) => ({
      line: k ? this.flatCreases[0] ?? [[0, 0], [0, w]] : [[0, w], [side, w]],
      angle: Math.PI,
      foldBehind: true,
      weight: 1,
      window: k ? [PLEAT_SHARE, 1] : [0, PLEAT_SHARE],
      wave: k,
    }));

    const [ox, oy] = this.corner;
    const faces: SheetFace[] = [];
    for (let k = 0; k < this.finals.length; k++) {
      for (let j = 0; j < this.plies; j++) {
        const odd = j % 2 === 1;
        // Sheet rows, shared exactly with the plies above and below.
        const lo = j * w;
        const hi = j === this.plies - 1 ? side : (j + 1) * w;
        const x = (c: { x0: number; x1: number }, row: number) => {
          const y = odd ? (j + 1) * w - row : row - j * w;
          if (y <= 1e-12 * w) return c.x0;
          if (y >= w * (1 - 1e-12)) return c.x1;
          return c.x0 + ((c.x1 - c.x0) * y) / w;
        };
        const quad: Point[] = [
          [ox + x(cuts[k], lo), oy + lo],
          [ox + x(cuts[k + 1], lo), oy + lo],
          [ox + x(cuts[k + 1], hi), oy + hi],
          [ox + x(cuts[k], hi), oy + hi],
        ];
        const poly = quad.filter((p, i) => dist(p, quad[(i + 3) % 4]) > 1e-9);
        if (poly.length < 3) continue;
        const iso = composeIso(this.finals[k], this.plyIso(j));
        faces.push({
          id: faces.length,
          sheetPoly: poly,
          curPoly: poly.map((p) => applyIso(iso, p)),
          iso,
          pose: isoToFlatPose(iso),
          layer: -(k * this.plies + (k % 2 ? this.plies - 1 - j : j)),
          flipped: (j + k) % 2 === 1,
          history: [...(j ? [0] : []), ...(k ? [1] : [])],
        });
        this.at.push({ ply: j, piece: k });
      }
    }
    this.faces = faces;
  }

  /** Sheet -> pleated strip for ply `j`. */
  private plyIso(j: number): Iso2 {
    const [ox, oy] = this.corner;
    return j % 2
      ? [1, 0, 0, -1, -ox, oy + (j + 1) * this.band]
      : [1, 0, 0, 1, -ox, -oy - j * this.band];
  }

  override assignStepWindows(): void {
    // Timing is analytic: pleat first, then every turn together.
  }

  override evaluatePoses(t: number, angleScale = 1) {
    const u = Math.min(1, Math.max(0, t));
    const n = this.faces.length;
    if (u <= 0)
      return {
        poses: this.faces.map(() => flat),
        foldAmounts: new Array<number>(n).fill(0),
        layers: new Array<number>(n).fill(0),
      };
    const p = smoothStep(u / PLEAT_SHARE);
    const q = smoothStep((u - PLEAT_SHARE) / (1 - PLEAT_SHARE));
    const layers = this.faces.map((f, i) => (q > 0 ? f.layer : -this.at[i].ply));
    const foldAmounts = this.at.map(({ ply, piece }) =>
      Math.max(ply ? p * angleScale : 0, piece !== this.root ? q * angleScale : 0),
    );
    if (u >= 1 && Math.abs(angleScale - 1) < 1e-9)
      return { poses: this.faces.map((f) => f.pose), foldAmounts, layers };

    // Accordion: even plies stay parallel to the table, odd plies swing over.
    const w = this.band;
    const [ox, oy] = this.corner;
    const swing = Math.PI * p * angleScale;
    const plyPose: Pose[] = [];
    if (p >= 1 && Math.abs(angleScale - 1) < 1e-9) {
      for (let j = 0; j < this.plies; j++) plyPose.push(isoToFlatPose(this.plyIso(j)));
    } else {
      let pose: Pose = [flat[0], flat[1], flat[2], [-ox, -oy, 0]];
      for (let j = 0; j < this.plies; j++) {
        plyPose.push(pose);
        const y = oy + (j + 1) * w;
        pose = rotateAboutEdge(
          pose,
          [
            [0, y],
            [1, y],
          ],
          j % 2 ? swing : -swing,
        );
      }
    }

    // Turns: each piece folds down behind the one before it.
    // Chained outward from the root so rounding never builds up along the whole band.
    const bend = Math.PI * q * angleScale;
    const a = this.heading * q;
    const world: Pose[] = [];
    world[this.root] = [
      [Math.cos(a), Math.sin(a), 0],
      [-Math.sin(a), Math.cos(a), 0],
      [0, 0, 1],
      [0, 0, 0],
    ];
    for (let k = this.root; k < this.flatCreases.length; k++)
      world[k + 1] = rotateAboutEdge(world[k], this.flatCreases[k], k % 2 ? -bend : bend);
    for (let k = this.root - 1; k >= 0; k--)
      world[k] = rotateAboutEdge(world[k + 1], this.flatCreases[k], k % 2 ? bend : -bend);
    const poses = this.at.map(({ ply, piece }) => mulPose(world[piece], plyPose[ply]));

    let [x0, y0, x1, y1, top] = [Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++)
      for (const pt of this.faces[i].sheetPoly) {
        const [x, y, z] = map(poses[i], pt);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        top = Math.max(top, z);
      }
    const cx = this.start[0] + (this.finish[0] - this.start[0]) * q;
    const cy = this.start[1] + (this.finish[1] - this.start[1]) * q;
    const shift = [cx - (x0 + x1) / 2, cy - (y0 + y1) / 2, -top];
    return {
      poses: poses.map(
        ([r, s, m, o]): Pose => [r, s, m, [o[0] + shift[0], o[1] + shift[1], o[2] + shift[2]]],
      ),
      foldAmounts,
      layers,
    };
  }
}

// ---- Entry point -----------------------------------------------------------

export type BandSolution = {
  sheet: BandSheet;
  /** Intersection over union of the folded outline with the target. */
  iou: number;
  effectiveTargetRegions: PolygonRegion[];
};

/** Predicted match between folded pieces and target, on the solver's own raster. */
function predictIoU(pieces: Point[][], rings: Point[][]): number {
  const all = [...pieces.flat(), ...rings.flat()];
  const box: [number, number, number, number] = [
    Math.min(...all.map((p) => p[0])),
    Math.min(...all.map((p) => p[1])),
    Math.max(...all.map((p) => p[0])),
    Math.max(...all.map((p) => p[1])),
  ];
  const want = rasterRings(rings, box).mask;
  const got = new Uint8Array(want.length);
  for (const piece of pieces) {
    const one = rasterRings([piece], box).mask;
    for (let i = 0; i < one.length; i++) got[i] |= one[i];
  }
  let both = 0;
  let any = 0;
  for (let i = 0; i < want.length; i++) {
    both += want[i] & got[i];
    any += want[i] | got[i];
  }
  return any ? both / any : 0;
}

/** Paper this many score cells outside the outline reads as a stray corner, not as a soft edge. */
const STRAY = 3;
/** How many ordinary mismatched cells one stray cell counts for. */
const STRAY_COST = 3;

/**
 * Fast repeated scoring: the target is rasterised once, convex pieces are scan-filled into a stamp.
 * The score is IoU with stray corners counted `STRAY_COST` extra times.
 */
function scorer(rings: Point[][], width: number) {
  const N = 200;
  const xs = rings.flat().map((p) => p[0]);
  const ys = rings.flat().map((p) => p[1]);
  const x0 = Math.min(...xs) - width;
  const y0 = Math.min(...ys) - width;
  const cell = (Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) + width) / N;
  const want = new Uint8Array(N * N);
  let area = 0;
  for (let r = 0; r < N; r++) {
    const y = y0 + (r + 0.5) * cell;
    const hits: number[] = [];
    for (const ring of rings)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j];
        const [bx, by] = ring[i];
        if (ay <= y !== by <= y) hits.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    hits.sort((a, b) => a - b);
    for (let k = 0; k + 1 < hits.length; k += 2)
      for (let c = Math.max(0, Math.ceil((hits[k] - x0) / cell - 0.5)); c < N && x0 + (c + 0.5) * cell <= hits[k + 1]; c++) {
        want[r * N + c] = 1;
        area++;
      }
  }
  const near = new Uint8Array(N * N);
  for (let i = 0; i < want.length; i++) {
    if (!want[i]) continue;
    const [r, c] = [Math.floor(i / N), i % N];
    for (let y = Math.max(0, r - STRAY); y <= Math.min(N - 1, r + STRAY); y++)
      near.fill(1, y * N + Math.max(0, c - STRAY), y * N + Math.min(N - 1, c + STRAY) + 1);
  }
  const stamp = new Int32Array(N * N);
  let turn = 0;
  return (pieces: Point[][]): number => {
    turn++;
    let both = 0;
    let got = 0;
    let stray = 0;
    for (const q of pieces) {
      let [lo, hi] = [Infinity, -Infinity];
      for (const p of q) {
        lo = Math.min(lo, p[1]);
        hi = Math.max(hi, p[1]);
      }
      const from = Math.max(0, Math.ceil((lo - y0) / cell - 0.5));
      const to = Math.min(N - 1, Math.floor((hi - y0) / cell - 0.5));
      for (let r = from; r <= to; r++) {
        const y = y0 + (r + 0.5) * cell;
        let [a, b] = [Infinity, -Infinity];
        for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
          const [ax, ay] = q[j];
          const [bx, by] = q[i];
          if (ay <= y === by <= y) continue;
          const x = ax + ((y - ay) / (by - ay)) * (bx - ax);
          a = Math.min(a, x);
          b = Math.max(b, x);
        }
        const end = Math.min(N - 1, Math.floor((b - x0) / cell - 0.5));
        for (let c = Math.max(0, Math.ceil((a - x0) / cell - 0.5)); c <= end; c++) {
          const i = r * N + c;
          if (stamp[i] === turn) continue;
          stamp[i] = turn;
          got++;
          both += want[i];
          stray += 1 - near[i];
        }
      }
    }
    return both / (area + got - both + stray * STRAY_COST);
  };
}

/** Drop corners that sit too close together for their creases to fit, keeping flips where possible. */
function repairRoute(start: BandRoute): BandRoute | null {
  let route = start;
  for (let guard = start.points.length; guard > 0 && route.points.length > 2; guard--) {
    const fault = { at: 0 };
    if (planCreases(route, fault)) return route;
    let next: { route: BandRoute; reach: number } | null = null;
    for (const k of [fault.at, fault.at - 1, fault.at + 1]) {
      if (k < 1 || k >= route.points.length - 1) continue;
      const trial = {
        ...route,
        points: route.points.filter((_, i) => i !== k),
        flips: route.flips.filter((_, i) => i !== k),
      };
      const at = { at: 0 };
      const fits = planCreases(trial, at) !== null;
      const reach = (fits ? trial.points.length : at.at) - (route.flips[k] ? 1.5 : 0);
      if (!next || reach > next.reach) next = { route: trial, reach };
    }
    if (!next) return null;
    route = next.route;
  }
  return planCreases(route) ? route : null;
}

/** Good enough that nudging the route would only chase raster noise. */
const FITTED = 0.98;

/** Nudge route corners and band width while the folded outline matches the target better. */
function refineRoute(start: BandRoute, rings: Point[][]): BandPlan | null {
  const score = scorer(rings, start.width);
  const rate = (r: BandRoute) => {
    const plan = planCreases(r);
    return plan ? { plan, route: r, iou: score(bandPieces(plan)) } : null;
  };
  let best: ReturnType<typeof rate> = null;
  // Uneven strokes often fit a slimmer band better than their median width.
  for (const k of [1, 0.85, 0.7]) {
    const route = repairRoute({ ...start, width: start.width * k });
    const next = route && rate(route);
    if (next && (!best || next.iou > best.iou)) best = next;
    if (best && best.iou >= 0.9) break;
  }
  if (!best || best.iou >= FITTED) return best && best.plan;
  const attempt = (r: BandRoute) => {
    const next = rate(r);
    if (!next || next.iou <= best!.iou + 1e-5) return false;
    best = next;
    return true;
  };
  for (const step of [0.2, 0.1, 0.05, 0.025])
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const k of [1 + step / 4, 1 - step / 4])
        moved = attempt({ ...best.route, width: best.route.width * k }) || moved;
      for (let i = 0; i < best.route.points.length; i++) {
        const { points, closed, width } = best.route;
        const last = points.length - 1;
        if (closed && i === last) continue;
        const a = points[Math.max(0, i - 1)];
        const b = points[Math.min(last, i + 1)];
        const d = unit(sub(b, a));
        for (const dir of [[-d[1], d[0]], [d[1], -d[0]], d, [-d[0], -d[1]]] as Point[]) {
          const to = along(points[i], dir, step * width);
          const next = points.map((p, k) => (k === i || (closed && i === 0 && k === last) ? to : p));
          if (attempt({ ...best.route, points: next })) {
            moved = true;
            break;
          }
        }
      }
      if (!moved) break;
    }
  return best.plan;
}

/** Shorter routes than this many band widths are solid blobs, not strokes. */
const MIN_ASPECT = 4;

/** Below this match the result is called an approximation in the warnings. */
const HONEST_IOU = 0.95;

/** Fold a stroke-like shape from an axis-aligned square; null when the shape is not a band. */
export function solveBand(sheetPoly: Point[], regions: PolygonRegion[]): BandSolution | null {
  const xs = sheetPoly.map((p) => p[0]);
  const ys = sheetPoly.map((p) => p[1]);
  const side = Math.max(...xs) - Math.min(...xs);
  const square =
    sheetPoly.length === 4 &&
    Math.abs(Math.max(...ys) - Math.min(...ys) - side) < 1e-9 &&
    sheetPoly.every(
      ([x, y]) =>
        Math.min(x - Math.min(...xs), Math.max(...xs) - x) < 1e-9 &&
        Math.min(y - Math.min(...ys), Math.max(...ys) - y) < 1e-9,
    );
  if (!square) return null;
  const strokes = strokesOf(regions);
  if (!strokes) return null;
  const walk = planWalk(strokes);
  if (!walk) return null;
  const plan = refineRoute(routeOf(strokes, walk), strokes.rings);
  if (!plan || plan.length < plan.width * MIN_ASPECT) return null;
  const pieces = bandPieces(plan);
  const iou = predictIoU(pieces, strokes.rings);
  const centre: Point = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const sheet = new BandSheet(sheetPoly, plan, centre);
  const all = pieces.flat();
  const mid = (k: 0 | 1) => (Math.min(...all.map((p) => p[k])) + Math.max(...all.map((p) => p[k]))) / 2;
  const scale = side / plan.length;
  const place = (ring: Point[]): Point[] =>
    ring.map((p) => [centre[0] + (p[0] - mid(0)) * scale, centre[1] + (p[1] - mid(1)) * scale]);
  return {
    sheet,
    iou,
    effectiveTargetRegions: regions.map((r) => ({
      color: r.color,
      outer: place(r.outer),
      holes: r.holes.map(place),
    })),
  };
}

/**
 * Fold one uncut sheet into `regions`: shapes made of strokes become a pleated band,
 * everything else goes to the older solvers, whichever matches the target better.
 */
export function compileFoldTarget(
  sheetPoly: Point[],
  regions: PolygonRegion[],
  options: {
    nativeStrip?: Strip;
    preserveColors?: boolean;
    safeBox?: [number, number, number, number];
    warnings?: string[];
  } = {},
): UncutCompileResult {
  const band = regions.length && !options.nativeStrip ? solveBand(sheetPoly, regions) : null;
  const useBand = band && band.iou >= MIN_BAND_IOU ? band : null;
  const holed = regions.length === 1 && regions[0].holes.length > 0;
  if (!useBand || !holed) {
    const other = compileUncutTarget(sheetPoly, regions, options);
    if (!useBand) return other;
    const rings = other.effectiveTargetRegions.flatMap((r) => [r.outer, ...r.holes]);
    const faces = other.sheet.faces.map((f) => f.curPoly.map((p) => other.sheet.toAligned(p)));
    if (rings.length && predictIoU(faces, rings) >= useBand.iou) return other;
  }
  const warnings = [...(options.warnings ?? [])];
  if (useBand.iou < HONEST_IOU)
    warnings.push(
      `Fold mode approximates this shape with one uncut pleated band (about ${Math.round(useBand.iou * 100)}% match). Use cut mode for an exact outline`,
    );
  const preserveColors = Boolean(options.preserveColors);
  assignFaceColors(useBand.sheet, useBand.effectiveTargetRegions, preserveColors);
  return {
    sheet: useBand.sheet,
    warnings,
    preserveColors,
    effectiveTargetRegions: useBand.effectiveTargetRegions,
  };
}
