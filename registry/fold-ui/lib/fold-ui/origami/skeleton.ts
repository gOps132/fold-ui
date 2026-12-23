import type { Point } from "./geometry";

/**
 * Routes a folded strip through any glyph mask. Thin strokes are thinned to a
 * one-pixel skeleton, turned into a stroke graph and walked once end to end;
 * shapes much thicker than the strip (emoji, filled blobs) are filled with a
 * serpentine instead. Pure and synchronous, so it runs anywhere.
 */
export type Analysis = {
  /** Median stroke width in pixels, or 0 for an empty mask. */
  stroke: number;
  /** Centerlines in pixel space for a strip `strip` pixels wide. */
  route(strip: number): Point[][];
};

const N8 = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
] as const;

/** Zhang–Suen: per pass, whether a pixel goes, looked up by its eight neighbours as bits (N8 order). */
const GOES = [0, 1].map((pass) =>
  Uint8Array.from({ length: 256 }, (_, bits) => {
    const p = N8.map((_, i) => (bits >> i) & 1);
    const b = p.reduce((s, v) => s + v, 0);
    if (b < 2 || b > 6) return 0;
    if (p.filter((v, i) => !v && p[(i + 1) % 8]).length !== 1) return 0;
    const stays = pass ? p[0] * p[2] * p[6] || p[0] * p[4] * p[6] : p[0] * p[2] * p[4] || p[2] * p[4] * p[6];
    return stays ? 0 : 1;
  }),
);

/** Zhang–Suen thinning. A pixel is looked at again only after one of its neighbours went. */
export function thin(src: Uint8Array, w: number, h: number) {
  // One empty pixel all round, so that no neighbour is ever off the picture.
  const W = w + 2;
  const img = new Uint8Array(W * (h + 2));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (src[y * w + x]) img[(y + 1) * W + x + 1] = 1;
  const near = N8.map(([dx, dy]) => dy * W + dx);
  const [n0, n1, n2, n3, n4, n5, n6, n7] = near;
  /** Pixels each pass still has to look at, and marks so that none is listed twice. */
  const all: number[] = [];
  for (let i = 0; i < img.length; i++) if (img[i]) all.push(i);
  const lists = [all, all.slice()];
  const listed = [img.slice(), img.slice()];
  for (let pass = 0; lists[0].length || lists[1].length; pass = 1 - pass) {
    const look = lists[pass];
    lists[pass] = [];
    const goes = GOES[pass];
    const gone: number[] = [];
    for (const i of look) {
      listed[pass][i] = 0;
      if (!img[i]) continue;
      const bits =
        img[i + n0] |
        (img[i + n1] << 1) |
        (img[i + n2] << 2) |
        (img[i + n3] << 3) |
        (img[i + n4] << 4) |
        (img[i + n5] << 5) |
        (img[i + n6] << 6) |
        (img[i + n7] << 7);
      if (goes[bits]) gone.push(i);
    }
    for (const i of gone) img[i] = 0;
    for (const i of gone)
      for (const n of near) {
        const j = i + n;
        if (!img[j]) continue;
        for (const p of [0, 1])
          if (!listed[p][j]) {
            listed[p][j] = 1;
            lists[p].push(j);
          }
      }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) out.set(img.subarray((y + 1) * W + 1, (y + 1) * W + 1 + w), y * w);
  return out;
}

// Chamfer distance to the background, in pixels.
function distance(mask: Uint8Array, w: number, h: number) {
  const d = new Float32Array(w * h);
  const big = w + h;
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? big : 0;
  const relax = (i: number, j: number, c: number) => {
    if (d[j] + c < d[i]) d[i] = d[j] + c;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!d[i]) continue;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) d[i] = 1;
      if (x) relax(i, i - 1, 1);
      if (y) relax(i, i - w, 1);
      if (x && y) relax(i, i - w - 1, Math.SQRT2);
      if (y && x < w - 1) relax(i, i - w + 1, Math.SQRT2);
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!d[i]) continue;
      if (x < w - 1) relax(i, i + 1, 1);
      if (y < h - 1) relax(i, i + w, 1);
      if (x < w - 1 && y < h - 1) relax(i, i + w + 1, Math.SQRT2);
      if (y < h - 1 && x) relax(i, i + w - 1, Math.SQRT2);
    }
  return d;
}

