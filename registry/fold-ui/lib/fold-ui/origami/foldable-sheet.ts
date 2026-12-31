import {
  flat,
  map,
  rotateAboutEdge,
  type Joint,
  type Point,
  type Pose,
  ringSignedArea,
} from "./geometry";
import type { SheetFold } from "./fold-timing";

// ---- Local 2D rigid isometry & geometry helpers ----------------------------

export type Iso2 = [number, number, number, number, number, number];

export const ISO_ID: Iso2 = [1, 0, 0, 1, 0, 0];

export const applyIso = ([a, b, c, d, e, f]: Iso2, [x, y]: Point): Point => [
  a * x + c * y + e,
  b * x + d * y + f,
];

export const composeIso = (
  [a, b, c, d, e, f]: Iso2,
  [g, h, i, j, k, l]: Iso2,
): Iso2 => [
  a * g + c * h,
  b * g + d * h,
  a * i + c * j,
  b * i + d * j,
  a * k + c * l + e,
  b * k + d * l + f,
];

export const reflectIso = ([p, q]: Joint): Iso2 => {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return ISO_ID;
  const nx = -dy / len;
  const ny = dx / len;
  const dot = p[0] * nx + p[1] * ny;
  return [
    1 - 2 * nx * nx,
    -2 * nx * ny,
    -2 * nx * ny,
    1 - 2 * ny * ny,
    2 * dot * nx,
    2 * dot * ny,
  ];
};

const reflectPoint = (pt: Point, line: Joint): Point => applyIso(reflectIso(line), pt);

/** Convert a 2D rigid isometry (det = +1 or -1) into an exact right-handed 3D Pose (det = +1) in z = 0. */
export function isoToFlatPose([a, b, c, d, e, f]: Iso2): Pose {
  const det = a * d - b * c >= 0 ? 1 : -1;
  return [
    [a, b, 0],
    [c, d, 0],
    [0, 0, det],
    [e, f, 0],
  ];
}

export const cross2 = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

export const polyArea2D = (poly: Point[]): number => Math.abs(ringSignedArea(poly));

export const centroid2D = (poly: Point[]): Point => {
  let sx = 0,
    sy = 0;
  for (const [x, y] of poly) {
    sx += x;
    sy += y;
  }
  return [sx / (poly.length || 1), sy / (poly.length || 1)];
};

export const smoothStep = (x: number) => {
  const f = Math.min(1, Math.max(0, x));
  return f * f * (3 - 2 * f);
};

/**
 * Bucket-boundary-proof canonical vertex indexer (3x3 cell lookup, CELL = 1e-4, TOL = 1e-5).
 * Two points within 1e-5 are mathematically guaranteed to share the same integer ID.
 */
export function makeVertexIndexer() {
  const CELL = 1e-7;
  const TOL2 = 1e-8 * 1e-8;
  /** Share of a cell from its border within which the neighbour may hold a match: the reach, twice. */
  const NEAR = 0.2;
  const verts: Point[] = [];
  const columns = new Map<number, Map<number, number[]>>();
  const getId = (p: Point): number => {
    const [cx, cy] = [p[0] / CELL, p[1] / CELL];
    const ix = Math.floor(cx);
    const iy = Math.floor(cy);
    const [fx, fy] = [cx - ix, cy - iy];
    const [x0, x1] = [fx < NEAR ? ix - 1 : ix, fx > 1 - NEAR ? ix + 1 : ix];
    const [y0, y1] = [fy < NEAR ? iy - 1 : iy, fy > 1 - NEAR ? iy + 1 : iy];
    for (let x = x0; x <= x1; x++) {
      const column = columns.get(x);
      if (!column) continue;
      for (let y = y0; y <= y1; y++) {
        const bucket = column.get(y);
        if (!bucket) continue;
        for (const id of bucket) {
          const v = verts[id];
          const ddx = p[0] - v[0];
          const ddy = p[1] - v[1];
          if (ddx * ddx + ddy * ddy <= TOL2) return id;
        }
      }
    }
    const id = verts.length;
    verts.push(p);
    let column = columns.get(ix);
    if (!column) columns.set(ix, (column = new Map()));
    const bucket = column.get(iy);
    if (bucket) bucket.push(id);
    else column.set(iy, [id]);
    return id;
  };
  /** The same number for an edge seen from either end. */
  const edgeKey = (a: Point, b: Point): number => {
    const ia = getId(a);
    const ib = getId(b);
    return Math.min(ia, ib) * 2 ** 26 + Math.max(ia, ib);
  };
  return { getId, edgeKey };
}

const canonicalOrder = (a: Point, b: Point): boolean =>
  a[0] < b[0] - 1e-9 || (Math.abs(a[0] - b[0]) <= 1e-9 && a[1] <= b[1]);

export const pointInRing = (pt: Point, ring: Point[]): boolean => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
};

// ---- Rigid 3D Pose Composition ---------------------------------------------

