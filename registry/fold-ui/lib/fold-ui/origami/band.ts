/**
 * Uncut solver: folds ONE square into any silhouette, with holes and loose parts.
 *
 * 1. Route: plan one walk that covers the shape. Strokes are followed along their centre line;
 *    everything else is filled lap by lap (`fill.ts`). Both are tried and scored.
 * 2. Band: pleat the square into a strip as wide as the route needs and as long as one sheet side.
 * 3. Turns: a turn of angle a is two creases through the outer mitre corner, a/2 apart. Two
 *    reflections make a rotation, so the same side of the paper stays in front and the folded
 *    outline is exactly the mitred corner. Sharp turns fan out over more creases.
 * 4. Hops: between parts that do not touch, the strip crosses edge-on as a wall, which has no
 *    width when seen from the front.
 * 5. Pressing: once every part lies in its place, the walls are pleated down to slivers, so the
 *    parts end up almost on one level. Any earlier, parts still turning would have no room.
 *
 * Every piece folds below the one before it, so the final state is a valid layer order by
 * construction. Holes are the ground the band walks around: nothing is ever cut.
 */
import { answer } from "./answers";
import { flat, map, rotateAboutEdge, type Joint, type Point, type Pose } from "./geometry";
import { SPECK, pierces, sheetOf } from "./fold-order";
import type { PaperTime, SheetFold } from "./fold-timing";
import type { PolygonRegion } from "./mesh";
import { signedArea } from "./paint-order";
import { fanPairs, fanSectors, fillWalk, silhouette } from "./fill";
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
  type ShownFace,
  type UncutCompileResult,
} from "./uncut";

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

export type BandRoute = {
  points: Point[];
  flips: boolean[];
  /** `hops[i]`: the band goes from point i to i + 1 as a vertical wall, seen edge-on. */
  hops?: boolean[];
  width: number;
  closed: boolean;
};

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
type Crease = { x0: number; x1: number; /** Quarter fold: into a wall (down) or out of it. */ wall?: 1 | -1 };
export type BandPlan = {
  width: number;
  length: number;
  creases: Crease[];
  /** Flat strip -> folded plane for every piece (creases.length + 1). */
  isos: Iso2[];
  /** How far each piece lies below the first one; walls hold the height they start at. */
  drop: number[];
  wall: boolean[];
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
  const hopped: { piece: number; drop: number }[] = [];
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
    if (route.hops?.[i - 1]) continue;
    if (route.hops?.[i]) {
      const inv = invert(T);
      const to = sub(V[i + 1], V[i]);
      const q = applyIso(inv, V[i]);
      const r = applyIso(inv, V[i + 1]);
      const [dx, dy] = [r[0] - q[0], r[1] - q[1]];
      if (dx <= 0 || Math.abs(dy) < 0.1 * dx) return null;
      const at = (y: number) => q[0] + ((y - q[1]) / dy) * dx;
      const span = (dx * dx + dy * dy) / dx;
      const c: Crease = { x0: at(0), x1: at(W), wall: 1 };
      const last = creases[creases.length - 1];
      if (last ? c.x0 < last.x0 + gap || c.x1 < last.x1 + gap : c.x0 < gap || c.x1 < gap) return null;
      const d = unit([T[0], T[1]]);
      creases.push(c, { x0: c.x0 + span, x1: c.x1 + span, wall: -1 });
      hopped.push({ piece: isos.length, drop: (Math.hypot(dx, dy) * Math.abs(dy)) / dx });
      const next: Iso2 = [T[0], T[1], T[2], T[3], T[4] + to[0] - d[0] * span, T[5] + to[1] - d[1] * span];
      isos.push(T, next);
      T = next;
      continue;
    }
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
    // All creases of a turn fan out from its outer corner P. The paper around P (a half turn) is split
    // into 2q + 1 sectors that zigzag between the two outline edges. With enough sectors none is
    // wider than the tip itself, so a sharp tip comes out exact instead of spilling sideways.
    // The first and last sector are as wide as the tip where they can be: then the fan ends short of
    // its own corner on the inner edge, and the fans of two turns never cross however close they are.
    const s = Math.sign(turn);
    const tip = Math.PI - Math.abs(turn);
    const exact = fanPairs(tip);
    const n: Point = [-a[1] * s, a[0] * s];
    const P = along(V[i], spin(n, turn / 2), -W / 2 / Math.cos(turn / 2));
    const onZero = applyIso(invert(T), P)[1] < W / 2;
    // Short legs may not have room for the full fan; fewer sectors always need less.
    const before = T;
    const count = creases.length;
    const fan = (pairs: number): boolean => {
      const { rim, toward } = fanSectors(tip, pairs);
      const backward = (Math.PI - tip) / 2 / pairs;
      let angle = 0;
      let pivot: { side: 0 | 1; x: number } | undefined;
      for (let k = 0; k < 2 * pairs; k++) {
        angle += k % 2 ? -backward : k ? toward : rim;
        if (!add(P, spin([-a[0], -a[1]], -s * angle), pivot)) return false;
        const last = creases[creases.length - 1];
        pivot = { side: onZero ? 0 : 1, x: onZero ? last.x0 : last.x1 };
      }
      return true;
    };
    let fits = false;
    for (let pairs = exact; pairs > 0 && !(fits = fan(pairs)); pairs--) {
      creases.length = count;
      isos.length = count + 1;
      T = before;
    }
    if (!fits) return null;
  }
  const end = applyIso(invert(T), V[V.length - 1])[0];
  const last = creases[creases.length - 1];
  if (last && (end < last.x0 + gap || end < last.x1 + gap)) return null;
  const wall = isos.map((_, k) => hopped.some((h) => h.piece === k));
  const drop = isos.map((_, k) => hopped.reduce((s, h) => s + (h.piece < k ? h.drop : 0), 0));
  return { width: W, length: end, creases, isos, drop, wall };
}

/** The height of all walls together once they are pressed, as a share of the figure's longer side. */
const PRESSED_HEIGHT = 0.1;
/** The most folds spent on pressing walls. */
const MOST_LEGS = 1600;