export function label(mask: Uint8Array, w: number, h: number) {
  const ids = new Int32Array(w * h).fill(-1);
  let count = 0;
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || ids[s] >= 0) continue;
    const stack = [s];
    ids[s] = count;
    while (stack.length) {
      const i = stack.pop()!,
        x = i % w,
        y = (i / w) | 0;
      for (const [dx, dy] of N8) {
        const nx = x + dx,
          ny = y + dy,
          j = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (mask[j] && ids[j] < 0) {
          ids[j] = count;
          stack.push(j);
        }
      }
    }
    count++;
  }
  return { ids, count };
}

export const median = (v: number[]) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  return s[s.length >> 1];
};

export function simplify(points: Point[], eps: number): Point[] {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)!];
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    len = Math.hypot(dx, dy);
  let best = 0,
    index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const dist = len
      ? Math.abs(dy * (x - a[0]) - dx * (y - a[1])) / len
      : Math.hypot(x - a[0], y - a[1]);
    if (dist > best) {
      best = dist;
      index = i;
    }
  }
  if (best <= eps) return [a, b];
  return [
    ...simplify(points.slice(0, index + 1), eps).slice(0, -1),
    ...simplify(points.slice(index), eps),
  ];
}

export type Edge = { a: number; b: number; path: Point[]; length: number };

// Nodes are clusters of skeleton pixels whose degree is not 2; edges are the
// pixel chains between them. Closed loops get a node at their first pixel.
export function strokeGraph(skel: Uint8Array, w: number, h: number) {
  const on = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && skel[y * w + x] === 1;
  const around = (i: number) => {
    const x = i % w,
      y = (i / w) | 0;
    return N8.filter(([dx, dy]) => on(x + dx, y + dy)).map(
      ([dx, dy]) => (y + dy) * w + x + dx,
    );
  };
  const node = new Int32Array(w * h).fill(-1);
  const nodes: Point[] = [];
  const cluster = (seed: number) => {
    const members = [seed];
    node[seed] = nodes.length;
    for (let k = 0; k < members.length; k++)
      for (const j of around(members[k]))
        if (node[j] < 0 && around(j).length !== 2) {
          node[j] = nodes.length;
          members.push(j);
        }
    const sum = members.reduce(
      (s, i) => [s[0] + (i % w), s[1] + ((i / w) | 0)],
      [0, 0],
    );
    nodes.push([sum[0] / members.length, sum[1] / members.length]);
  };
  for (let i = 0; i < skel.length; i++)
    if (skel[i] && node[i] < 0 && around(i).length !== 2) cluster(i);
  const seen = new Uint8Array(w * h);
  const edges: Edge[] = [];
  const pairs = new Set<string>();
  const pt = (i: number): Point => [i % w, (i / w) | 0];
  const walk = (start: number, first: number) => {
    const path = [start, first];
    let prev = start,
      cur = first;
    while (node[cur] < 0) {
      seen[cur] = 1;
      const next =
        around(cur).find(
          (j) =>
            j !== prev &&
            node[j] >= 0 &&
            !(node[j] === node[start] && path.length < 4),
        ) ??
        around(cur).find((j) => j !== prev && node[j] < 0 && !seen[j]) ??
        around(cur).find((j) => j === start && path.length > 2);
      if (next === undefined) {
        cluster(cur);
        break;
      }
      path.push(next);
      prev = cur;
      cur = next;
    }
    const a = node[start],
      b = node[cur];
    const points = path.map(pt);
    points[0] = nodes[a];
    points[points.length - 1] = nodes[b];
    edges.push({ a, b, path: points, length: path.length });
  };
  const visit = (i: number) => {
    for (const j of around(i)) {
      if (node[j] >= 0) {
        const key = [node[i], node[j]].sort().join();
        if (node[j] !== node[i] && !pairs.has(key)) {
          pairs.add(key);
          edges.push({
            a: node[i],
            b: node[j],
            path: [nodes[node[i]], nodes[node[j]]],
            length: 1,
          });
        }
      } else if (!seen[j]) walk(i, j);
    }
  };
  for (let i = 0; i < skel.length; i++) if (node[i] >= 0) visit(i);
  for (let i = 0; i < skel.length; i++)
    if (skel[i] && node[i] < 0 && !seen[i]) {
      cluster(i);
      visit(i);
    }
  return { nodes, edges };
}