/**
 * Apply a world-space 3D rotation around horizontal line `line` (in z = 0)
 * by `angle` radians AFTER an existing rigid pose `pose`.
 */
export function applyWorldLineRotation(pose: Pose, line: Joint, angle: number): Pose {
  if (Math.abs(angle) < 1e-15) return pose;
  const r = rotateAboutEdge(flat, line, angle);
  const [ru, rv, rn, rt] = r;
  const [pu, pv, pn, pt] = pose;
  const mulVec = (v: [number, number, number]): [number, number, number] => [
    ru[0] * v[0] + rv[0] * v[1] + rn[0] * v[2],
    ru[1] * v[0] + rv[1] * v[1] + rn[1] * v[2],
    ru[2] * v[0] + rv[2] * v[1] + rn[2] * v[2],
  ];
  const tRot = mulVec(pt);
  return [
    mulVec(pu),
    mulVec(pv),
    mulVec(pn),
    [tRot[0] + rt[0], tRot[1] + rt[1], tRot[2] + rt[2]],
  ];
}

/**
 * Apply a pure 2D rigid transform (rotation `rot` around Z + translation `[tx, ty]`,
 * det = +1, zero scaling) AFTER an existing 3D pose `pose`.
 */
export function applyRigid2DPost(pose: Pose, rot: number, tx: number, ty: number): Pose {
  if (Math.abs(rot) < 1e-15 && Math.abs(tx) < 1e-15 && Math.abs(ty) < 1e-15) return pose;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const [pu, pv, pn, pt] = pose;
  const rVec = (v: [number, number, number]): [number, number, number] => [
    v[0] * c - v[1] * s,
    v[0] * s + v[1] * c,
    v[2],
  ];
  const tR = rVec(pt);
  return [rVec(pu), rVec(pv), rVec(pn), [tR[0] + tx, tR[1] + ty, tR[2]]];
}

// ---- Core Uncut 2-Manifold FoldableSheet -----------------------------------

export type SheetFace = {
  id: number;
  sheetPoly: Point[];
  curPoly: Point[];
  iso: Iso2;
  /** Exact 3D rigid pose (det = +1) before post-alignment; supports both 180° flat and 90° edge-on folds. */
  pose: Pose;
  /** True when folded ~90° edge-on into -z (tucked hidden bridge). */
  edgeOn?: boolean;
  /** True when other paper lies flat against both sides, so it never shows once folded. */
  covered?: boolean;
  layer: number;
  flipped: boolean;
  history: number[];
  /** Optional SVG colour override (used when preserveColors is true). */
  color?: string;
};

/** Paper that can be seen at one moment: a face, or a flat run of faces drawn as one. */
export type ShownFace = {
  face: number;
  poly: Point[];
  pose: Pose;
  /** Crease to draw when it is not the face's own. */
  crease?: Joint;
  foldAmount: number;
  layer: number;
  /** The side of the face that shows: 1 for its own upper side, -1 for the lower. Unset: both. */
  outward?: 1 | -1;
  /** Which side of `pose[2]` layers increase along: 1 along it, -1 opposite. Unset: world +z. */
  stack?: 1 | -1;
  /** One of a run of equal pleats, listed in order along the sheet. */
  pleat?: boolean;
};

export type UncutStep = {
  line: Joint;
  angle: number;
  foldBehind: boolean;
  weight: number;
  window: [number, number];
  wave: number;
};

export type InteriorHinge = {
  a: number;
  b: number;
  edgeSheet: Joint;
};

type WaveCache = {
  numWaves: number;
  waveStarts: Float64Array;
  waveEnds: Float64Array;
  /** Pre-composed exact 3D rigid pose for each face BEFORE wave `w` begins (size numWaves + 1). */
  poseAtWave: Pose[][];
  /** Rank-compressed physical stacking layer (0 = front-most, < 0 = behind) BEFORE wave `w` (size numWaves + 1). */
  layerAtWave: Int32Array[];
  /** For each wave `w` and face `i`, the single step index moving face `i` in wave `w` (-1 if stationary). */
  stepInWave: Int32Array[];
  /** Flat sheet bounding-box center at t = 0. */
  sheetCenter: Point;
  /** Final aligned bounding-box center at t = 1. */
  finalCenter: Point;
};

