/**
 * Polygon boolean resolution, adaptive simplification, Delaunay-improved
 * triangulation, convex quad merging, and spanning-tree hinge decomposition
 * for Origami SVG.
 *
 * Pure and synchronous (no DOM), so it runs in workers, SSR, and tests.
 */
import earcut from "earcut";
import {
  ClipType,
  EndType,
  FillRule,
  JoinType,
  PolyPathD,
  PolyTreeD,
  booleanOpDWithPolyTree,
  differenceD,
  inflatePathsD,
  polyTreeToPathsD,
  trimCollinearD,
  unionD,
  type PathD,
  type PathsD,
} from "clipper2-ts";
import type { Joint, Point } from "./geometry";
import type { Strip } from "./strip";

export type PaintLayer = {
  /** Closed rings in user space (for filled layers). */
  rings: Point[][];
  evenodd: boolean;
  color?: string;
};

export type PolygonRegion = {
  outer: Point[];
  holes: Point[][];
  color?: string;
};

export type MeshOptions = {
  /** Maximum panel budget before simplifying contours (default 180). */
  maxPanels: number;
};

export type MeshResult = {
  strips: Strip[];
  holes: number;
  panels: number;
  points: number;
  simplified: boolean;
  originalPanels?: number;
};

const CLIP_PRECISION = 3;
export const NORM_SIZE = 1000;

const fromPathD = (path: PathD): Point[] => path.map(({ x, y }) => [x, y]);

export const ringSignedArea = (ring: Point[]): number => {
  let sum = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
};

/**
 * Convert open or closed SVG subpaths into filled stroke outline rings using
 * Clipper2's exact polygon offsetting. Runs in local element coordinates so
 * anisotropic transforms stretch stroke width accurately.
 */
export function strokeToRings(
  subpaths: { points: Point[]; closed: boolean }[],
  width: number,
  linecap: "butt" | "round" | "square",
  linejoin: "miter" | "round" | "bevel",
  miterlimit: number,
  tolerance: number,
): Point[][] {
  const delta = width / 2;
  if (!(delta > 0) || !subpaths.length) return [];

  const joinType =
    linejoin === "round"
      ? JoinType.Round
      : linejoin === "bevel"
        ? JoinType.Bevel
        : JoinType.Miter;
  const openEndType =
    linecap === "round"
      ? EndType.Round
      : linecap === "square"
        ? EndType.Square
        : EndType.Butt;

  // Normalize locally around the stroked geometry so Clipper2 precision stays
  // accurate regardless of whether coordinates are 0.01 or 100000.
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const sp of subpaths) {
    for (const [x, y] of sp.points) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minX)) return [];
  const span = Math.max(maxX - minX, maxY - minY, width, 1e-6);
  const scale = NORM_SIZE / span;
  const toNorm = ([x, y]: Point) => ({
    x: (x - minX) * scale,
    y: (y - minY) * scale,
  });
  const fromNorm = (p: { x: number; y: number }): Point => [
    minX + p.x / scale,
    minY + p.y / scale,
  ];

  const normDelta = delta * scale;
  const normArcTol = Math.max(0.05, Math.min(normDelta * 0.25, tolerance * scale));
  const closedPaths: PathsD = [];
  const openPaths: PathsD = [];

  for (const sp of subpaths) {
    const cleaned: Point[] = [];
    for (const pt of sp.points) {
      const prev = cleaned.at(-1);
      if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > span * 1e-7) {
        cleaned.push(pt);
      }
    }
    if (sp.closed && cleaned.length > 1) {
      const first = cleaned[0];
      const last = cleaned.at(-1)!;
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= span * 1e-7) {
        cleaned.pop();
      }
    }
    if (cleaned.length === 1) {
      // Zero-length subpath: round or square caps still render a dot/square.
      if (linecap === "round" || linecap === "square") {
        const p = toNorm(cleaned[0]);
        openPaths.push([p, { x: p.x + 1e-4, y: p.y }]);
      }
      continue;
    }
    if (cleaned.length < 2) continue;
    const path = cleaned.map(toNorm);
    if (sp.closed && cleaned.length >= 3) closedPaths.push(path);
    else openPaths.push(path);
  }

  const out: PathsD = [];
  const limit = Number.isFinite(miterlimit) && miterlimit >= 1 ? miterlimit : 4;
  if (closedPaths.length) {
    const res = inflatePathsD(
      closedPaths,
      normDelta,
      joinType,
      EndType.Joined,
      limit,
      CLIP_PRECISION,
      normArcTol,
    );
    out.push(...res);
  }
  if (openPaths.length) {
    const res = inflatePathsD(
      openPaths,
      normDelta,
      joinType,
      openEndType,
      limit,
      CLIP_PRECISION,
      normArcTol,
    );
    out.push(...res);
  }
  if (!out.length) return [];

  // Union all stroke pieces cleanly so self-overlapping strokes merge.
  const merged = unionD(out, FillRule.NonZero, CLIP_PRECISION);
  return merged
    .map((p) => p.map(fromNorm))
    .filter((ring) => ring.length >= 3);
}