// Walk every edge: duplicate the shortest paths between odd nodes until at
// most two remain (a greedy Chinese postman), then take an Euler path.
function tour(count: number, edges: Edge[]): Point[] {
  const all = [...edges];
  const degree = () => {
    const d = new Array(count).fill(0);
    for (const e of all) {
      d[e.a]++;
      d[e.b]++;
    }
    return d;
  };
  const shortest = (from: number) => {
    const dist = new Array(count).fill(Infinity),
      via: (Edge | undefined)[] = new Array(count);
    dist[from] = 0;
    const open = new Set([from]);
    while (open.size) {
      let u = -1;
      for (const v of open) if (u < 0 || dist[v] < dist[u]) u = v;
      open.delete(u);
      for (const e of edges) {
        if (e.a !== u && e.b !== u) continue;
        const v = e.a === u ? e.b : e.a;
        if (dist[u] + e.length < dist[v]) {
          dist[v] = dist[u] + e.length;
          via[v] = e;
          open.add(v);
        }
      }
    }
    return { dist, via };
  };
  for (;;) {
    const odd = degree()
      .map((d, i) => (d % 2 ? i : -1))
      .filter((i) => i >= 0);
    if (odd.length <= 2) break;
    let best: [number, number, number] = [Infinity, -1, -1];
    for (const a of odd) {
      const { dist } = shortest(a);
      for (const b of odd)
        if (b !== a && dist[b] < best[0]) best = [dist[b], a, b];
    }
    if (best[1] < 0) break;
    const { via } = shortest(best[1]);
    for (let v = best[2]; v !== best[1]; ) {
      const e = via[v]!;
      all.push(e);
      v = e.a === v ? e.b : e.a;
    }
  }
  const odd = degree().findIndex((d) => d % 2);
  const start = odd >= 0 ? odd : (all[0]?.a ?? 0);
  const used = new Uint8Array(all.length);
  const stack: { v: number; e?: Edge; flip?: boolean }[] = [{ v: start }];
  const out: { e?: Edge; flip?: boolean }[] = [];
  while (stack.length) {
    const top = stack.at(-1)!;
    const k = all.findIndex((e, i) => !used[i] && (e.a === top.v || e.b === top.v));
    if (k < 0) {
      out.push(stack.pop()!);
      continue;
    }
    used[k] = 1;
    const e = all[k];
    const flip = e.a !== top.v;
    stack.push({ v: flip ? e.a : e.b, e, flip });
  }
  const route: Point[] = [];
  for (const { e, flip } of out.reverse()) {
    if (!e) continue;
    const path = flip ? [...e.path].reverse() : e.path;
    route.push(...(route.length ? path.slice(1) : path));
  }
  return route;
}

const turnReach = (a: Point, b: Point, c: Point, strip: number) => {
  const u = [b[0] - a[0], b[1] - a[1]],
    v = [c[0] - b[0], c[1] - b[1]];
  const cos =
    (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1);
  const theta = Math.acos(Math.min(1, Math.max(-1, cos)));
  return theta < 1e-3 ? Infinity : strip / 2 / Math.tan(theta / 2);
};

/**
 * Drop vertices until every segment is long enough for the creases at both
 * of its ends, so no panel folds through itself.
 */
export function foldable(route: Point[], strip: number): Point[] {
  const pts = route.filter(
    (p, i) => !i || Math.hypot(p[0] - route[i - 1][0], p[1] - route[i - 1][1]) > 0.5,
  );
  const reach = (i: number) =>
    i <= 0 || i >= pts.length - 1
      ? 0
      : turnReach(pts[i - 1], pts[i], pts[i + 1], strip);
  for (let guard = 0; guard < 4 * route.length && pts.length > 2; guard++) {
    let bad = -1;
    for (let i = 0; i < pts.length - 1 && bad < 0; i++) {
      const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      if (reach(i) + reach(i + 1) > len + 1e-6 * strip) bad = i;
    }
    if (bad < 0) break;
    // Remove whichever end of the short segment bends the least.
    const candidates = [bad, bad + 1].filter((i) => i > 0 && i < pts.length - 1);
    if (!candidates.length) {
      pts.splice(1, pts.length - 2);
      break;
    }
    const pick = candidates.sort((a, b) => reach(b) - reach(a))[0];
    pts.splice(pick, 1);
  }
  return pts;
}