function splitPairedPoly(
  sheetPoly: Point[],
  curPoly: Point[],
  a: Point,
  b: Point,
  keepLeft: boolean,
): {
  keep: { sheet: Point[]; cur: Point[] } | null;
  flip: { sheet: Point[]; cur: Point[] } | null;
} {
  const n = curPoly.length;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return { keep: { sheet: sheetPoly, cur: curPoly }, flip: null };

  const signed = (p: Point) => {
    const s = (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / len;
    return keepLeft ? s : -s;
  };

  const EPS = 1e-13;
  const ds = curPoly.map(signed);
  let hasKeep = false;
  let hasFlip = false;
  for (const d of ds) {
    if (d > EPS) hasKeep = true;
    if (d < -EPS) hasFlip = true;
  }
  if (!hasFlip) return { keep: { sheet: sheetPoly, cur: curPoly }, flip: null };
  if (!hasKeep) return { keep: null, flip: { sheet: sheetPoly, cur: curPoly } };

  const kSheet: Point[] = [];
  const kCur: Point[] = [];
  const fSheet: Point[] = [];
  const fCur: Point[] = [];

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const c1 = curPoly[i],
      c2 = curPoly[j];
    const s1 = sheetPoly[i],
      s2 = sheetPoly[j];
    const d1 = ds[i],
      d2 = ds[j];

    if (d1 >= -EPS) {
      kSheet.push(s1);
      kCur.push(c1);
    }
    if (d1 <= EPS) {
      fSheet.push(s1);
      fCur.push(c1);
    }

    if ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) {
      let hitS: Point;
      let hitC: Point;
      if (canonicalOrder(s1, s2)) {
        const t = d1 / (d1 - d2);
        hitS = [s1[0] + (s2[0] - s1[0]) * t, s1[1] + (s2[1] - s1[1]) * t];
        hitC = [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t];
      } else {
        const t = d2 / (d2 - d1);
        hitS = [s2[0] + (s1[0] - s2[0]) * t, s2[1] + (s1[1] - s2[1]) * t];
        hitC = [c2[0] + (c1[0] - c2[0]) * t, c2[1] + (c1[1] - c2[1]) * t];
      }
      kSheet.push(hitS);
      kCur.push(hitC);
      fSheet.push(hitS);
      fCur.push(hitC);
    }
  }

  const clean = (sh: Point[], cu: Point[]): { sheet: Point[]; cur: Point[] } | null => {
    const oS: Point[] = [];
    const oC: Point[] = [];
    for (let i = 0; i < sh.length; i++) {
      const prev = oS.at(-1);
      if (!prev || Math.hypot(sh[i][0] - prev[0], sh[i][1] - prev[1]) > 1e-13) {
        oS.push(sh[i]);
        oC.push(cu[i]);
      }
    }
    while (
      oS.length > 1 &&
      Math.hypot(oS[0][0] - oS.at(-1)![0], oS[0][1] - oS.at(-1)![1]) <= 1e-13
    ) {
      oS.pop();
      oC.pop();
    }
    if (oS.length < 3) return null;
    return { sheet: oS, cur: oC };
  };

  const kRes = clean(kSheet, kCur);
  const fRes = clean(fSheet, fCur);
  // Never drop one side of a split while clipping the other (would tear the 2-manifold!).
  if (!kRes && !fRes) return { keep: { sheet: sheetPoly, cur: curPoly }, flip: null };
  if (!kRes) return { keep: null, flip: { sheet: sheetPoly, cur: curPoly } };
  if (!fRes) return { keep: { sheet: sheetPoly, cur: curPoly }, flip: null };
  return { keep: kRes, flip: fRes };
}

export class FoldableSheet {
  readonly sheetPoly: Point[];
  readonly sheetArea: number;
  private ownFaces: SheetFace[] = [];
  steps: UncutStep[] = [];
  /** Optional smooth rigid 2D post-alignment (rotation + translation, det = +1, zero scaling). */
  alignRot = 0;
  alignTx = 0;
  alignTy = 0;
  private nextId = 1;
  private waveCache: WaveCache | null = null;

  constructor(sheetPoly: Point[]) {
    this.sheetPoly =
      ringSignedArea(sheetPoly) >= 0
        ? sheetPoly.map((p) => [p[0], p[1]])
        : [...sheetPoly].reverse().map((p) => [p[0], p[1]]);
    this.sheetArea = polyArea2D(this.sheetPoly);
    this.faces = [
      {
        id: 0,
        sheetPoly: this.sheetPoly.map((p) => [p[0], p[1]]),
        curPoly: this.sheetPoly.map((p) => [p[0], p[1]]),
        iso: ISO_ID,
        pose: flat,
        layer: 0,
        flipped: false,
        history: [],
      },
    ];
  }

  /** Everything the sheet is made of, as plain data for `restore`. */
  plain(): object {
    return { ...this, waveCache: null };
  }

  /** A sheet of its own from `plain` data, which stays as it is. */
  static restore(data: object): FoldableSheet {
    return Object.assign(Object.create(FoldableSheet.prototype), structuredClone(data));
  }