/**
 * Pleats every wall down to a sliver, so the parts it joins end up almost on one level. The new
 * creases run along the wall, which leaves the figure as it was from above. A wall gets an odd number
 * of legs: down, up and down again, so the paper reaches the far part the same way up.
 */
function pressWalls(plan: BandPlan): BandPlan {
  const falls = plan.wall.map((wall, k) => (wall ? plan.drop[k + 1] - plan.drop[k] : 0));
  const roots = falls.reduce((sum, fall) => sum + Math.sqrt(fall), 0);
  if (!roots) return plan;
  const points = bandPieces(plan).flat();
  const size = Math.max(...([0, 1] as const).map((k) => {
    const along = points.map((p) => p[k]);
    return along.reduce((a, b) => Math.max(a, b)) - along.reduce((a, b) => Math.min(a, b));
  }));
  // Sharing the legs out by the root of the fall gives the least height for their number.
  const each = Math.min(roots / (PRESSED_HEIGHT * size), MOST_LEGS / roots);
  const pressed: BandPlan = { ...plan, creases: [], isos: [], drop: [], wall: [] };
  let level = 0;
  plan.isos.forEach((iso, k) => {
    const legs = plan.wall[k] ? 2 * Math.ceil((Math.sqrt(falls[k]) * each - 1) / 2) + 1 : 1;
    for (let leg = 0; leg < legs; leg++) {
      pressed.isos.push(iso);
      pressed.wall.push(plan.wall[k]);
      pressed.drop.push(level);
      if (leg === legs - 1) continue;
      const [from, to] = [plan.creases[k - 1], plan.creases[k]];
      const share = (leg + 1) / legs;
      pressed.creases.push({ x0: from.x0 + (to.x0 - from.x0) * share, x1: from.x1 + (to.x1 - from.x1) * share });
    }
    level += falls[k] / legs;
    if (k < plan.creases.length) pressed.creases.push(plan.creases[k]);
  });
  return pressed;
}