// Fill a blob row by row, turning down at each row end with two 90° folds.
function serpentine(
  mask: Uint8Array,
  ids: Int32Array,
  id: number,
  w: number,
  y0: number,
  y1: number,
  strip: number,
) {
  const rows: [number, number, number][] = [];
  for (let y = y0 + strip / 2; y <= y1 - strip / 4; y += strip) {
    const r = Math.min(Math.round(y), y1);
    let best: [number, number] = [0, -1],
      run = -1;
    for (let x = 0; x <= w; x++) {
      const inside = x < w && mask[r * w + x] === 1 && ids[r * w + x] === id;
      if (inside && run < 0) run = x;
      if (!inside && run >= 0) {
        if (x - run > best[1] - best[0]) best = [run, x];
        run = -1;
      }
    }
    if (best[1] - best[0] >= strip) rows.push([y, best[0], best[1]]);
  }
  const groups: (typeof rows)[] = [];
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    const joined =
      prev &&
      row[0] - prev[0] < strip * 1.5 &&
      Math.min(row[2], prev[2]) - Math.max(row[1], prev[1]) >= strip * 2;
    if (joined) groups.at(-1)!.push(row);
    else groups.push([row]);
  });
  return groups.map((group) => {
    const route: Point[] = [[group[0][1], group[0][0]]];
    group.forEach(([y, a, b], i) => {
      const right = i % 2 === 0,
        next = group[i + 1];
      if (!next) {
        route.push([right ? b : a, y]);
        return;
      }
      const x = right
        ? Math.min(b, next[2]) - strip / 2
        : Math.max(a, next[1]) + strip / 2;
      route.push([x, y], [x, next[0]]);
    });
    return route;
  });
}

export function analyze(alpha: Uint8Array, w: number, h: number): Analysis {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = alpha[i] >= 128 ? 1 : 0;
  const skel = thin(mask, w, h);
  const dist = distance(mask, w, h);
  const { ids, count } = label(mask, w, h);
  const widths: number[][] = Array.from({ length: count }, () => []);
  for (let i = 0; i < skel.length; i++)
    if (skel[i]) widths[ids[i]].push(2 * dist[i]);
  const stroke = median(widths.flat());
  return {
    stroke,
    route(strip) {
      if (!(strip > 0)) return [];
      const routes: Point[][] = [];
      for (let id = 0; id < count; id++) {
        const own = new Uint8Array(w * h);
        let y0 = h,
          y1 = 0,
          area = 0,
          cx = 0,
          cy = 0;
        for (let i = 0; i < mask.length; i++)
          if (ids[i] === id) {
            const x = i % w,
              y = (i / w) | 0;
            if (skel[i]) own[i] = 1;
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
            area++;
            cx += x;
            cy += y;
          }
        if (area < strip * strip * 0.15) continue;
        cx /= area;
        cy /= area;
        if (median(widths[id]) > strip * 1.8) {
          routes.push(
            ...serpentine(mask, ids, id, w, y0, y1, strip).map((r) =>
              foldable(r, strip),
            ),
          );
          continue;
        }
        const { nodes, edges } = strokeGraph(own, w, h);
        const length = edges.reduce((s, e) => s + e.length, 0);
        if (!edges.length || length < strip) {
          // A dot: one fold, so it still opens and closes.
          const half = Math.max(strip, (y1 - y0 + 1) / 2) / 2;
          routes.push([
            [cx, cy - half],
            [cx, cy + half],
            [cx, cy - half],
          ]);
          continue;
        }
        // Prune spurs shorter than the stroke is wide, then reach the stroke
        // ends that thinning pulled in by half a stroke.
        const spur = Math.max(2, median(widths[id]) * 0.75);
        const degree = new Array(nodes.length).fill(0);
        for (const e of edges) {
          degree[e.a]++;
          degree[e.b]++;
        }
        const kept = edges.filter(
          (e) =>
            edges.length === 1 ||
            e.length >= spur ||
            (degree[e.a] !== 1 && degree[e.b] !== 1),
        );
        const simple = kept.map((e) => ({
          ...e,
          path: simplify(e.path, Math.max(1, strip * 0.3)),
        }));
        const deg = new Array(nodes.length).fill(0);
        for (const e of simple) {
          deg[e.a]++;
          deg[e.b]++;
        }
        const reach = median(widths[id]) / 2;
        for (const e of simple) {
          const extend = (from: Point, to: Point): Point => {
            const dx = to[0] - from[0],
              dy = to[1] - from[1],
              l = Math.hypot(dx, dy) || 1;
            return [to[0] + (dx / l) * reach, to[1] + (dy / l) * reach];
          };
          if (deg[e.a] === 1 && e.path.length > 1)
            e.path[0] = extend(e.path[1], e.path[0]);
          if (deg[e.b] === 1 && e.path.length > 1)
            e.path[e.path.length - 1] = extend(e.path.at(-2)!, e.path.at(-1)!);
        }
        const walked = simplify(tour(nodes.length, simple), strip * 0.15);
        routes.push(foldable(walked, strip));
      }
      return routes.filter((r) => r.length > 1);
    },
  };
}