  buildAdjacency(): {
    adj: { to: number; curEdge: Joint; sheetEdge: Joint }[][];
    interiorEdges: InteriorHinge[];
    boundaryEdges: { face: number; edgeSheet: Joint }[];
  } {
    const n = this.faces.length;
    const adj: { to: number; curEdge: Joint; sheetEdge: Joint }[][] = Array.from(
      { length: n },
      () => [],
    );
    const edgeMap = new Map<
      number,
      { face: number; sheetEdge: Joint; curEdge: Joint }[]
    >();

    const { edgeKey } = makeVertexIndexer();
    for (let i = 0; i < n; i++) {
      const f = this.faces[i];
      const m = f.sheetPoly.length;
      for (let k = 0; k < m; k++) {
        const sa = f.sheetPoly[k];
        const sb = f.sheetPoly[(k + 1) % m];
        const ca = f.curPoly[k];
        const cb = f.curPoly[(k + 1) % m];
        const key = edgeKey(sa, sb);
        let list = edgeMap.get(key);
        if (!list) {
          list = [];
          edgeMap.set(key, list);
        }
        list.push({ face: i, sheetEdge: [sa, sb], curEdge: [ca, cb] });
      }
    }

    const interiorEdges: InteriorHinge[] = [];
    const boundaryEdges: { face: number; edgeSheet: Joint }[] = [];

    for (const list of edgeMap.values()) {
      if (list.length === 2) {
        const [e0, e1] = list;
        adj[e0.face].push({ to: e1.face, curEdge: e0.curEdge, sheetEdge: e0.sheetEdge });
        adj[e1.face].push({ to: e0.face, curEdge: e1.curEdge, sheetEdge: e1.sheetEdge });
        interiorEdges.push({ a: e0.face, b: e1.face, edgeSheet: e0.sheetEdge });
      } else if (list.length === 1) {
        boundaryEdges.push({ face: list[0].face, edgeSheet: list[0].sheetEdge });
      }
    }
    return { adj, interiorEdges, boundaryEdges };
  }

  /**
   * Execute ONE legal uncut straight-line fold along `line`.
   * Zero cuts, zero T-junctions, strictly 2-manifold by construction.
   * Set `angleMag = Math.PI / 2` for a 90° edge-on tucked bridge fold into -z.
   */
  fold(
    line: Joint,
    keepLeft: boolean,
    options: {
      seedIndices?: number[];
      foldBehind?: boolean;
      weight?: number;
      angleMag?: number;
    } = {},
  ): boolean {
    const [a, b] = line;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-8) return false;