type BBox = [number, number, number, number];
function pathsBBox(paths: PathsD): BBox {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of paths) {
    for (const { x, y } of p) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  return [x0, y0, x1, y1];
}
const boxesOverlap = (a: BBox, b: BBox) =>
  a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

function extractRegionsFromTree(
  node: PolyPathD,
  color: string | undefined,
  out: PolygonRegion[],
) {
  for (let i = 0; i < node.count; i++) {
    const child = node.child(i);
    const poly = child.poly;
    if (!poly || poly.length < 3) {
      extractRegionsFromTree(child, color, out);
      continue;
    }
    if (!child.isHole) {
      const outer = cleanRing(fromPathD(poly));
      const holes: Point[][] = [];
      for (let j = 0; j < child.count; j++) {
        const holeNode = child.child(j);
        const hp = holeNode.poly;
        if (hp && hp.length >= 3) {
          const cleanedHole = cleanRing(fromPathD(hp));
          if (cleanedHole.length >= 3 && Math.abs(ringSignedArea(cleanedHole)) > 1e-4) {
            holes.push(cleanedHole);
          }
        }
        // Islands nested inside a hole become their own outer regions.
        extractRegionsFromTree(holeNode, color, out);
      }
      if (outer.length >= 3 && Math.abs(ringSignedArea(outer)) > 1e-4) {
        out.push({ outer, holes, color });
      }
    } else {
      extractRegionsFromTree(child, color, out);
    }
  }
}

function cleanRing(ring: Point[], minEdge = 1e-2): Point[] {
  if (ring.length < 3) return [];
  const minSq = minEdge * minEdge;
  const dedup: PathD = [];
  for (const [x, y] of ring) {
    const prev = dedup.at(-1);
    if (!prev || (x - prev.x) * (x - prev.x) + (y - prev.y) * (y - prev.y) > minSq) {
      dedup.push({ x, y });
    }
  }
  while (dedup.length > 2) {
    const first = dedup[0];
    const last = dedup.at(-1)!;
    if ((first.x - last.x) ** 2 + (first.y - last.y) ** 2 <= minSq) dedup.pop();
    else break;
  }
  if (dedup.length < 3) return [];
  const trimmed = trimCollinearD(dedup, CLIP_PRECISION, false);
  return trimmed.length >= 3 ? fromPathD(trimmed) : [];
}

/**
 * Resolve fill rules (nonzero / evenodd) per layer, remove occluded overlap in
 * painter's order so the panel union is disjoint and equals the SVG silhouette,
 * and return normalized PolygonRegions in [0..NORM_SIZE] coordinates plus the
 * inverse transform metadata.
 */