export type SkeletonStats = {
  /** Skeleton nodes with degree 1 (stroke ends). */
  ends: number;
  /** Skeleton nodes with degree 3 or more (branch points and crossings). */
  junctions: number;
  /** Independent cycles of the skeleton graph (first Betti number). */
  cycles: number;
  /** Skeleton length in pixels. */
  length: number;
  /** Local stroke width 2 * r at every skeleton pixel, in pixels. */
  widths: number[];
};

/**
 * Analysis only: skeleton graph and radius profile of one binary mask. Spurs
 * shorter than three quarters of the median stroke width are pruned, as in
 * `analyze`. Does not change the routing code above.
 */
export function skeletonStats(mask: Uint8Array, w: number, h: number): SkeletonStats {
  const skel = thin(mask, w, h);
  const dist = distance(mask, w, h);
  const widths: number[] = [];
  for (let i = 0; i < skel.length; i++) if (skel[i]) widths.push(2 * dist[i]);
  const empty = { ends: 0, junctions: 0, cycles: 0, length: 0, widths };
  if (!widths.length) return empty;
  const { nodes, edges } = strokeGraph(skel, w, h);
  if (!edges.length) return { ...empty, length: widths.length };
  const spur = Math.max(2, median(widths) * 0.75);
  const degree = (list: typeof edges) => {
    const d = new Array(nodes.length).fill(0);
    for (const e of list) {
      d[e.a]++;
      d[e.b]++;
    }
    return d;
  };
  // Prune short end spurs until stable.
  let kept = edges;
  for (let changed = true; changed && kept.length > 1; ) {
    const d = degree(kept);
    const next = kept.filter((e) => e.length >= spur || (d[e.a] !== 1 && d[e.b] !== 1));
    changed = next.length > 0 && next.length !== kept.length;
    if (changed) kept = next;
  }
  const euclid = (e: (typeof edges)[number]) =>
    e.path.reduce((t, q, i) => (i ? t + Math.hypot(q[0] - e.path[i - 1][0], q[1] - e.path[i - 1][1]) : 0), 0);
  // Contract short edges between two branch nodes: thinning splits one crossing into several nodes.
  const root = nodes.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  const d0 = degree(kept);
  const reach = median(widths);
  for (const e of kept)
    if ((d0[e.a] >= 3 || d0[e.b] >= 3) && euclid(e) < reach) root[find(e.a)] = find(e.b);
  const real = kept.filter((e) => find(e.a) !== find(e.b) || euclid(e) >= reach);
  const d = new Array(nodes.length).fill(0);
  for (const e of real) {
    d[find(e.a)]++;
    d[find(e.b)]++;
  }
  const live = [...new Set(real.flatMap((e) => [find(e.a), find(e.b)]))];
  // Components over the contracted graph.
  const comp = new Map(live.map((i) => [i, i]));
  const cf = (i: number): number => (comp.get(i) === i ? i : (comp.set(i, cf(comp.get(i)!)), comp.get(i)!));
  for (const e of real) comp.set(cf(find(e.a)), cf(find(e.b)));
  const comps = new Set(live.map(cf)).size;
  return {
    ends: live.filter((i) => d[i] === 1).length,
    junctions: live.filter((i) => d[i] >= 3).length,
    cycles: real.length - live.length + comps,
    length: kept.reduce((t, e) => t + euclid(e), 0),
    widths,
  };
}