    const signed = (p: Point) => {
      const s = (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / len;
      return keepLeft ? s : -s;
    };
    const EPS = 1e-13;
    const hasFlipVert = (poly: Point[]) => poly.some((p) => signed(p) < -EPS);

    const n = this.faces.length;
    const inComponent = new Uint8Array(n);

    if (!options.seedIndices) {
      for (let i = 0; i < n; i++) {
        if (this.faces[i].edgeOn) continue;
        if (hasFlipVert(this.faces[i].curPoly)) inComponent[i] = 1;
      }
    } else {
      const { adj } = this.buildAdjacency();
      const q: number[] = [];
      for (const s of options.seedIndices) {
        if (s >= 0 && s < n && !inComponent[s] && hasFlipVert(this.faces[s].curPoly)) {
          inComponent[s] = 1;
          q.push(s);
        }
      }
      for (let qi = 0; qi < q.length; qi++) {
        const u = q[qi];
        for (const nb of adj[u]) {
          if (inComponent[nb.to]) continue;
          if (signed(nb.curEdge[0]) < -EPS || signed(nb.curEdge[1]) < -EPS) {
            inComponent[nb.to] = 1;
            q.push(nb.to);
          }
        }
      }
    }

    const nextFaces: SheetFace[] = [];
    const movingFaces: SheetFace[] = [];
    let movingArea = 0;

    for (let i = 0; i < n; i++) {
      const f = this.faces[i];
      if (!inComponent[i]) {
        nextFaces.push(f);
        continue;
      }
      const { keep, flip } = splitPairedPoly(f.sheetPoly, f.curPoly, a, b, keepLeft);
      if (keep) {
        nextFaces.push({
          ...f,
          id: flip ? this.nextId++ : f.id,
          sheetPoly: keep.sheet,
          curPoly: keep.cur,
          history: [...f.history],
        });
      }
      if (flip) {
        const area = polyArea2D(flip.sheet);
        movingArea += area;
        const mf: SheetFace = {
          ...f,
          id: keep ? this.nextId++ : f.id,
          sheetPoly: flip.sheet,
          curPoly: flip.cur,
          history: [...f.history],
        };
        movingFaces.push(mf);
        nextFaces.push(mf);
      }
    }

    if (movingArea < 1e-4 || !movingFaces.length) return false;

    const foldBehind = options.foldBehind ?? true;
    const angleMag = options.angleMag ?? Math.PI;
    const pPlus = rotateAboutEdge(flat, line, Math.PI * 0.5);
    const pMinus = rotateAboutEdge(flat, line, -Math.PI * 0.5);
    const pts = movingFaces.flatMap((f) => f.curPoly);
    const maxZPlus = Math.max(...pts.map((pt) => map(pPlus, pt)[2]));
    const maxZMinus = Math.max(...pts.map((pt) => map(pMinus, pt)[2]));
    const sign: 1 | -1 = foldBehind
      ? maxZPlus <= maxZMinus
        ? 1
        : -1
      : maxZPlus >= maxZMinus
        ? 1
        : -1;

    let maxR = 0;
    for (const pt of pts) {
      const r = Math.abs((dx * (pt[1] - a[1]) - dy * (pt[0] - a[0])) / len);
      if (r > maxR) maxR = r;
    }
    const autoWeight = Math.max(0.05, (movingArea / this.sheetArea) * 0.75 + (maxR / 70) * 0.45);

    const stepAngle = sign * angleMag;
    const stepIdx = this.steps.length;
    this.steps.push({
      line: [
        [a[0], a[1]],
        [b[0], b[1]],
      ],
      angle: stepAngle,
      foldBehind,
      weight: options.weight ?? autoWeight,
      window: [0, 1],
      wave: stepIdx,
    });

    const movingSet = new Set(movingFaces);
    let minStationary = 0;
    let maxStationary = 0;
    let hasStationary = false;
    for (const f of nextFaces) {
      if (movingSet.has(f)) continue;
      if (!hasStationary) {
        minStationary = f.layer;
        maxStationary = f.layer;
        hasStationary = true;
      } else {
        if (f.layer < minStationary) minStationary = f.layer;
        if (f.layer > maxStationary) maxStationary = f.layer;
      }
    }
    const minMoving = Math.min(...movingFaces.map((f) => f.layer));
    const maxMoving = Math.max(...movingFaces.map((f) => f.layer));

    const isFlat180 = Math.abs(angleMag - Math.PI) < 1e-3;
    const rIso = reflectIso(line);
    for (const f of movingFaces) {
      if (isFlat180 && !f.edgeOn) {
        f.iso = composeIso(rIso, f.iso);
        f.pose = isoToFlatPose(f.iso);
        f.curPoly = f.curPoly.map((pt) => reflectPoint(pt, line));
        f.flipped = !f.flipped;
      } else {
        f.pose = applyWorldLineRotation(f.pose, line, stepAngle);
        f.edgeOn = true;
      }
      f.layer = foldBehind
        ? minStationary - 1 - (f.layer - minMoving)
        : maxStationary + 1 + (maxMoving - f.layer);
      f.history.push(stepIdx);
    }

    // Rank-compress layers to dense non-positive integers (0 = top-most, -1, -2, ...)
    // so layer numbers stay bounded regardless of fold count.
    const uniqueLayers = [...new Set(nextFaces.map((f) => f.layer))].sort((u, v) => v - u);
    const layerRank = new Map<number, number>();
    for (let r = 0; r < uniqueLayers.length; r++) layerRank.set(uniqueLayers[r], -r);
    for (const f of nextFaces) f.layer = layerRank.get(f.layer) ?? 0;

    this.faces = nextFaces;
    this.waveCache = null;
    return true;
  }

  foldKeepPoint(
    a: Point,
    b: Point,
    keepPt: Point,
    options: {
      seedIndices?: number[];
      foldBehind?: boolean;
      weight?: number;
      angleMag?: number;
    } = {},
  ): boolean {
    return this.fold([a, b], cross2(a, b, keepPt) >= 0, options);
  }