/** Folded outline of every piece in target units. Walls are seen edge-on and have none. */
export function bandPieces(plan: BandPlan): Point[][] {
  const cuts = [{ x0: 0, x1: 0 }, ...plan.creases, { x0: plan.length, x1: plan.length }];
  return plan.isos.flatMap((T, k) =>
    plan.wall[k] ? [] : [(
      [
        [cuts[k].x0, 0],
        [cuts[k + 1].x0, 0],
        [cuts[k + 1].x1, plan.width],
        [cuts[k].x1, plan.width],
      ] as Point[]
    ).map((p) => applyIso(T, p))],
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
export const PLEAT_SHARE = 0.4;

/** Share of the timeline spent pressing the walls flat, once every part lies in its place. */
const PRESS_SHARE = 0.06;

type BandFace = SheetFace & { ply: number; piece: number };

/**
 * Rows of an accordion that turns a sheet of this height into a band of width `w`.
 * The count is odd, so the band has the paper's face on top and its back underneath.
 * Both outer pleats reach from edge to edge; the ones in between are a little narrower.
 * `rises[j]` is where pleat `j` starts across the band. Neither list is a running sum: over
 * hundreds of pleats the rounding would add up and open the creases by a hair.
 */
function pleatRows(height: number, w: number): { rows: number[]; rises: number[] } {
  const n = height / w;
  if (n <= 1 + 1e-6) return { rows: [0, height], rises: [0] };
  if (n <= 2) return { rows: [0, w, height], rises: [0, w] };
  if (n < 3 - 1e-6) return { rows: [0, w, 2 * w, height], rises: [0, w, 0] };
  const count = 2 * Math.ceil((n - 1) / 2 - 1e-6) + 1;
  const down = (height - w) / (count - 1);
  const up = count > 3 ? (height - 3 * w) / (count - 3) : 0;
  const rows = [0];
  const rises = [0];
  for (let j = 1; j < count; j++) {
    const pairs = Math.floor((j - 1) / 2);
    const odd = j % 2;
    rows.push(w + pairs * (down + up) + (odd ? 0 : down));
    rises.push(w - pairs * (down - up) - (odd ? 0 : down));
  }
  return { rows: [...rows, height], rises };
}

/** One uncut square pleated into a band, then folded along a route. */
export class BandSheet extends FoldableSheet {
  /** The two outer plies of every piece: all the paper that shows once the band is pressed flat. */
  private readonly shell: BandFace[];
  /** The outer plies shown before walls are pressed (one tall panel per wall) and after (every leg). */
  private readonly unpressed: { face: number; poly: Point[]; crease?: Joint }[];
  private readonly pressed: { face: number; poly: Point[] }[];
  /** Every face, inner plies included. Built on first use: a slim band has tens of thousands. */
  private made: BandFace[] | null = null;
  private readonly cuts: { x0: number; x1: number }[];
  private readonly settled: Pose[];
  private readonly turned: number[];
  private readonly plan: BandPlan;
  /** Every wall as its first leg and how many legs it has. */
  private readonly standing: { piece: number; legs: number }[] = [];
  /** When the last turn is done. Only the pressing of the walls comes after it. */
  readonly turnsEnd: number;
  /** Length of the sheet along the band, and its height across the pleats. */
  private readonly side: number;
  private readonly height: number;
  /** Sheet standing square on its first corner -> sheet as given, and back. */
  private readonly frame: Iso2;
  private readonly unframe: Iso2;
  private readonly plies: number;
  private readonly band: number;
  /** Where every pleat starts on the sheet, measured across the pleats, and the far edge last. */
  private readonly rows: number[];
  /** Where every pleat starts across the band. */
  private readonly rises: number[];
  private readonly flatCreases: Joint[];
  private readonly finals: Iso2[];
  /** Signed angle of every crease between piece k and k + 1: half turns, or quarter turns at walls. */
  private readonly bends: number[] = [];
  private readonly root: number;
  /** Direction of the pleated strip on the table, and how far the root piece turns from it. */
  private readonly tilt: number;
  private readonly heading: number;
  /** True when parts of the figure are joined by vertical walls. */
  readonly walls: boolean;
  /** Which of `folds()` turns each crease between pieces. */
  readonly turnOf: number[];
  /** The turns on each side of the piece that stays put, from there outwards. */
  readonly arms: number[][];
  private readonly start: Point;
  private readonly finish: Point;

  constructor(sheetPoly: Point[], rect: Rect, route: BandPlan) {
    super(sheetPoly);
    const plan = pressWalls(route);
    const { side, height, centre, frame } = rect;
    const [ca, sa, , , ox, oy] = frame;
    this.side = side;
    this.height = height;
    this.frame = frame;
    this.unframe = [ca, -sa, sa, ca, -(ca * ox + sa * oy), sa * ox - ca * oy];
    this.plan = plan;
    this.start = centre;
    this.finish = centre;
    const scale = side / plan.length;
    const w = plan.width * scale;
    this.band = w;
    const { rows, rises } = pleatRows(height, w);
    this.plies = rows.length - 1;
    this.rows = rows;
    this.rises = rises;

    // Similarity from route units to the final position on the table.
    const all = bandPieces(plan).flat();
    const mid = (k: 0 | 1) =>
      (Math.min(...all.map((p) => p[k])) + Math.max(...all.map((p) => p[k]))) / 2;
    const [tx, ty] = [centre[0] - mid(0) * scale, centre[1] - mid(1) * scale];
    // Pieces after an odd number of turns show their other side. Walls keep the side they came with.
    const turned = [0];
    plan.creases.forEach((c, k) => {
      const down = turned[k] ? -1 : 1;
      this.bends.push(c.wall ? (down * c.wall * Math.PI) / 2 : down * Math.PI);
      turned.push(c.wall ? turned[k] : 1 - turned[k]);
    });
    plan.wall.forEach((wall, k) => {
      if (wall && plan.wall[k - 1]) this.standing[this.standing.length - 1].legs++;
      else if (wall) this.standing.push({ piece: k, legs: 1 });
    });
    this.turnsEnd = this.standing.some(({ legs }) => legs > 1) ? 1 - PRESS_SHARE : 1;
    // The middle of the route, whatever the number of legs its walls have.
    let place = -1;
    const places = plan.wall.map((wall, k) => (wall && plan.wall[k - 1] ? place : ++place));
    this.root = turned.reduce(
      (r, t, k) => (!t && !plan.wall[k] && Math.abs(places[k] - place / 2) < Math.abs(places[r] - place / 2) ? k : r),
      0,
    );
    const [a, b, c, d, e, f] = plan.isos[this.root];
    // The strip lies along the sheet's own edge at first and turns the short way round.
    this.tilt = Math.atan2(sa, ca);
    const turn = Math.atan2(b, a) - this.tilt;
    this.heading = turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI));

    const cuts = [
      { x0: 0, x1: 0 },
      ...plan.creases.map((c) => ({ x0: c.x0 * scale, x1: c.x1 * scale })),
      { x0: side, x1: side },
    ];
    this.cuts = cuts;
    this.turned = turned;
    this.flatCreases = cuts.slice(1, -1).map((c) => [
      [c.x0, 0],
      [c.x1, w],
    ]);
    // Chained from the flat creases themselves, so neighbours agree along each crease to rounding.
    this.finals = [];
    this.finals[this.root] = [a, b, c, d, e * scale + tx, f * scale + ty];
    // A wall takes up paper between its two parallel creases, so what follows it slides back.
    const across = (k: number, sign: 1 | -1): Iso2 => {
      const n = unit([w, cuts[k + 1].x0 - cuts[k + 1].x1]);
      const depth = (cuts[k + 1].x0 - cuts[k].x0) * n[0] * sign;
      return [1, 0, 0, 1, n[0] * depth, n[1] * depth];
    };
    const same: Iso2 = [1, 0, 0, 1, 0, 0];
    for (let k = this.root; k < this.flatCreases.length; k++)
      this.finals[k + 1] = composeIso(
        this.finals[k],
        plan.wall[k] ? across(k, -1) : plan.wall[k + 1] ? same : reflectIso(this.flatCreases[k]),
      );
    for (let k = this.root - 1; k >= 0; k--)
      this.finals[k] = composeIso(
        this.finals[k + 1],
        plan.wall[k + 1] ? across(k + 1, 1) : plan.wall[k] ? same : reflectIso(this.flatCreases[k]),
      );
    const lower = (pose: Pose, z: number): Pose => [pose[0], pose[1], pose[2], [pose[3][0], pose[3][1], pose[3][2] - z]];
    const settled = this.finals.map((iso, k) => lower(isoToFlatPose(iso), plan.drop[k] * scale));
    plan.wall.forEach((wall, k) => {
      if (wall) settled[k] = rotateAboutEdge(settled[k - 1], this.flatCreases[k - 1], this.bends[k - 1]);
    });
    this.settled = settled;
    this.walls = plan.wall.some(Boolean);
    // A wall is folded up and back down in one go, unless it is the piece everything hangs from.
    let fold = this.plies > 1 ? 0 : -1;
    this.turnOf = this.flatCreases.map((_, k) => (k && plan.wall[k] && k !== this.root ? fold : ++fold));
    this.arms = [this.turnOf.slice(this.root), this.turnOf.slice(0, this.root).reverse()].map((arm) => [...new Set(arm)]);
    this.steps = [0, 1].map((k) => ({
      line: k ? this.flatCreases[0] ?? [[0, 0], [0, w]] : [[0, w], [side, w]],
      angle: Math.PI,
      foldBehind: true,
      weight: 1,
      window: k ? [PLEAT_SHARE, 1] : [0, PLEAT_SHARE],
      wave: k,
    }));

    this.shell = this.finals.flatMap((_, k) =>
      [...new Set([0, this.plies - 1])].flatMap((j) => this.faceAt(k, j) ?? []),
    );
    const legs = new Map(this.standing.map((s) => [s.piece, s.legs]));
    this.pressed = this.shell.map(({ sheetPoly }, face) => ({ face, poly: sheetPoly }));
    this.unpressed = this.shell.flatMap(({ ply, piece, sheetPoly }, face) => {
      if (!plan.wall[piece]) return { face, poly: sheetPoly };
      const count = legs.get(piece);
      if (!count) return [];
      return {
        face,
        poly: this.panel(piece, piece + count, ply),
        crease: piece < this.root && count > 1 ? this.rail(piece + count, ply) : undefined,
      };
    });
  }

  /** Eased progress of the pleats, of the turns and of pressing the walls. */
  private progress(u: number): [number, number, number] {
    const share = (from: number, to: number) => smoothStep(Math.min(1, Math.max(0, (u - from) / (to - from))));
    return [share(0, PLEAT_SHARE), share(PLEAT_SHARE, this.turnsEnd), this.turnsEnd < 1 ? share(this.turnsEnd, 1) : 0];
  }

  /**
   * The outside of the strip. A wall is a single panel until it is pressed. After that every leg
   * shows, as each one carries the paper a little further towards the next part.
   */
  private outer(press: number): { face: number; poly: Point[]; crease?: Joint }[] {
    return press > 0 ? this.pressed : this.unpressed;
  }

  /** Whether the paper reaches across the whole band. A short, wide route asks for more than a slim strip has. */
  get full(): boolean {
    return this.height >= this.band * (1 - 1e-6);
  }

  private onSheet(p: Point): Point {
    return applyIso(this.frame, p);
  }

  /** Where cut `c` crosses ply `j`, shared exactly with the plies above and below. */
  private rail(c: number, j: number): Joint {
    const w = this.band;
    const { x0, x1 } = this.cuts[c];
    const [lo, hi] = [this.rows[j], this.rows[j + 1]];
    const x = (row: number) => {
      const y = this.rises[j] + (j % 2 ? lo - row : row - lo);
      if (y <= 1e-12 * w) return x0;
      if (y >= w * (1 - 1e-12)) return x1;
      return x0 + ((x1 - x0) * y) / w;
    };
    return [
      this.onSheet([x(lo), lo]),
      this.onSheet([x(hi), hi]),
    ];
  }

  /** The paper of ply `j` between two cuts. */
  private panel(first: number, last: number, j: number): Point[] {
    const [from, to] = [this.rail(first, j), this.rail(last, j)];
    const quad = [from[0], to[0], to[1], from[1]];
    return quad.filter((p, i) => dist(p, quad[(i + 3) % 4]) > 1e-9);
  }

  /** The paper of ply `j` in piece `k`; null when the last, partial ply misses the piece. */
  private faceAt(k: number, j: number): BandFace | null {
    const { plies, turned, plan } = this;
    const poly = this.panel(k, k + 1, j);
    if (poly.length < 3) return null;
    const pose = mulPose(this.settled[k], isoToFlatPose(this.plyIso(j)));
    return {
      id: k * plies + j,
      ply: j,
      piece: k,
      sheetPoly: poly,
      curPoly: poly.map((p) => {
        const [x, y] = map(pose, p);
        return [x, y];
      }),
      iso: composeIso(this.finals[k], this.plyIso(j)),
      pose,
      edgeOn: plan.wall[k],
      covered: j > 0 && j < plies - 1,
      layer: -(k * plies + (turned[k] ? plies - 1 - j : j)),
      flipped: (j + turned[k]) % 2 === 1,
      history: [...(j ? [0] : []), ...(k ? [1] : [])],
    };
  }

  override get faces(): SheetFace[] {
    return this.all();
  }
  /** The band builds its own faces; the single face of the plain sheet is not kept. */
  override set faces(_: SheetFace[]) {}

  private all(): BandFace[] {
    if (!this.made) {
      const color = new Map(this.shell.map((f) => [f.piece, f.color]));
      this.made = this.finals.flatMap((_, k) =>
        Array.from({ length: this.plies }, (_, j) => this.faceAt(k, j)).flatMap((f) =>
          f ? { ...f, color: color.get(k) } : [],
        ),
      );
    }
    return this.made;
  }

  override get outside(): SheetFace[] {
    return this.shell;
  }

  override get faceCount(): number {
    return this.plies * this.finals.length;
  }

  /** Links along the band, from the root piece outwards. */
  override outsideTree() {
    const index = new Map(this.shell.map((f, i) => [`${f.piece},${f.ply}`, i]));
    const link = this.shell.map((f): { parent: number; crease: Joint; depth: number } => {
      const step = Math.sign(this.root - f.piece);
      const parent = step ? index.get(`${f.piece + step},${f.ply}`) : f.ply ? index.get(`${f.piece},0`) : -1;
      const crease: Joint = step
        ? this.rail(step > 0 ? f.piece + 1 : f.piece, f.ply)
        : [f.sheetPoly[0], f.sheetPoly[1]];
      return { parent: parent ?? -1, crease, depth: Math.abs(this.root - f.piece) + (f.ply ? 1 : 0) };
    });
    return {
      parent: link.map((l) => l.parent),
      crease: link.map((l) => l.crease),
      depth: link.map((l) => l.depth),
    };
  }

  /** Sheet -> pleated strip for ply `j`. */
  private plyIso(j: number): Iso2 {
    // Even plies run up across the band, odd ones run back down.
    const [row, rise] = [this.rows[j], this.rises[j]];
    const lift: Iso2 = j % 2 ? [1, 0, 0, -1, 0, rise + row] : [1, 0, 0, 1, 0, rise - row];
    return composeIso(lift, this.unframe);
  }

  override assignStepWindows(): void {
    // Timing is analytic: pleat first, then every turn together.
  }

  /** The pleats all at once, then every turn along the strip. */
  override folds(): SheetFold[] {
    const across = (y: number): Joint => [this.onSheet([0, y]), this.onSheet([this.side, y])];
    const folds: SheetFold[] = [];
    if (this.plies > 1)
      folds.push({ kind: "pleat", creases: this.rows.slice(1, -1).map(across), start: 0, length: PLEAT_SHARE });
    this.turnOf.forEach((at, k) => {
      if (this.plan.wall[k] && this.plan.wall[k + 1]) return;
      const wall = this.plan.wall[k] || this.plan.wall[k + 1];
      folds[at] ??= { kind: wall ? "wall" : "turn", creases: [], start: PLEAT_SHARE, length: this.turnsEnd - PLEAT_SHARE };
      for (let j = 0; j < this.plies; j++) folds[at].creases.push(this.rail(k + 1, j));
    });
    return folds;
  }

  /** Whether no piece of the strip passes through another at this moment. */
  isClear({ t, turns }: PaperTime): boolean {
    const [p, q, press] = this.progress(t);
    if (q <= 0) return true;
    const { plies, pieces } = this.motion(p, q, press, 1, turns);
    const poses = pieces.map((piece) => mulPose(piece, plies[0]));
    const panels = this.outer(press).flatMap(({ face, poly }) => {
      const { ply, piece } = this.shell[face];
      const area = Math.abs(signedArea(poly));
      return ply || area < SPECK ? [] : [sheetOf(poly, poses[piece], Math.sqrt(2 * area))];
    });
    return panels.every((a, i) => panels.slice(0, i).every((b) => !pierces(a, b)));
  }

  /** How far a piece has turned over the crease that leads to it. */
  private turnedBy(piece: number, q: number, turns?: number[]) {
    if (piece === this.root) return 0;
    return turns ? turns[piece > this.root ? piece - 1 : piece] : q;
  }

  /** The fold angle setting opens the turns only: the pleats are what makes the band, so they always press flat. */
  override evaluatePoses(t: number, angleScale = 1, turns?: number[]) {
    const u = Math.min(1, Math.max(0, t));
    const faces = this.all();
    if (u <= 0)
      return {
        poses: faces.map(() => flat),
        foldAmounts: faces.map(() => 0),
        layers: faces.map(() => 0),
      };
    const [p, q, press] = this.progress(u);
    const layers = faces.map((f) => (q > 0 ? f.layer : -f.ply));
    const foldAmounts = faces.map(({ ply, piece }) =>
      Math.max(ply ? p : 0, this.turnedBy(piece, q, turns) * angleScale),
    );
    if (u >= 1 && Math.abs(angleScale - 1) < 1e-9)
      return { poses: faces.map((f) => f.pose), foldAmounts, layers };
    const { plies, pieces } = this.motion(p, q, press, angleScale, turns);
    return {
      poses: faces.map(({ ply, piece }) => mulPose(pieces[piece], plies[ply])),
      foldAmounts,
      layers,
    };
  }

  /**
   * The paper a viewer can see at `t`. While pleating every ply is one flat rectangle; once the
   * band is pressed flat only its two outer plies show.
   */
  override evaluateShown(t: number, angleScale = 1, turns?: number[]): ShownFace[] {
    const u = Math.min(1, Math.max(0, t));
    const [p, q, press] = this.progress(u);
    if (q <= 0) {
      const { plies, pieces } = this.motion(p, q, press, 1);
      const row = (y: number): Joint => {
        const at = this.rows[y];
        return [this.onSheet([0, at]), this.onSheet([this.side, at])];
      };
      const inner = Math.max(0, this.shell.findIndex((f) => f.ply > 0));
      return plies.map((ply, j) => ({
        face: j ? inner : 0,
        poly: [...row(j), ...(row(j + 1).reverse() as Joint)],
        pose: u <= 0 ? flat : mulPose(pieces[this.root], ply),
        crease: row(j),
        foldAmount: j ? p : 0,
        layer: u <= 0 ? 0 : -j,
        pleat: true,
      }));
    }
    const still = u >= 1 && Math.abs(angleScale - 1) < 1e-9;
    const { plies, pieces } = still ? { plies: [], pieces: [] } : this.motion(p, q, press, angleScale, turns);
    // A pressed piece is a closed packet: its top ply shows from above only, its bottom ply from
    // below only. They lie in one plane, so painting both would let the wrong one through.
    const last = this.plies - 1;
    const closed = last > 0 && this.rows[last + 1] - this.rows[last] > this.band * (1 - 1e-6);
    const outward = (ply: number) => (closed ? (ply && ply % 2 === 0 ? -1 : 1) : undefined);
    return this.outer(press * angleScale).map(({ face, poly, crease }) => {
      const { ply, piece, pose, layer, flipped } = this.shell[face];
      return {
        face,
        poly,
        pose: still ? pose : mulPose(pieces[piece], plies[ply]),
        crease,
        foldAmount: Math.max(ply ? 1 : 0, this.turnedBy(piece, q, turns) * angleScale),
        layer,
        outward: outward(ply),
        stack: flipped ? -1 : 1,
      };
    });
  }

  /**
   * Poses of every ply in the strip and of every piece of the strip on the table. `turns` says how
   * far each crease has turned when they do not all turn together.
   */
  private motion(
    p: number,
    q: number,
    press: number,
    angleScale: number,
    turns?: number[],
  ): { plies: Pose[]; pieces: Pose[] } {
    // Accordion: even plies stay parallel to the table, odd plies swing over.
    const swing = Math.PI * p;
    const plies: Pose[] = [];
    if (p >= 1) {
      for (let j = 0; j < this.plies; j++) plies.push(isoToFlatPose(this.plyIso(j)));
    } else {
      let pose = isoToFlatPose(this.unframe);
      for (let j = 0; j < this.plies; j++) {
        plies.push(pose);
        const y = this.rows[j + 1];
        pose = rotateAboutEdge(pose, [this.onSheet([0, y]), this.onSheet([1, y])], j % 2 ? swing : -swing);
      }
    }

    // Turns: each piece folds down behind the one before it.
    // Chained outward from the root so rounding never builds up along the whole band.
    const angles = this.bends.map((bend, k) => bend * (turns ? turns[k] : q) * angleScale);
    // Pressing turns every second leg of a wall half over. The legs between lean the other way just
    // enough to keep the far part from moving sideways, so it only comes straight up. The legs never
    // leave the space between the two parts, where there is no other paper.
    for (const { piece, legs } of this.standing) {
      if (legs < 2) continue;
      const over = Math.sign(this.bends[piece]) * Math.PI * press * angleScale;
      const lean = -Math.asin((Math.sin(over) * (legs - 1)) / (legs + 1));
      angles[piece - 1] += lean;
      for (let leg = 1; leg < legs; leg++) angles[piece + leg - 1] = leg % 2 ? over - lean : lean - over;
      angles[piece + legs - 1] -= lean;
    }
    const a = this.tilt + this.heading * q;
    const pieces: Pose[] = [];
    pieces[this.root] = [
      [Math.cos(a), Math.sin(a), 0],
      [-Math.sin(a), Math.cos(a), 0],
      [0, 0, 1],
      [0, 0, 0],
    ];
    for (let k = this.root; k < this.flatCreases.length; k++)
      pieces[k + 1] = angles[k] ? rotateAboutEdge(pieces[k], this.flatCreases[k], angles[k]) : pieces[k];
    for (let k = this.root - 1; k >= 0; k--)
      pieces[k] = angles[k] ? rotateAboutEdge(pieces[k + 1], this.flatCreases[k], -angles[k]) : pieces[k + 1];

    // Keep the paper centred and under the table top. The turns start once the band is pressed
    // flat, so before that every ply is one rectangle and after it all plies coincide.
    let [x0, y0, x1, y1, top] = [Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const reach = (pose: Pose, poly: Point[], xy = true) => {
      for (const pt of poly) {
        const [x, y, z] = map(pose, pt);
        if (xy) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
        top = Math.max(top, z);
      }
    };
    if (q > 0) {
      for (const { face, poly } of this.outer(press * angleScale)) {
        const { ply, piece } = this.shell[face];
        if (!ply) reach(mulPose(pieces[piece], plies[0]), poly, !(q >= 1 && this.plan.wall[piece]));
      }
    } else
      plies.forEach((ply, j) => {
        const [lo, hi] = [this.rows[j], this.rows[j + 1]];
        const corners: Point[] = [[0, lo], [this.side, lo], [this.side, hi], [0, hi]];
        reach(mulPose(pieces[this.root], ply), corners.map((p) => this.onSheet(p)));
      });
    const dx = this.start[0] + (this.finish[0] - this.start[0]) * q - (x0 + x1) / 2;
    const dy = this.start[1] + (this.finish[1] - this.start[1]) * q - (y0 + y1) / 2;
    return {
      plies,
      pieces: pieces.map(([r, s, m, o]): Pose => [r, s, m, [o[0] + dx, o[1] + dy, o[2] - top]]),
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

/** Paper this many score cells outside the outline reads as a stray corner, not as a soft edge. */
const STRAY = 3;
/** How many ordinary mismatched cells one stray cell counts for. */
const STRAY_COST = 3;

/** Number of bits set in a 32-bit word. */
function ones(v: number): number {
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/**
 * Fast repeated scoring: the target is rasterised once, convex pieces are scan-filled into a stamp.
 * The score is IoU with stray corners counted `STRAY_COST` extra times.
 */
function scorer(rings: Point[][], width: number, strayCost = STRAY_COST, N = 200) {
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
  // Cells as bits, 32 to a word, so that a run of cells is counted in a few steps.
  const words = Math.ceil(N / 32);
  const pack = (cells: Uint8Array) => {
    const bits = new Int32Array(N * words);
    for (let i = 0; i < cells.length; i++)
      if (cells[i]) bits[Math.floor(i / N) * words + ((i % N) >> 5)] |= 1 << (i % N & 31);
    return bits;
  };
  const [wanted, nearby] = [pack(want), pack(near)];
  const seen = new Int32Array(N * words);
  return (pieces: Point[][]): number => {
    seen.fill(0);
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
          if (x < a) a = x;
          if (x > b) b = x;
        }
        const end = Math.min(N - 1, Math.floor((b - x0) / cell - 0.5));
        const start = Math.max(0, Math.ceil((a - x0) / cell - 0.5));
        if (start > end) continue;
        for (let c = start >> 5; c <= end >> 5; c++) {
          let run = -1;
          if (c === start >> 5) run &= -1 << (start & 31);
          if (c === end >> 5) run &= -1 >>> (31 - (end & 31));
          const i = r * words + c;
          const fresh = run & ~seen[i];
          if (!fresh) continue;
          seen[i] |= fresh;
          got += ones(fresh);
          both += ones(fresh & wanted[i]);
          stray += ones(fresh & ~nearby[i]);
        }
      }
    }
    return both / (area + got - both + stray * strayCost);
  };
}

/** Drop corners that sit too close together for their creases to fit, keeping flips where possible. */
function repairRoute(start: BandRoute): BandRoute | null {
  let route = start;
  for (let guard = start.points.length; guard > 0 && route.points.length > 2; guard--) {
    const fault = { at: 0 };
    if (planCreases(route, fault)) return route;
    let next: { route: BandRoute; reach: number } | null = null;
    for (const k of [fault.at, fault.at - 1, fault.at + 1, ...(route.hops?.[fault.at] ? [fault.at - 2] : [])]) {
      if (k < 1 || k >= route.points.length - 1) continue;
      // The heading into and out of a hop must stay as planned.
      if ([k - 2, k - 1, k, k + 1].some((h) => route.hops?.[h])) continue;
      const trial = {
        ...route,
        points: route.points.filter((_, i) => i !== k),
        flips: route.flips.filter((_, i) => i !== k),
        hops: route.hops?.filter((_, i) => i !== k),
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

/** How far the four sides of the folded figure miss the outline's box, as a share of its size. */
function boxMiss(pieces: Point[][], rings: Point[][]): number {
  const sides = (polys: Point[][]) => {
    const box = [Infinity, Infinity, Infinity, Infinity];
    for (const poly of polys)
      for (const [x, y] of poly) [x, y, -x, -y].forEach((v, i) => (box[i] = Math.min(box[i], v)));
    return box;
  };
  const [a, b] = [sides(pieces), sides(rings)];
  const size = Math.max(-b[0] - b[2], -b[1] - b[3]) || 1;
  return a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / size;
}

/** Most turns and layers a fold may use. Only the two outer layers are drawn, so turns cost most. */
const MAX_PIECES = 2400;
const MAX_PLIES = 3000;
const foldable = (p: { length: number; width: number }, pieces: number) =>
  pieces <= MAX_PIECES && Math.ceil(p.length / p.width) <= MAX_PLIES;

const FINALISTS = 6;
/** Widths still tried after a good one: a slimmer band is now and then the shorter one. */
const AFTER_GOOD = 2;

/** What one width gives: a band, "over" when it takes too many pieces, null when nothing fits. */
export type Tried = { plan: BandPlan; score: number; good: boolean } | "over" | null;

/**
 * Cover the whole silhouette with one band. Every width gives a valid fold, so sweep them:
 * wide bands keep the figure large, slim ones reach into details. Near ties go to the larger figure.
 * No width needs another one's result, so several threads can share them.
 */
export function sweepOf(rings: Point[][]) {
  const xs = rings.flat().map((p) => p[0]);
  const ys = rings.flat().map((p) => p[1]);
  const box = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const score = scorer(rings, box * 0.1);
  const match = matcher(rings);
  const widths: number[] = [];
  for (let k = 0.5; k > 0.012; k *= 0.94) widths.push(box * k);

  return {
    widths: widths.length,
    /** Tries one width. Whether it is a good one only has to be known until there is one. */
    at(index: number, judge: boolean): Tried {
      const width = widths[index];
      const walk = fillWalk(rings, width);
      if (!walk || walk.points.length < 2) return null;
      // Every corner needs two creases at least; repairing drops some corners.
      if (!foldable({ length: pathLength(walk.points), width }, walk.points.length * 1.4)) return "over";
      const route = repairRoute({ ...walk, flips: walk.points.map(() => false), width, closed: false });
      const plan = route && planCreases(route);
      if (!plan || !foldable(plan, plan.isos.length)) return null;
      const pieces = bandPieces(plan);
      // A lost or overshooting tip hardly changes the area, but it changes the figure.
      const quick = score(pieces) - boxMiss(pieces, rings);
      return { plan, score: quick, good: judge && quick > 0.93 && match(pieces) >= PLENTY };
    },
    /** How many of the widths tried so far count; undefined while more have to be tried. */
    enough(tried: readonly (Tried | undefined)[]): number | undefined {
      let over = 0;
      let good = 0;
      for (let i = 0; i < widths.length; i++) {
        if (over >= 4 || good > AFTER_GOOD) return i;
        const one = tried[i];
        if (one === undefined) return undefined;
        if (good) good++;
        else if (one && one !== "over" && one.good) good = 1;
        if (one === "over") over++;
      }
      return widths.length;
    },
    best(tried: readonly Tried[]): { plan: BandPlan; score: number } | null {
      const found = tried.filter((one) => one !== null && one !== "over");
      if (!found.length) return null;
      // The quick score picks the finalists, the match a viewer sees picks among them.
      const finals = found
        .sort((a, b) => b.score - a.score)
        .slice(0, FINALISTS)
        .map((f) => ({ ...f, score: match(bandPieces(f.plan)) }));
      return largest(finals, (f) => f.score);
    },
  };
}

/** Thrown when a sweep takes long and others could help. */
export class Slow extends Error {
  readonly rings: Point[][];
  readonly tried: Tried[];
  constructor(rings: Point[][], tried: Tried[]) {
    super("This fold takes long");
    this.rings = rings;
    this.tried = tried;
  }
}
let patience = Infinity;
let given: Helped | undefined;

/** Widths tried elsewhere, by silhouette. */
export type Helped = ReadonlyMap<string, readonly Tried[]>;
export const helpedKey = (rings: Point[][]) => JSON.stringify(rings);

/**
 * Runs `work`, but throws `Slow` once a sweep has taken `ms`. Run it again with the widths others
 * have tried since, and it goes on from there.
 */
export function hurried<T>(ms: number, helped: Helped, work: () => T): T {
  patience = ms;
  given = helped;
  try {
    return work();
  } finally {
    patience = Infinity;
    given = undefined;
  }
}

function fillPlan(rings: Point[][]): { plan: BandPlan; score: number } | null {
  const sweep = sweepOf(rings);
  const tried = [...(given?.get(helpedKey(rings)) ?? [])];
  const start = performance.now();
  let count: number | undefined;
  while ((count = sweep.enough(tried)) === undefined) {
    if (performance.now() - start > patience) throw new Slow(rings, tried);
    tried.push(sweep.at(tried.length, !tried.some((one) => one && one !== "over" && one.good)));
  }
  return sweep.best(tried.slice(0, count));
}

/** Move and scale polygons so that their common box is centred and one unit in size. */
function toUnitBox(polys: Point[][]): Point[][] {
  const lo = [Infinity, Infinity];
  const hi = [-Infinity, -Infinity];
  for (const poly of polys)
    for (const p of poly)
      for (const k of [0, 1]) {
        lo[k] = Math.min(lo[k], p[k]);
        hi[k] = Math.max(hi[k], p[k]);
      }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1]) || 1;
  return polys.map((poly) =>
    poly.map((p): Point => [(p[0] - (lo[0] + hi[0]) / 2) / size, (p[1] - (lo[1] + hi[1]) / 2) / size]),
  );
}

/** Match of a folded figure with the asked-for outline once both fill the same box, as a viewer sees it. */
function matcher(rings: Point[][]): (pieces: Point[][]) => number {
  const score = scorer(toUnitBox(rings), 0.01, 0, 400);
  return (pieces) => (pieces.length ? score(toUnitBox(pieces)) : 0);
}
const fittedMatch = (pieces: Point[][], rings: Point[][]) => matcher(rings)(pieces);

/** The same for the visible faces of a folded sheet. */
const fittedIoU = (sheet: FoldableSheet, rings: Point[][]) =>
  fittedMatch(
    sheet.outside.filter((f) => !f.edgeOn).map((f) => f.curPoly.map((p) => sheet.toAligned(p))),
    rings,
  );

/** Below this match the result is called an approximation in the warnings. */
const HONEST_IOU = 0.95;
/** A match this much worse is worth it for a larger figure. */
const NEAR_TIE = 0.01;
/** Above this nobody sees the difference, so the larger figure wins. */
const PLENTY = 0.985;
const largest = <C extends { plan: BandPlan }>(all: C[], match: (c: C) => number): C => {
  const floor = Math.min(PLENTY, Math.max(...all.map(match)) - NEAR_TIE);
  return all.filter((c) => match(c) >= floor).reduce((a, b) => (b.plan.length < a.plan.length ? b : a));
};

type Rect = { side: number; height: number; centre: Point; frame: Iso2 };

/** Size, centre and direction of a rectangular sheet at any angle; null for other outlines. */
function rectOf(poly: Point[]): Rect | null {
  if (poly.length !== 4) return null;
  const edges = poly.map((p, i) => sub(poly[(i + 1) % 4], p));
  const lengths = edges.map((e) => Math.hypot(...e));
  const longest = Math.max(...lengths);
  if (!(Math.min(...lengths) > 1e-6)) return null;
  const near = (a: Point, b: Point) => Math.hypot(a[0] + b[0], a[1] + b[1]) < 1e-9 * longest;
  const upright = Math.abs(edges[0][0] * edges[1][0] + edges[0][1] * edges[1][1]) < 1e-9 * longest ** 2;
  if (!upright || !near(edges[0], edges[2]) || !near(edges[1], edges[3])) return null;
  // The band runs along a longest edge, the one that points most to the right.
  let at = -1;
  edges.forEach((e, i) => {
    if (lengths[i] > longest * (1 - 1e-9) && (at < 0 || e[0] > edges[at][0] + 1e-9)) at = i;
  });
  const clockwise = edges[0][0] * edges[1][1] - edges[0][1] * edges[1][0] < 0;
  const [c, s] = unit(edges[at]);
  // Rows of pleats stack up to the left of that edge, so start from the far side of a clockwise sheet.
  const corner = clockwise ? poly[(at + 3) % 4] : poly[at];
  return {
    side: lengths[at],
    height: lengths[(at + 1) % 4],
    centre: [(poly[0][0] + poly[2][0]) / 2, (poly[0][1] + poly[2][1]) / 2],
    frame: [c, s, -s, c, ...corner],
  };
}

/** The band that covers the figure best, and how well; null when no band fits. */
function bestBand(regions: PolygonRegion[], rings: Point[][]): { plan: BandPlan; iou: number } | null {
  // First, as it may have to stop and start again.
  const filled = fillPlan(rings)?.plan;
  // Strokes make the largest figure; laps cover everything else.
  const strokes = strokesOf(regions);
  const walk = strokes && planWalk(strokes);
  const plans = [walk && refineRoute(routeOf(strokes, walk), strokes.rings), filled]
    .filter((p): p is BandPlan => !!p && foldable(p, p.isos.length))
    .map((plan) => ({ plan, iou: fittedMatch(bandPieces(plan), rings) }));
  return plans.length ? largest(plans, (c) => c.iou) : null;
}

/** Fold any shape from a rectangular sheet at any angle; null when the sheet is not one or no band fits. */
export function solveBand(sheetPoly: Point[], regions: PolygonRegion[]): BandSolution | null {
  const rect = rectOf(sheetPoly);
  if (!rect) return null;
  const rings = silhouette(regions);
  if (!rings.length) return null;
  const best = answer(["band", regions], () => bestBand(regions, rings));
  if (!best) return null;

  const { plan, iou } = best;
  const { side, centre } = rect;
  const sheet = new BandSheet(sheetPoly, rect, plan);
  const middle = [0, 1].map((k) => {
    const all = bandPieces(plan).flatMap((piece) => piece.map((p) => p[k]));
    return (all.reduce((a, b) => Math.min(a, b)) + all.reduce((a, b) => Math.max(a, b))) / 2;
  });
  const scale = side / plan.length;
  const place = (ring: Point[]): Point[] =>
    ring.map((p) => [centre[0] + (p[0] - middle[0]) * scale, centre[1] + (p[1] - middle[1]) * scale]);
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

/** Whether a rectangular sheet is wide enough for the band that makes this figure from its whole length. */
export function fitsBand(sheetPoly: Point[], regions: PolygonRegion[]): boolean {
  const band = solveBand(sheetPoly, regions);
  return !!band && band.sheet.full;
}

/**
 * Fold one uncut sheet into `regions`: a pleated band that follows the strokes or fills the
 * outline lap by lap, unless one of the older direct folds matches as well with a larger figure.
 */
export function compileFoldTarget(
  sheetPoly: Point[],
  regions: PolygonRegion[],
  options: {
    nativeStrip?: Strip;
    preserveColors?: boolean;
    safeBox?: [number, number, number, number];
    warnings?: string[];
    /** The same outline with fewer vertices, for the direct folds: they need a panel per edge. */
    coarse?: { regions: PolygonRegion[]; simplified: boolean };
  } = {},
): UncutCompileResult {
  const band = regions.length ? solveBand(sheetPoly, regions) : null;
  const outline = options.coarse?.regions ?? regions;
  const preserveColors = Boolean(options.preserveColors);
  const directly = () => {
    const { nativeStrip, safeBox } = options;
    const { sheet, ...rest } = compileUncutTarget(sheetPoly, outline, { nativeStrip, safeBox, preserveColors });
    return { sheet, rest };
  };
  const finish = (sheet: FoldableSheet, { warnings, ...rest }: Omit<UncutCompileResult, "sheet">) => ({
    ...rest,
    sheet,
    warnings: [
      ...(options.warnings ?? []),
      ...warnings,
      ...(options.coarse?.simplified ? ["Simplified complex target outline to stay smooth at 60fps"] : []),
    ],
  });
  const approximate = (match: number) =>
    match < HONEST_IOU
      ? [
          `Fold mode approximates this shape with one uncut sheet (about ${Math.round(match * 100)}% match). Use cut mode for an exact outline`,
        ]
      : [];
  if (!regions.length) {
    const { sheet, rest } = directly();
    return finish(sheet, rest);
  }
  /** The direct fold where it is the better one, as plain data; null where the band is. */
  const direct = answer(
    ["direct", sheetPoly, regions, outline, options.nativeStrip, options.safeBox, preserveColors],
    () => {
      const { sheet, rest } = directly();
      const match = fittedIoU(sheet, silhouette(regions));
      return !band || match >= band.iou - NEAR_TIE ? { match, rest, sheet: sheet.plain() } : null;
    },
  );
  if (direct) {
    const other = finish(FoldableSheet.restore(direct.sheet), direct.rest);
    if (!other.warnings.some((w) => /approximat/i.test(w))) other.warnings.push(...approximate(direct.match));
    return other;
  }
  if (!band) throw new Error("No fold for this shape");
  const warnings = [...(options.warnings ?? []), ...approximate(band.iou)];
  assignFaceColors(band.sheet, band.effectiveTargetRegions, preserveColors);
  return {
    sheet: band.sheet,
    warnings,
    preserveColors,
    effectiveTargetRegions: band.effectiveTargetRegions,
  };
}