export function resolveLayers(
  layers: PaintLayer[],
  clipBox?: BBox,
): {
  regions: PolygonRegion[];
  bbox: BBox;
  scale: number;
} {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const layer of layers) {
    for (const ring of layer.rings) {
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (!Number.isFinite(minX)) {
    return { regions: [], bbox: [0, 0, 0, 0], scale: 1 };
  }
  const span = Math.max(maxX - minX, maxY - minY, 1e-6);
  const scale = NORM_SIZE / span;
  const toNorm = (ring: Point[]): PathD =>
    ring.map(([x, y]) => ({
      x: (x - minX) * scale,
      y: (y - minY) * scale,
    }));

  // 1. Resolve each layer's own fill rule into simple non-self-intersecting paths.
  type Resolved = { paths: PathsD; bbox: BBox; color?: string };
  const resolved: Resolved[] = [];
  for (const layer of layers) {
    const subject: PathsD = [];
    for (const ring of layer.rings) {
      if (ring.length >= 3) subject.push(toNorm(ring));
    }
    if (!subject.length) continue;
    const tree = new PolyTreeD();
    booleanOpDWithPolyTree(
      ClipType.Union,
      subject,
      null,
      tree,
      layer.evenodd ? FillRule.EvenOdd : FillRule.NonZero,
      CLIP_PRECISION,
    );
    let paths = polyTreeToPathsD(tree);
    if (!paths.length) continue;

    // Optional viewport slice clip.
    if (clipBox) {
      const [cx0, cy0, cx1, cy1] = clipBox;
      const clipRect: PathsD = [
        [
          { x: (cx0 - minX) * scale, y: (cy0 - minY) * scale },
          { x: (cx1 - minX) * scale, y: (cy0 - minY) * scale },
          { x: (cx1 - minX) * scale, y: (cy1 - minY) * scale },
          { x: (cx0 - minX) * scale, y: (cy1 - minY) * scale },
        ],
      ];
      const clipped = new PolyTreeD();
      booleanOpDWithPolyTree(
        ClipType.Intersection,
        paths,
        clipRect,
        clipped,
        FillRule.NonZero,
        CLIP_PRECISION,
      );
      paths = polyTreeToPathsD(clipped);
      if (!paths.length) continue;
    }

    // Merge consecutive layers that have the exact same colour so overlapping
    // same-colour shapes become one clean connected polygon without seams.
    const prev = resolved.at(-1);
    if (prev && prev.color === layer.color) {
      const merged = unionD([...prev.paths, ...paths], FillRule.NonZero, CLIP_PRECISION);
      prev.paths = merged;
      prev.bbox = pathsBBox(merged);
    } else {
      resolved.push({ paths, bbox: pathsBBox(paths), color: layer.color });
    }
  }

  if (!resolved.length) {
    return { regions: [], bbox: [minX, minY, maxX, maxY], scale };
  }

  // 2. Painter's order occlusion removal: subtract upper layers from lower ones
  // so no two panels overlap in the final unfolded silhouette.
  const visible: Resolved[] = [];
  for (let i = resolved.length - 1; i >= 0; i--) {
    const cur = resolved[i];
    const overlappingClip: PathsD = [];
    for (const upper of visible) {
      if (boxesOverlap(cur.bbox, upper.bbox)) {
        overlappingClip.push(...upper.paths);
      }
    }
    const kept = overlappingClip.length
      ? differenceD(cur.paths, overlappingClip, FillRule.NonZero, CLIP_PRECISION)
      : cur.paths;
    if (kept.length) {
      visible.push({ paths: kept, bbox: pathsBBox(kept), color: cur.color });
    }
  }
  visible.reverse();

  // 3. Extract clean outer + holes PolyTrees for each visible layer.
  const regions: PolygonRegion[] = [];
  for (const layer of visible) {
    const tree = new PolyTreeD();
    booleanOpDWithPolyTree(
      ClipType.Union,
      layer.paths,
      null,
      tree,
      FillRule.NonZero,
      CLIP_PRECISION,
    );
    extractRegionsFromTree(tree, layer.color, regions);
  }

  return { regions, bbox: [minX, minY, maxX, maxY], scale };
}

/**
 * Visvalingam-Whyatt simplification for a closed ring, preserving at least
 * `minPoints` vertices. Removes vertices in order of smallest triangle area
 * until the target count is reached (minimizing silhouette area loss / IoU),
 * or until the next one would change the area by more than `maxArea`.
 */
export function simplifyRingVW(ring: Point[], targetCount: number, maxArea = Infinity): Point[] {
  const n = ring.length;
  const minKeep = Math.max(3, targetCount);
  if (n <= minKeep) return ring;

  // Doubly-linked circular list of active vertex indices.
  const prev = new Int32Array(n);
  const next = new Int32Array(n);
  const alive = new Uint8Array(n).fill(1);
  const effArea = new Float64Array(n);

  const triArea = (i: number) => {
    const a = ring[prev[i]];
    const b = ring[i];
    const c = ring[next[i]];
    return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
  };

  for (let i = 0; i < n; i++) {
    prev[i] = (i - 1 + n) % n;
    next[i] = (i + 1) % n;
  }
  for (let i = 0; i < n; i++) effArea[i] = triArea(i);

  // Min-heap of [area, vertexIndex] pairs (lazy deletion on stale entries).
  const heapArea: number[] = [];
  const heapIdx: number[] = [];
  const push = (a: number, idx: number) => {
    let pos = heapArea.length;
    heapArea.push(a);
    heapIdx.push(idx);
    while (pos > 0) {
      const p = (pos - 1) >> 1;
      if (heapArea[p] <= heapArea[pos]) break;
      [heapArea[p], heapArea[pos]] = [heapArea[pos], heapArea[p]];
      [heapIdx[p], heapIdx[pos]] = [heapIdx[pos], heapIdx[p]];
      pos = p;
    }
  };
  const pop = (): [number, number] => {
    const a = heapArea[0];
    const idx = heapIdx[0];
    const lastA = heapArea.pop()!;
    const lastI = heapIdx.pop()!;
    if (heapArea.length) {
      heapArea[0] = lastA;
      heapIdx[0] = lastI;
      let pos = 0;
      const len = heapArea.length;
      for (;;) {
        const l = pos * 2 + 1;
        const r = l + 1;
        let s = pos;
        if (l < len && heapArea[l] < heapArea[s]) s = l;
        if (r < len && heapArea[r] < heapArea[s]) s = r;
        if (s === pos) break;
        [heapArea[pos], heapArea[s]] = [heapArea[s], heapArea[pos]];
        [heapIdx[pos], heapIdx[s]] = [heapIdx[s], heapIdx[pos]];
        pos = s;
      }
    }
    return [a, idx];
  };

  for (let i = 0; i < n; i++) push(effArea[i], i);

  let remaining = n;
  let maxRemoved = 0;
  while (remaining > minKeep && heapArea.length) {
    const [a, idx] = pop();
    if (!alive[idx] || a !== effArea[idx]) continue;
    if (a > maxArea) break;
    alive[idx] = 0;
    remaining--;
    if (a > maxRemoved) maxRemoved = a;

    const p = prev[idx];
    const q = next[idx];
    next[p] = q;
    prev[q] = p;

    if (remaining > minKeep) {
      const ap = Math.max(triArea(p), maxRemoved);
      effArea[p] = ap;
      push(ap, p);
      const aq = Math.max(triArea(q), maxRemoved);
      effArea[q] = aq;
      push(aq, q);
    }
  }

  const out: Point[] = [];
  for (let i = 0; i < n; i++) if (alive[i]) out.push(ring[i]);
  return out;
}

/** Range of area one removed vertex may change, in normalized units. */
const MIN_CHANGE = 0.02;
const MAX_CHANGE = 5000;
/** Outlines smaller than this many allowed changes are left out. */
const SCRAP = 4;
/** Regions thinner than this on average are too thin to see. */
const SLIVER = NORM_SIZE * 0.002;

/** Whether a region is only the trace left where two outlines nearly agree. */
function isSliver(region: PolygonRegion, area: number): boolean {
  const size = Math.abs(ringSignedArea(region.outer));
  if (size < area) return true;
  let around = 0;
  region.outer.forEach(([x, y], i) => {
    const [u, v] = region.outer[(i + 1) % region.outer.length];
    around += Math.hypot(u - x, v - y);
  });
  // Twice the area over the outline is the mean width of a long thin shape.
  return (2 * size) / around < SLIVER;
}

/**
 * Simplify each layer on its own, before what lies under another is cut away.
 * The cut then follows the simplified outlines, so neighbouring colours still
 * meet, and a scrap too small to keep shows the layer below instead of a hole.
 * `area` is the largest change allowed per vertex, in normalized units.
 */
function simplifyLayers(layers: PaintLayer[], area: number, scale: number): PaintLayer[] {
  const limit = area / (scale * scale);
  const out: PaintLayer[] = [];
  for (const layer of layers) {
    const rings = layer.rings
      .filter((ring) => Math.abs(ringSignedArea(ring)) > limit * SCRAP)
      .map((ring) => simplifyRingVW(ring, 3, limit));
    if (rings.length) out.push({ ...layer, rings });
  }
  return out;
}

const cross2 = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** Positive when `d` lies strictly inside the circumcircle of CCW triangle (a, b, c). */
function inCircumcircle(a: Point, b: Point, c: Point, d: Point): boolean {
  const ax = a[0] - d[0],
    ay = a[1] - d[1];
  const bx = b[0] - d[0],
    by = b[1] - d[1];
  const cx = c[0] - d[0],
    cy = c[1] - d[1];
  const det =
    (ax * ax + ay * ay) * (bx * cy - by * cx) -
    (bx * bx + by * by) * (ax * cy - ay * cx) +
    (cx * cx + cy * cy) * (ax * by - ay * bx);
  const scale = (ax * ax + ay * ay + bx * bx + by * by + cx * cx + cy * cy) ** 2;
  return det > scale * 1e-9;
}

type Tri = [number, number, number];

/**
 * Triangulate one polygon-with-holes via earcut, improve triangle shapes with
 * Lawson Delaunay interior edge flips, merge adjacent triangles into convex
 * quads (Hertel-Mehlhorn), and build a hinged spanning tree per connected
 * component.
 */
function decomposeRegion(region: PolygonRegion): Strip[] {
  const verts: Point[] = [];
  const coords: number[] = [];
  const holeIndices: number[] = [];

  for (const pt of region.outer) {
    verts.push(pt);
    coords.push(pt[0], pt[1]);
  }
  for (const hole of region.holes) {
    if (hole.length < 3) continue;
    holeIndices.push(verts.length);
    for (const pt of hole) {
      verts.push(pt);
      coords.push(pt[0], pt[1]);
    }
  }

  const indices = earcut(coords, holeIndices.length ? holeIndices : undefined, 2);
  if (indices.length < 3) return [];

  const tris: Tri[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    const area2 = cross2(verts[a], verts[b], verts[c]);
    if (Math.abs(area2) <= 1e-5) continue;
    // Normalize every triangle to positive cross2 (CCW in standard coords, CW in y-down).
    tris.push(area2 > 0 ? [a, b, c] : [a, c, b]);
  }
  if (!tris.length) return [];

  // Ensure a single-triangle shape still has at least one real hinge crease.
  if (tris.length === 1) {
    const [a, b, c] = tris[0];
    const edges: [number, number, number][] = [
      [a, b, c],
      [b, c, a],
      [c, a, b],
    ];
    let best = edges[0];
    let bestLen = -1;
    for (const e of edges) {
      const len = Math.hypot(
        verts[e[1]][0] - verts[e[0]][0],
        verts[e[1]][1] - verts[e[0]][1],
      );
      if (len > bestLen) {
        bestLen = len;
        best = e;
      }
    }
    const [u, v, opp] = best;
    const midIdx = verts.length;
    verts.push([(verts[u][0] + verts[v][0]) / 2, (verts[u][1] + verts[v][1]) / 2]);
    tris.length = 0;
    tris.push([u, midIdx, opp], [midIdx, v, opp]);
  }

  // Lawson Delaunay edge flips on interior shared edges to replace skinny fans
  // with well-balanced origami facets while keeping exact boundary coverage.
  const nVerts = verts.length;
  const edgeKey = (u: number, v: number) => u * nVerts + v;
  const halfEdgeOwner = new Map<number, number>();
  const registerTri = (ti: number) => {
    const [a, b, c] = tris[ti];
    halfEdgeOwner.set(edgeKey(a, b), ti);
    halfEdgeOwner.set(edgeKey(b, c), ti);
    halfEdgeOwner.set(edgeKey(c, a), ti);
  };
  const unregisterTri = (ti: number) => {
    const [a, b, c] = tris[ti];
    halfEdgeOwner.delete(edgeKey(a, b));
    halfEdgeOwner.delete(edgeKey(b, c));
    halfEdgeOwner.delete(edgeKey(c, a));
  };
  for (let i = 0; i < tris.length; i++) registerTri(i);

  const maxFlips = tris.length * 4;
  let flips = 0;
  let changed = true;
  while (changed && flips < maxFlips) {
    changed = false;
    for (let t1 = 0; t1 < tris.length && flips < maxFlips; t1++) {
      const tri1 = tris[t1];
      for (let e = 0; e < 3; e++) {
        const u = tri1[e];
        const v = tri1[(e + 1) % 3];
        const a = tri1[(e + 2) % 3];
        const t2 = halfEdgeOwner.get(edgeKey(v, u));
        if (t2 === undefined || t2 <= t1) continue;
        const tri2 = tris[t2];
        const b = tri2[0] !== u && tri2[0] !== v ? tri2[0] : tri2[1] !== u && tri2[1] !== v ? tri2[1] : tri2[2];
        // Quad (a, u, b, v) must be strictly convex to allow flipping (u, v) -> (a, b).
        const pa = verts[a],
          pu = verts[u],
          pb = verts[b],
          pv = verts[v];
        const c1 = cross2(pa, pu, pb);
        const c2 = cross2(pu, pb, pv);
        const c3 = cross2(pb, pv, pa);
        const c4 = cross2(pv, pa, pu);
        if (c1 <= 1e-4 || c2 <= 1e-4 || c3 <= 1e-4 || c4 <= 1e-4) continue;
        if (!inCircumcircle(pa, pu, pv, pb)) continue;

        unregisterTri(t1);
        unregisterTri(t2);
        tris[t1] = [a, u, b];
        tris[t2] = [a, b, v];
        registerTri(t1);
        registerTri(t2);
        flips++;
        changed = true;
        break;
      }
    }
  }

  // Merge pairs of adjacent triangles into strictly convex quads (max 4 vertices
  // per panel) to cut panel count ~50% while keeping crisp origami facets and
  // never collapsing a 2-triangle shape to 1 uncreased panel.
  type MergeCandidate = {
    t1: number;
    t2: number;
    quad: number[];
    score: number;
  };
  const candidates: MergeCandidate[] = [];
  for (let t1 = 0; t1 < tris.length; t1++) {
    const tri1 = tris[t1];
    for (let e = 0; e < 3; e++) {
      const u = tri1[e];
      const v = tri1[(e + 1) % 3];
      const a = tri1[(e + 2) % 3];
      const t2 = halfEdgeOwner.get(edgeKey(v, u));
      if (t2 === undefined || t2 <= t1) continue;
      const tri2 = tris[t2];
      const b = tri2[0] !== u && tri2[0] !== v ? tri2[0] : tri2[1] !== u && tri2[1] !== v ? tri2[1] : tri2[2];
      const quad = [a, u, b, v];
      const pa = verts[a],
        pu = verts[u],
        pb = verts[b],
        pv = verts[v];
      // Require strictly convex quad with comfortable interior angles (< 172 deg).
      let ok = true;
      for (let k = 0; k < 4; k++) {
        const p0 = verts[quad[k]];
        const p1 = verts[quad[(k + 1) % 4]];
        const p2 = verts[quad[(k + 2) % 4]];
        const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
        const sin = cross2(p0, p1, p2) / (l1 * l2 || 1);
        if (sin < 0.08) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      // Prefer merging across longer shared interior diagonals (removes thin pairs first).
      const sharedLen = Math.hypot(pu[0] - pv[0], pu[1] - pv[1]);
      const perim =
        Math.hypot(pa[0] - pu[0], pa[1] - pu[1]) +
        Math.hypot(pu[0] - pb[0], pu[1] - pb[1]) +
        Math.hypot(pb[0] - pv[0], pb[1] - pv[1]) +
        Math.hypot(pv[0] - pa[0], pv[1] - pa[1]);
      candidates.push({ t1, t2, quad, score: sharedLen / (perim || 1) });
    }
  }
  candidates.sort((x, y) => y.score - x.score);

  const merged = new Uint8Array(tris.length);
  const panels: number[][] = [];
  let panelCount = tris.length;
  for (const c of candidates) {
    if (panelCount <= 2) break;
    if (merged[c.t1] || merged[c.t2]) continue;
    merged[c.t1] = 1;
    merged[c.t2] = 1;
    panels.push(c.quad);
    panelCount--;
  }
  for (let i = 0; i < tris.length; i++) {
    if (!merged[i]) panels.push([...tris[i]]);
  }

  return buildTrees(panels, verts, region.color);
}

/**
 * Connect convex panels along shared edges into spanning trees (one per
 * connected component), choosing a central root and favouring long hinge edges
 * with balanced tree depth.
 */
function buildTrees(
  panels: number[][],
  verts: Point[],
  color: string | undefined,
): Strip[] {
  const n = panels.length;
  if (!n) return [];

  // Build dual adjacency list keyed by undirected vertex-index pair.
  type Adj = { to: number; u: number; v: number; len: number };
  const adj: Adj[][] = Array.from({ length: n }, () => []);
  const edgeToPanel = new Map<string, { panel: number; u: number; v: number }>();

  for (let i = 0; i < n; i++) {
    const p = panels[i];
    for (let k = 0; k < p.length; k++) {
      const u = p[k];
      const v = p[(k + 1) % p.length];
      const key = u < v ? `${u},${v}` : `${v},${u}`;
      const other = edgeToPanel.get(key);
      if (other !== undefined && other.panel !== i) {
        const len = Math.hypot(
          verts[u][0] - verts[v][0],
          verts[u][1] - verts[v][1],
        );
        adj[i].push({ to: other.panel, u, v, len });
        adj[other.panel].push({ to: i, u, v, len });
      } else {
        edgeToPanel.set(key, { panel: i, u, v });
      }
    }
  }

  const centroids: Point[] = panels.map((p) => [
    p.reduce((s, vi) => s + verts[vi][0], 0) / p.length,
    p.reduce((s, vi) => s + verts[vi][1], 0) / p.length,
  ]);
  const areas: number[] = panels.map((p) =>
    Math.abs(ringSignedArea(p.map((vi) => verts[vi]))),
  );

  // Split into connected components of the dual graph.
  const visited = new Uint8Array(n);
  const strips: Strip[] = [];

  for (let start = 0; start < n; start++) {
    if (visited[start]) continue;
    const comp: number[] = [];
    const queue = [start];
    visited[start] = 1;
    for (let q = 0; q < queue.length; q++) {
      const u = queue[q];
      comp.push(u);
      for (const e of adj[u]) {
        if (!visited[e.to]) {
          visited[e.to] = 1;
          queue.push(e.to);
        }
      }
    }

    // Pick root panel closest to the component's area-weighted centroid.
    let totalA = 0,
      cx = 0,
      cy = 0;
    for (const id of comp) {
      totalA += areas[id];
      cx += centroids[id][0] * areas[id];
      cy += centroids[id][1] * areas[id];
    }
    cx /= totalA || 1;
    cy /= totalA || 1;
    let root = comp[0];
    let bestScore = Infinity;
    for (const id of comp) {
      const d = Math.hypot(centroids[id][0] - cx, centroids[id][1] - cy);
      const score = d - Math.sqrt(areas[id]) * 0.2;
      if (score < bestScore) {
        bestScore = score;
        root = id;
      }
    }

    // Build spanning tree from root with Prim-style priority favouring long
    // shared edges and shallow depth (prevents overly deep zig-zag chains).
    const inTree = new Set<number>([root]);
    const depth = new Map<number, number>([[root, 0]]);
    const parentOf = new Map<number, number>([[root, -1]]);
    const creaseOf = new Map<number, Joint>([[root, [[0, 0], [0, 0]]]]);
    const order: number[] = [root];

    type Frontier = { from: number; to: number; u: number; v: number; score: number };
    const frontier: Frontier[] = [];
    const pushNeighbors = (from: number) => {
      const d = depth.get(from) ?? 0;
      for (const e of adj[from]) {
        if (inTree.has(e.to)) continue;
        frontier.push({
          from,
          to: e.to,
          u: e.u,
          v: e.v,
          score: e.len / (1 + 0.35 * d),
        });
      }
    };
    pushNeighbors(root);

    while (inTree.size < comp.length && frontier.length) {
      let bestIdx = -1;
      let bestVal = -Infinity;
      for (let i = 0; i < frontier.length; i++) {
        if (inTree.has(frontier[i].to)) continue;
        if (frontier[i].score > bestVal) {
          bestVal = frontier[i].score;
          bestIdx = i;
        }
      }
      if (bestIdx < 0) break;
      const pick = frontier.splice(bestIdx, 1)[0];
      if (inTree.has(pick.to)) continue;
      inTree.add(pick.to);
      depth.set(pick.to, (depth.get(pick.from) ?? 0) + 1);
      parentOf.set(pick.to, pick.from);
      creaseOf.set(pick.to, [
        [verts[pick.u][0], verts[pick.u][1]],
        [verts[pick.v][0], verts[pick.v][1]],
      ]);
      order.push(pick.to);
      pushNeighbors(pick.to);
    }

    // Remap global panel indices to local [0..order.length-1] in BFS/tree order.
    const localId = new Map<number, number>();
    order.forEach((gid, idx) => localId.set(gid, idx));
    const localPanels = order.map((gid) => panels[gid].map((vi): Point => [verts[vi][0], verts[vi][1]]));
    const localParents = order.map((gid) => {
      const p = parentOf.get(gid) ?? -1;
      return p < 0 ? -1 : localId.get(p)!;
    });
    const localCreases = order.map((gid) => creaseOf.get(gid)!);
    const localColors = color ? order.map(() => color) : undefined;

    strips.push({
      panels: localPanels,
      creases: localCreases,
      parents: localParents,
      ...(localColors ? { colors: localColors } : {}),
    });
  }

  return strips;
}

/**
 * Last resort when no allowed change meets the budget: thin every outline to
 * its share of the budget, then keep the largest regions that still fit.
 * Regions of similar size are taken spread out, so a field of dots loses some
 * everywhere instead of its last rows. Never empty when given a region.
 */
function fitRegions(regions: PolygonRegion[], maxPanels: number): PolygonRegion[] {
  const kept = regions
    .map((region, i) => ({
      region,
      size: Math.round(Math.log2(Math.abs(ringSignedArea(region.outer)) + 1e-9)),
      spread: (i * 0.6180339887) % 1,
    }))
    .sort((a, b) => b.size - a.size || a.spread - b.spread)
    .slice(0, maxPanels)
    .map(({ region }) => region);
  const points = kept.reduce(
    (sum, r) => sum + r.outer.length + r.holes.reduce((h, ring) => h + ring.length, 0),
    0,
  );
  const ratio = Math.min(1, (maxPanels * 1.35) / points);
  const thin = (ring: Point[], least: number) =>
    simplifyRingVW(ring, Math.max(least, Math.round(ring.length * ratio)));

  const out: PolygonRegion[] = [];
  let left = maxPanels;
  for (const region of kept) {
    if (!left) break;
    const next = {
      ...region,
      outer: thin(region.outer, 4),
      holes: region.holes.map((hole) => thin(hole, 3)),
    };
    const panels = decomposeRegion(next).reduce((sum, strip) => sum + strip.panels.length, 0);
    if (!panels || panels > left) continue;
    out.push(next);
    left -= panels;
  }
  // An outline of n points makes at most n - 2 panels, so this always fits.
  if (!out.length && kept.length) {
    out.push({ ...kept[0], outer: simplifyRingVW(kept[0].outer, maxPanels), holes: [] });
  }
  return out;
}

/**
 * Full pipeline from resolved PaintLayers to foldable panel-tree Strips
 * respecting `options.maxPanels` via Visvalingam-Whyatt simplification.
 */
export function buildMesh(
  layers: PaintLayer[],
  options: MeshOptions,
  clipBox?: BBox,
): MeshResult {
  const { regions: initial, scale } = resolveLayers(layers, clipBox);
  if (!initial.length) {
    return { strips: [], holes: 0, panels: 0, points: 0, simplified: false };
  }

  const countHoles = (regs: PolygonRegion[]) =>
    regs.reduce((sum, r) => sum + r.holes.length, 0);
  const countPoints = (regs: PolygonRegion[]) =>
    regs.reduce(
      (sum, r) => sum + r.outer.length + r.holes.reduce((h, r2) => h + r2.length, 0),
      0,
    );

  const decomposeAll = (regs: PolygonRegion[]) => {
    const strips: Strip[] = [];
    for (const r of regs) strips.push(...decomposeRegion(r));
    const panels = strips.reduce((sum, s) => sum + s.panels.length, 0);
    return { strips, panels };
  };

  let current = initial;
  const maxPanels = Math.max(8, Math.round(options.maxPanels));
  const initialPoints = countPoints(initial);
  let strips: Strip[] = [];
  let panels = 0;
  let simplified = false;
  let originalPanels: number | undefined;

  // Skip full triangulation + Delaunay flips on huge raw meshes before
  // Visvalingam-Whyatt simplification; estimate panel count from Euler's
  // triangulation formula (V + 2H - 2 triangles, ~0.65x after quad merging).
  const estTriangles = initialPoints + 2 * countHoles(initial) - 2 * initial.length;
  if (initialPoints > maxPanels * 3 && estTriangles > maxPanels * 1.5) {
    simplified = true;
    originalPanels = Math.max(maxPanels + 1, Math.round(estTriangles * 0.65));
    panels = originalPanels;
  } else {
    ({ strips, panels } = decomposeAll(current));
  }

  if (panels > maxPanels) {
    simplified = true;
    originalPanels ??= panels;
    // Panels fall as the allowed change grows: find the smallest that fits.
    let low = Math.log(MIN_CHANGE),
      high = Math.log(MAX_CHANGE);
    strips = [];
    for (let attempt = 0; attempt < 10; attempt++) {
      // Halfway with nothing that fits, nothing will: leave it to fitRegions.
      if (attempt === 5 && (!strips.length || panels > maxPanels)) break;
      const area = Math.exp(attempt ? (low + high) / 2 : high);
      const next = resolveLayers(simplifyLayers(layers, area, scale), clipBox).regions.filter(
        (r) => !isSliver(r, area),
      );
      const res = decomposeAll(next);
      const fits = res.panels <= maxPanels;
      if (res.strips.length && (fits || !strips.length || res.panels < panels)) {
        current = next;
        strips = res.strips;
        panels = res.panels;
      }
      if (!attempt) continue;
      if (fits) high = Math.log(area);
      else low = Math.log(area);
    }
    if (!strips.length || panels > maxPanels) {
      current = fitRegions(strips.length ? current : initial, maxPanels);
      ({ strips, panels } = decomposeAll(current));
    }
  }

  return {
    strips,
    holes: countHoles(current),
    panels,
    points: countPoints(current),
    simplified,
    originalPanels,
  };
}