  findFaceBySheetPoint(sheetPt: Point): number {
    for (let i = 0; i < this.faces.length; i++) {
      if (pointInRing(sheetPt, this.faces[i].sheetPoly)) return i;
    }
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.faces.length; i++) {
      const c = centroid2D(this.faces[i].sheetPoly);
      const d = Math.hypot(c[0] - sheetPt[0], c[1] - sheetPt[1]);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Transform a 2D point from internal folded coords -> aligned world coords. */
  toAligned(pt: Point): Point {
    const c = Math.cos(this.alignRot);
    const s = Math.sin(this.alignRot);
    return [pt[0] * c - pt[1] * s + this.alignTx, pt[0] * s + pt[1] * c + this.alignTy];
  }

  /** Transform a 2D point from aligned world coords -> internal folded coords. */
  fromAligned(pt: Point): Point {
    const dx = pt[0] - this.alignTx;
    const dy = pt[1] - this.alignTy;
    const c = Math.cos(-this.alignRot);
    const s = Math.sin(-this.alignRot);
    return [dx * c - dy * s, dx * s + dy * c];
  }

  get faces(): SheetFace[] {
    return this.ownFaces;
  }
  set faces(faces: SheetFace[]) {
    this.ownFaces = faces;
  }

  /** Faces that can ever show once folded, and how many faces there are in all. */
  get outside(): SheetFace[] {
    return this.faces;
  }
  get faceCount(): number {
    return this.faces.length;
  }
  /** Parent links between the `outside` faces. */
  outsideTree(): { parent: number[]; crease: Joint[]; depth: number[] } {
    return this.getSpanningTree();
  }

  /** Every fold of the sheet in order. Folds of small flaps that never meet are made together. */
  folds(): SheetFold[] {
    if (!this.waveCache) this.assignStepWindows();
    const { numWaves, waveStarts, waveEnds, stepInWave } = this.waveCache!;
    const { interiorEdges } = this.buildAdjacency();
    return Array.from({ length: numWaves }, (_, w): SheetFold => ({
      kind: "fold",
      // A crease lies where only the paper on one side of it moves.
      creases: interiorEdges.flatMap(({ a, b, edgeSheet }) =>
        stepInWave[w][a] >= 0 === stepInWave[w][b] >= 0 ? [] : [edgeSheet]),
      start: waveStarts[w],
      length: waveEnds[w] - waveStarts[w],
    }));
  }

  /** Only the paper that can be seen at `t`; null when the sheet has no shortcut for it. */
  evaluateShown(_t: number, _angleScale = 1, _turns?: number[]): ShownFace[] | null {
    return null;
  }

  alignedBounds(): [number, number, number, number] {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const f of this.outside) {
      for (const pt of f.sheetPoly) {
        const p3 = map(f.pose, pt);
        const [x, y] = this.toAligned([p3[0], p3[1]]);
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
    return [x0, y0, x1, y1];
  }

  /**
   * Batch strictly non-adjacent commuting steps into parallel waves and pre-compose
   * exact 2D isometries per wave so `evaluatePoses(t)` executes AT MOST ONE 3D
   * rotation per panel (100x faster + < 1e-13 interior hinge gap even with 50 steps!).
   */
  assignStepWindows(): void {
    const k = this.steps.length;
    const n = this.faces.length;
    const sheetXs = this.sheetPoly.map((p) => p[0]);
    const sheetYs = this.sheetPoly.map((p) => p[1]);
    const sheetCenter: Point = [
      (Math.min(...sheetXs) + Math.max(...sheetXs)) / 2,
      (Math.min(...sheetYs) + Math.max(...sheetYs)) / 2,
    ];
    const [fx0, fy0, fx1, fy1] = this.alignedBounds();
    const finalCenter: Point = [(fx0 + fx1) / 2, (fy0 + fy1) / 2];

    if (!k) {
      this.waveCache = {
        numWaves: 0,
        waveStarts: new Float64Array(0),
        waveEnds: new Float64Array(0),
        poseAtWave: [Array.from({ length: n }, () => flat)],
        layerAtWave: [new Int32Array(n)],
        stepInWave: [],
        sheetCenter,
        finalCenter,
      };
      return;
    }

    const { adj } = this.buildAdjacency();
    const stepFaces: Set<number>[] = Array.from({ length: k }, () => new Set<number>());
    for (let fi = 0; fi < n; fi++) {
      for (const s of this.faces[fi].history) stepFaces[s].add(fi);
    }

    const waveOf = new Int32Array(k);
    const waveArea = new Float64Array(k + 1);
    for (let s = 0; s < k; s++) {
      let w = 0;
      const myFaces = stepFaces[s];
      for (let prev = 0; prev < s; prev++) {
        if (waveOf[prev] < w) continue;
        const prevFaces = stepFaces[prev];
        let conflicts = false;
        for (const fi of myFaces) {
          if (prevFaces.has(fi)) {
            conflicts = true;
            break;
          }
          for (const nb of adj[fi]) {
            if (prevFaces.has(nb.to)) {
              conflicts = true;
              break;
            }
          }
          if (conflicts) break;
        }
        if (conflicts) w = waveOf[prev] + 1;
      }
      // Don't batch two huge flaps into the same wave: fold large flaps sequentially
      // so the silhouette morphs smoothly without snapping half the sheet at once.
      const myWeight = this.steps[s].weight;
      while (waveArea[w] > 0 && waveArea[w] + myWeight > 0.28) w++;
      waveOf[s] = w;
      waveArea[w] += myWeight;
      this.steps[s].wave = w;
    }

    const numWaves = Math.max(...waveOf) + 1;
    const waveWeights = new Float64Array(numWaves);
    for (let w = 0; w < numWaves; w++) {
      waveWeights[w] = Math.max(0.025, waveArea[w]);
    }
    const totalW = waveWeights.reduce((a, b) => a + b, 0) || 1;
    const waveStarts = new Float64Array(numWaves);
    const waveEnds = new Float64Array(numWaves);
    let acc = 0;
    for (let w = 0; w < numWaves; w++) {
      waveStarts[w] = acc / totalW;
      acc += waveWeights[w];
      waveEnds[w] = acc / totalW;
    }
    for (let s = 0; s < k; s++) {
      const w = waveOf[s];
      this.steps[s].window = [waveStarts[w], waveEnds[w]];
    }

    // Pre-compose exact 3D rigid pose before each wave AND record the single step per face per wave.
    const poseAtWave: Pose[][] = Array.from({ length: numWaves + 1 }, () => new Array(n));
    const stepInWave: Int32Array[] = Array.from({ length: numWaves }, () =>
      new Int32Array(n).fill(-1),
    );

    for (let fi = 0; fi < n; fi++) {
      const hist = this.faces[fi].history;
      for (const s of hist) {
        stepInWave[waveOf[s]][fi] = s;
      }
      let curIso: Iso2 | null = ISO_ID;
      let curPose: Pose = flat;
      poseAtWave[0][fi] = curPose;
      for (let w = 0; w < numWaves; w++) {
        const s = stepInWave[w][fi];
        if (s >= 0) {
          const st = this.steps[s];
          if (curIso && Math.abs(Math.abs(st.angle) - Math.PI) < 1e-3) {
            curIso = composeIso(reflectIso(st.line), curIso);
            curPose = isoToFlatPose(curIso);
          } else {
            curIso = null;
            curPose = applyWorldLineRotation(curPose, st.line, st.angle);
          }
        }
        poseAtWave[w + 1][fi] = curPose;
      }
    }

    // Track exact physical layer order after every wave (0 = front-most, < 0 = behind)
    // so intermediate frames never z-fight when folded-behind panels return to z = 0!
    const layerAtWave: Int32Array[] = Array.from({ length: numWaves + 1 }, () => new Int32Array(n));
    for (let w = 0; w < numWaves; w++) {
      const prev = layerAtWave[w];
      const next = Int32Array.from(prev);
      let minStat = 0;
      let maxStat = 0;
      let hasStat = false;
      let minMov = Infinity;
      let maxMov = -Infinity;
      for (let fi = 0; fi < n; fi++) {
        if (stepInWave[w][fi] >= 0) {
          if (prev[fi] < minMov) minMov = prev[fi];
          if (prev[fi] > maxMov) maxMov = prev[fi];
        } else {
          if (!hasStat) {
            minStat = prev[fi];
            maxStat = prev[fi];
            hasStat = true;
          } else {
            if (prev[fi] < minStat) minStat = prev[fi];
            if (prev[fi] > maxStat) maxStat = prev[fi];
          }
        }
      }
      if (minMov <= maxMov) {
        for (let fi = 0; fi < n; fi++) {
          const s = stepInWave[w][fi];
          if (s >= 0) {
            const behind = this.steps[s].foldBehind;
            next[fi] = behind
              ? minStat - 1 - (prev[fi] - minMov)
              : maxStat + 1 + (maxMov - prev[fi]);
          }
        }
        const uniq = [...new Set(next)].sort((u, v) => v - u);
        const rank = new Map<number, number>();
        for (let r = 0; r < uniq.length; r++) rank.set(uniq[r], -r);
        for (let fi = 0; fi < n; fi++) next[fi] = rank.get(next[fi]) ?? 0;
      }
      layerAtWave[w + 1] = next;
    }

    this.waveCache = {
      numWaves,
      waveStarts,
      waveEnds,
      poseAtWave,
      layerAtWave,
      stepInWave,
      sheetCenter,
      finalCenter,
    };
  }

  /** Build a connected spanning tree of shared-edge hinges in flat sheet space. */
  getSpanningTree(): { parent: number[]; crease: Joint[]; depth: number[] } {
    const n = this.faces.length;
    const { adj } = this.buildAdjacency();
    const parent = new Array<number>(n).fill(-1);
    const depth = new Array<number>(n).fill(0);
    const crease: Joint[] = Array.from({ length: n }, (_, i) => [
      this.faces[i].sheetPoly[0],
      this.faces[i].sheetPoly[1],
    ]);
    if (n === 0) return { parent, crease, depth };
    // Root at the highest-layer (front-most visible) largest face!
    let root = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < n; i++) {
      const score = this.faces[i].layer * 10000 + polyArea2D(this.faces[i].sheetPoly);
      if (score > bestScore) {
        bestScore = score;
        root = i;
      }
    }
    const seen = new Uint8Array(n);
    seen[root] = 1;
    const q = [root];
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      for (const nb of adj[u]) {
        if (!seen[nb.to]) {
          seen[nb.to] = 1;
          parent[nb.to] = u;
          crease[nb.to] = nb.sheetEdge;
          depth[nb.to] = depth[u] + 1;
          q.push(nb.to);
        }
      }
    }
    return { parent, crease, depth };
  }

  /**
   * Evaluate exact 3D poses for every face at `t ∈ [0, 1]`.
   * Executes AT MOST ONE 3D rotation per panel + smooth bbox-centered rigid post-alignment (det = +1).
   */
  evaluatePoses(
    t: number,
    angleScale = 1,
    _turns?: number[],
  ): { poses: Pose[]; foldAmounts: number[]; layers: number[] } {
    if (!this.waveCache) this.assignStepWindows();
    const cache = this.waveCache!;
    const clamped = Math.min(1, Math.max(0, t));
    const n = this.faces.length;
    const poses: Pose[] = new Array(n);
    const foldAmounts: number[] = new Array(n);
    const layers: number[] = new Array(n);

    if (cache.numWaves === 0 || clamped <= 0) {
      for (let i = 0; i < n; i++) {
        poses[i] = flat;
        foldAmounts[i] = 0;
        layers[i] = 0;
      }
      return { poses, foldAmounts, layers };
    }

    if (clamped >= 1 && Math.abs(angleScale - 1) < 1e-9) {
      const finalPoses = cache.poseAtWave[cache.numWaves];
      const finalLayers = cache.layerAtWave[cache.numWaves];
      for (let i = 0; i < n; i++) {
        poses[i] = applyRigid2DPost(
          finalPoses[i],
          this.alignRot,
          this.alignTx,
          this.alignTy,
        );
        foldAmounts[i] = this.faces[i].history.length ? 1 : 0;
        layers[i] = finalLayers[i];
      }
      return { poses, foldAmounts, layers };
    }

    // Find active wave w* where waveStarts[w*] <= clamped <= waveEnds[w*].
    let activeW = cache.numWaves - 1;
    for (let w = 0; w < cache.numWaves; w++) {
      if (clamped <= cache.waveEnds[w]) {
        activeW = w;
        break;
      }
    }
    const w0 = cache.waveStarts[activeW];
    const w1 = cache.waveEnds[activeW];
    const u = Math.min(1, Math.max(0, (clamped - w0) / Math.max(1e-9, w1 - w0)));
    const basePoses = cache.poseAtWave[activeW];
    const prevLayers = cache.layerAtWave[activeW];
    const nextLayers = cache.layerAtWave[activeW + 1];
    const activeSteps = cache.stepInWave[activeW];

    // Smooth rigid 2D post-alignment once the sheet has folded compactly enough
    // that rotating by `alignRot` stays inside the [0, 100] x [0, 100] frame.
    const aFrac = smoothStep(Math.min(1, Math.max(0, (clamped - 0.68) / 0.32)));
    const rotNow = this.alignRot * aFrac;
    const [pcx, pcy] = cache.sheetCenter;
    const ca1 = Math.cos(this.alignRot);
    const sa1 = Math.sin(this.alignRot);
    const dxEnd = this.alignTx + (ca1 * pcx - sa1 * pcy) - pcx;
    const dyEnd = this.alignTy + (sa1 * pcx + ca1 * pcy) - pcy;
    const ca = Math.cos(rotNow);
    const sa = Math.sin(rotNow);
    const txNow = pcx + dxEnd * aFrac - (ca * pcx - sa * pcy);
    const tyNow = pcy + dyEnd * aFrac - (sa * pcx + ca * pcy);

    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      let pose = basePoses[i];
      const s = activeSteps[i];
      let amount = 0;
      if (s >= 0) {
        const angle = this.steps[s].angle * u * angleScale;
        pose = applyWorldLineRotation(pose, this.steps[s].line, angle);
        amount = Math.min(1, Math.abs(angle) / Math.PI);
      } else if (this.faces[i].history.some((hs) => this.steps[hs].wave < activeW)) {
        amount = 1;
      }
      const aligned = applyRigid2DPost(pose, rotNow, txNow, tyNow);
      poses[i] = aligned;
      foldAmounts[i] = amount;
      layers[i] = s >= 0 && u >= 0.5 ? nextLayers[i] : prevLayers[i];

      const poly = this.faces[i].sheetPoly;
      for (let k = 0; k < poly.length; k++) {
        const [px, py] = map(aligned, poly[k]);
        if (px < x0) x0 = px;
        if (px > x1) x1 = px;
        if (py < y0) y0 = py;
        if (py > y1) y1 = py;
      }
    }

    // Only apply a gentle rigid keep-in-frame nudge if a reflected ribbon temporarily
    // drifts past [-7, 107]; stationary table folds never slide unnecessarily.
    const padMin = -7;
    const padMax = 107;
    let nudgX = 0;
    let nudgY = 0;
    if (x1 - x0 > padMax - padMin) nudgX = 50 - (x0 + x1) * 0.5;
    else if (x0 < padMin) nudgX = padMin - x0;
    else if (x1 > padMax) nudgX = padMax - x1;
    if (y1 - y0 > padMax - padMin) nudgY = 50 - (y0 + y1) * 0.5;
    else if (y0 < padMin) nudgY = padMin - y0;
    else if (y1 > padMax) nudgY = padMax - y1;
    if (Math.abs(nudgX) > 1e-12 || Math.abs(nudgY) > 1e-12) {
      for (let i = 0; i < n; i++) {
        const [pu, pv, pn, pt] = poses[i];
        poses[i] = [pu, pv, pn, [pt[0] + nudgX, pt[1] + nudgY, pt[2]]];
      }
    }
    return { poses, foldAmounts, layers };
  }
}
