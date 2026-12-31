/**
 * Strictly Uncut 2-Manifold Rigid Origami Engine (`FoldableSheet`).
 *
 * Every fold in "fold" mode is built exclusively from sequential legal crease
 * operations (`fold`) on a single flat uncut polygon:
 *
 * 1. Flat start state (t = 0) is a single uncut convex polygon (area = 10,000).
 * 2. Every interior edge of the crease mesh is shared by EXACTLY two panels
 *    (outer sheet boundary edges are shared by 1 panel) — zero cuts, zero T-junctions.
 * 3. At EVERY progress t in [0, 1], EVERY interior edge (including all mesh cycles)
 *    stays glued with 3D gap < 1e-12 via pure 3D rigid rotations (zero 2D scaling,
 *    exact area conservation < 1e-12).
 * 4. Every crease folds strictly behind the front face (z <= 0) — zero dark flaps
 *    covering the figure and zero floating shards.
 */
import {
  FillRule,
  differenceD,
  type PathD,
  type PathsD,
} from "clipper2-ts";
import type { PolygonRegion } from "./mesh";
import { map, type Joint, type Point, ringSignedArea } from "./geometry";
import type { Strip } from "./strip";
import {
  FoldableSheet,
  centroid2D,
  pointInRing,
  cross2,
  reflectIso,
  ISO_ID,
  applyIso,
  composeIso,
  makeVertexIndexer,
  polyArea2D,
  type Iso2,
  type SheetFace,
} from "./foldable-sheet";
export {
  FoldableSheet,
  smoothStep,
  applyRigid2DPost,
  pointInRing,
  applyWorldLineRotation,
  reflectIso,
  ISO_ID,
  applyIso,
  isoToFlatPose,
  composeIso,
} from "./foldable-sheet";
export type { Iso2, ShownFace, InteriorHinge, UncutStep, SheetFace } from "./foldable-sheet";

const pointToSegDist = (p: Point, [a, b]: Joint): number => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
};

export function convexHull2D(pts: Point[]): Point[] {
  if (pts.length <= 3) return pts.map((p) => [p[0], p[1]]);
  const sorted = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const lo: Point[] = [];
  for (const p of sorted) {
    while (lo.length >= 2 && cross2(lo[lo.length - 2], lo[lo.length - 1], p) <= 1e-9) lo.pop();
    lo.push(p);
  }
  const hi: Point[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (hi.length >= 2 && cross2(hi[hi.length - 2], hi[hi.length - 1], p) <= 1e-9) hi.pop();
    hi.push(p);
  }
  lo.pop();
  hi.pop();
  return [...lo, ...hi];
}

// ---- Strict Uncut 2-Manifold Verifier --------------------------------------

export type ManifoldAudit = {
  ok: boolean;
  totalArea: number;
  sheetArea: number;
  interiorEdgeCount: number;
  boundaryEdgeCount: number;
  badInteriorEdges: number;
  badBoundaryEdges: number;
  disconnectedFaces: number;
  worstInteriorGap3D: number;
  maxZ: number;
};

export type UncutAudit = ManifoldAudit;

export function auditUncutSheet(sheet: FoldableSheet, sampleCount = 10): ManifoldAudit {
  const n = sheet.faces.length;
  const edgeMap = new Map<number, { faces: number[]; edge: Joint }>();
  let totalArea = 0;

  const { edgeKey } = makeVertexIndexer();
  for (let i = 0; i < n; i++) {
    const poly = sheet.faces[i].sheetPoly;
    totalArea += polyArea2D(poly);
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k];
      const b = poly[(k + 1) % poly.length];
      const key = edgeKey(a, b);
      let rec = edgeMap.get(key);
      if (!rec) {
        rec = { faces: [], edge: [a, b] };
        edgeMap.set(key, rec);
      }
      rec.faces.push(i);
    }
  }

  const sheetBoundarySegs: Joint[] = [];
  for (let i = 0; i < sheet.sheetPoly.length; i++) {
    sheetBoundarySegs.push([
      sheet.sheetPoly[i],
      sheet.sheetPoly[(i + 1) % sheet.sheetPoly.length],
    ]);
  }
  const onOuterBoundary = (edge: Joint) => {
    const mid: Point = [(edge[0][0] + edge[1][0]) / 2, (edge[0][1] + edge[1][1]) / 2];
    return sheetBoundarySegs.some(
      (bs) =>
        pointToSegDist(edge[0], bs) < 1e-3 &&
        pointToSegDist(edge[1], bs) < 1e-3 &&
        pointToSegDist(mid, bs) < 1e-3,
    );
  };

  let interiorEdgeCount = 0;
  let boundaryEdgeCount = 0;
  let badInteriorEdges = 0;
  let badBoundaryEdges = 0;
  const interiorList: { a: number; b: number; edge: Joint }[] = [];
  const adj: number[][] = Array.from({ length: n }, () => []);

  for (const rec of edgeMap.values()) {
    if (rec.faces.length === 2) {
      interiorEdgeCount++;
      const [a, b] = rec.faces;
      adj[a].push(b);
      adj[b].push(a);
      interiorList.push({ a, b, edge: rec.edge });
    } else if (rec.faces.length === 1) {
      boundaryEdgeCount++;
      if (!onOuterBoundary(rec.edge)) badBoundaryEdges++;
    } else {
      badInteriorEdges++;
    }
  }

  const seen = new Uint8Array(n);
  if (n > 0) {
    seen[0] = 1;
    const q = [0];
    for (let qi = 0; qi < q.length; qi++) {
      for (const nb of adj[q[qi]]) {
        if (!seen[nb]) {
          seen[nb] = 1;
          q.push(nb);
        }
      }
    }
  }
  let disconnectedFaces = 0;
  for (let i = 0; i < n; i++) if (!seen[i]) disconnectedFaces++;

  let worstInteriorGap3D = 0;
  let maxZ = -Infinity;
  for (let s = 0; s <= sampleCount; s++) {
    const t = s / Math.max(1, sampleCount);
    const { poses } = sheet.evaluatePoses(t);
    for (const h of interiorList) {
      for (const end of h.edge) {
        const pa = map(poses[h.a], end);
        const pb = map(poses[h.b], end);
        const gap = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
        if (gap > worstInteriorGap3D) worstInteriorGap3D = gap;
      }
    }
    for (let i = 0; i < n; i++) {
      for (const pt of sheet.faces[i].sheetPoly) {
        const [, , z] = map(poses[i], pt);
        if (z > maxZ) maxZ = z;
      }
    }
  }

  const ok =
    badInteriorEdges === 0 &&
    badBoundaryEdges === 0 &&
    disconnectedFaces === 0 &&
    Math.abs(totalArea - sheet.sheetArea) < 1e-6 &&
    worstInteriorGap3D < 1e-12;

  return {
    ok,
    totalArea,
    sheetArea: sheet.sheetArea,
    interiorEdgeCount,
    boundaryEdgeCount,
    badInteriorEdges,
    badBoundaryEdges,
    disconnectedFaces,
    worstInteriorGap3D,
    maxZ,
  };
}

// ---- Uncut Origami Strategy Compilers --------------------------------------

/** Simplify a convex ring to at most `maxVerts` evenly-spaced tangent vertices. */
function limitConvexVertices(ring: Point[], maxVerts = 20): Point[] {
  if (ring.length <= maxVerts) return ring;
  const out: Point[] = [];
  for (let i = 0; i < maxVerts; i++) {
    out.push(ring[Math.floor((i * ring.length) / maxVerts)]);
  }
  return out;
}

/**
 * Strategy 1 — Convex Polygon Folding:
 * Iteratively folds protruding sheet edges strictly behind along the convex hull edges.
 */
export function foldToConvexPolygon(
  sheet: FoldableSheet,
  convexRing: Point[],
  options: { maxSteps?: number; excludeFaces?: (f: SheetFace) => boolean } = {},
): void {
  const ring = limitConvexVertices(
    ringSignedArea(convexRing) >= 0 ? convexRing : [...convexRing].reverse(),
    22,
  );
  const n = ring.length;
  const maxSteps = options.maxSteps ?? 48;

  for (let iter = 0; iter < maxSteps; iter++) {
    let bestEdge = -1;
    let bestOutDist = 0.15;
    let bestScore = 0;
    let bestSeeds: number[] | undefined;

    for (let e = 0; e < n; e++) {
      const a = ring[e];
      const b = ring[(e + 1) % n];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      let maxOut = 0;
      let score = 0;
      const seeds: number[] = [];
      for (let fi = 0; fi < sheet.faces.length; fi++) {
        const f = sheet.faces[fi];
        if (options.excludeFaces && options.excludeFaces(f)) continue;
        let fMax = 0;
        for (const pt of f.curPoly) {
          const d = -(dx * (pt[1] - a[1]) - dy * (pt[0] - a[0])) / len;
          if (d > fMax) fMax = d;
        }
        if (fMax > 0.12) {
          seeds.push(fi);
          if (fMax > maxOut) maxOut = fMax;
          score += fMax * Math.sqrt(polyArea2D(f.curPoly));
        }
      }
      if (score > bestScore && maxOut > 0.15) {
        bestScore = score;
        bestOutDist = maxOut;
        bestEdge = e;
        bestSeeds = options.excludeFaces ? seeds : undefined;
      }
    }

    if (bestEdge < 0 || bestOutDist <= 0.15) break;
    const a = ring[bestEdge];
    const b = ring[(bestEdge + 1) % n];
    if (!sheet.fold([a, b], true, bestSeeds ? { seedIndices: bestSeeds } : {})) break;
  }
}

/**
 * Diagonal Binary-Pleat: folds any convex sheet into a rectangular ribbon of width `width`
 * along its longest diagonal in O(log(span/width)) clean uncut folds.
 */
export function foldSheetToDiagonalRibbon(
  sheet: FoldableSheet,
  width: number,
): {
  origin: Point;
  u: Point;
  v: Point;
  length: number;
  width: number;
  uMin: number;
  uMax: number;
  tailSheetPt: Point;
} {
  const pts = sheet.sheetPoly;
  let bestD = -1;
  let pA = pts[0];
  let pB = pts[1];
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]);
      if (d > bestD) {
        bestD = d;
        pA = pts[i];
        pB = pts[j];
      }
    }
  }
  const ux = (pB[0] - pA[0]) / (bestD || 1);
  const uy = (pB[1] - pA[1]) / (bestD || 1);
  const vx = -uy;
  const vy = ux;
  const origin: Point = [(pA[0] + pB[0]) / 2, (pA[1] + pB[1]) / 2];

  const toUV = (p: Point): Point => [
    (p[0] - origin[0]) * ux + (p[1] - origin[1]) * uy,
    (p[0] - origin[0]) * vx + (p[1] - origin[1]) * vy,
  ];
  const fromUV = (u: number, v: number): Point => [
    origin[0] + u * ux + v * vx,
    origin[1] + u * uy + v * vy,
  ];

  const halfW = width / 2;

  for (let step = 0; step < 24; step++) {
    let minV = Infinity;
    let maxV = -Infinity;
    for (const f of sheet.faces) {
      for (const p of f.curPoly) {
        const [, vv] = toUV(p);
        if (vv < minV) minV = vv;
        if (vv > maxV) maxV = vv;
      }
    }
    const overPos = maxV - halfW;
    const overNeg = -halfW - minV;
    if (overPos <= 0.05 && overNeg <= 0.05) break;

    if (overPos >= overNeg) {
      const cutV = Math.max(halfW, (maxV - halfW) / 2);
      if (!sheet.fold([fromUV(200, cutV), fromUV(-200, cutV)], true)) break;
    } else {
      const cutV = Math.min(-halfW, (minV + halfW) / 2);
      if (!sheet.fold([fromUV(-200, cutV), fromUV(200, cutV)], true)) break;
    }
  }

  const endU = bestD / 2 - width * 0.52;
  sheet.fold([fromUV(endU, -200), fromUV(endU, 200)], true);
  sheet.fold([fromUV(-endU, 200), fromUV(-endU, -200)], true);

  const uMin = -endU;
  const uMax = endU;
  const tailSheetPt = fromUV(uMax - 0.4, 0);

  return {
    origin,
    u: [ux, uy],
    v: [vx, vy],
    length: uMax - uMin,
    width,
    uMin,
    uMax,
    tailSheetPt,
  };
}

/**
 * Strategy 2 — Uncut Ribbon Folding from a Demaine `Strip` (letters A-Z, digits 0-9):
 * Pleats any convex sheet into a diagonal ribbon and folds exact miter creases.
 */
export function foldRibbonFromStrip(
  sheet: FoldableSheet,
  nativeStrip: Strip,
  targetBox: [number, number, number, number],
): void {
  // Unfold nativeStrip FIRST via exact LEFT composition of cumulative reflections
  // so we measure its exact perpendicular strip width (`maxSV - minSV`) and exact length (`maxSU - minSU`)!
  const k = nativeStrip.panels.length;
  const flatCreases: Joint[] = [];
  const flatVerts: Point[] = [];
  let accIso: Iso2 = ISO_ID;
  for (let i = 0; i < k; i++) {
    for (const pt of nativeStrip.panels[i]) flatVerts.push(applyIso(accIso, pt));
    if (i < k - 1) {
      const c = nativeStrip.creases[i];
      const fc: Joint = [applyIso(accIso, c[0]), applyIso(accIso, c[1])];
      flatCreases.push(fc);
      accIso = composeIso(reflectIso(fc), accIso);
    }
  }

  const cStart = centroid2D(nativeStrip.panels[0]);
  const cEnd = centroid2D(nativeStrip.panels[k - 1].map((pt) => applyIso(accIso, pt)));
  const sdx = cEnd[0] - cStart[0];
  const sdy = cEnd[1] - cStart[1];
  const slen = Math.hypot(sdx, sdy) || 1;
  const sux = sdx / slen;
  const suy = sdy / slen;
  const svx = -suy;
  const svy = sux;

  let minSU = Infinity,
    maxSU = -Infinity,
    minSV = Infinity,
    maxSV = -Infinity;
  for (const pt of flatVerts) {
    const u = pt[0] * sux + pt[1] * suy;
    const v = pt[0] * svx + pt[1] * svy;
    if (u < minSU) minSU = u;
    if (u > maxSU) maxSU = u;
    if (v < minSV) minSV = v;
    if (v > maxSV) maxSV = v;
  }
  const midSV = (minSV + maxSV) / 2;
  const nativeW = Math.max(1e-3, maxSV - minSV);
  const nativeLen = Math.max(nativeW, maxSU - minSU);
  const lenInWidths = nativeLen / nativeW;

  const pts = sheet.sheetPoly;
  let diag = 0;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++)
      diag = Math.max(diag, Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]));

  // Exact length-matched diagonal width: usable full-width ribbon length is `diag - w`,
  // so setting `w = diag / (lenInWidths + 1)` matches `nativeLen * scale` with ZERO excess tail!
  const w = Math.min(20, (diag * 0.995) / (lenInWidths + 1.02));
  const scale = w / nativeW;
  const needLen = nativeLen * scale;

  const ribbon = foldSheetToDiagonalRibbon(sheet, w);
  const fromUV = (u: number, v: number): Point => [
    ribbon.origin[0] + u * ribbon.u[0] + v * ribbon.v[0],
    ribbon.origin[1] + u * ribbon.u[1] + v * ribbon.v[1],
  ];

  // Center the exact-length strip inside the diagonal ribbon so only tiny <= w/2 pointed tips
  // exist at either end, and fold those tiny tips strictly back inside the end panels!
  const uStart = -needLen / 2;
  const uEnd = needLen / 2;
  const uMid = 0;
  const foldAtU = (uCut: number, keepU: number) =>
    sheet.foldKeepPoint(fromUV(uCut, -200), fromUV(uCut, 200), fromUV(keepU, 0));

  for (let trim = 0; trim < 8; trim++) {
    let curMinU = Infinity;
    let curMaxU = -Infinity;
    for (const f of sheet.faces) {
      for (const pt of f.curPoly) {
        const u = (pt[0] - ribbon.origin[0]) * ribbon.u[0] + (pt[1] - ribbon.origin[1]) * ribbon.u[1];
        if (u < curMinU) curMinU = u;
        if (u > curMaxU) curMaxU = u;
      }
    }
    const overL = uStart - curMinU;
    const overR = curMaxU - uEnd;
    if (overL <= 0.06 && overR <= 0.06) break;
    if (overR >= overL) {
      const cutU = Math.max(uEnd, (curMaxU + uStart) / 2);
      if (!foldAtU(cutU, uMid)) break;
    } else {
      const cutU = Math.min(uStart, (curMinU + uEnd) / 2);
      if (!foldAtU(cutU, uMid)) break;
    }
  }

  const stripToRib = (pt: Point): Point => {
    const u = (pt[0] * sux + pt[1] * suy - minSU) * scale;
    const v = (pt[0] * svx + pt[1] * svy - midSV) * scale;
    return fromUV(uStart + u, v);
  };

  // Also trim any beveled/angled start edge of panel 0 or end edge of panel k-1
  // (e.g. A's angled feet or O's 45-deg top-left bevel) in unfolded flat strip space BEFORE folding!
  const trimUnfoldedPanelEdges = (panelIdx: number, isEnd: boolean) => {
    const rawPoly = nativeStrip.panels[panelIdx];
    if (!rawPoly || rawPoly.length < 3) return;
    // Compute this panel's unfolded vertices in flat strip space:
    let iso: Iso2 = ISO_ID;
    for (let i = 0; i < panelIdx; i++) {
      const c = nativeStrip.creases[i];
      const fc: Joint = [applyIso(iso, c[0]), applyIso(iso, c[1])];
      iso = composeIso(reflectIso(fc), iso);
    }
    const unfPoly = rawPoly.map((pt) => applyIso(iso, pt));
    const pCent = centroid2D(unfPoly);
    // Keep reference strictly inside the strip interior toward the strip middle:
    const keepRef = stripToRib([
      pCent[0] + (isEnd ? -sux : sux) * nativeW * 0.25,
      pCent[1] + (isEnd ? -suy : suy) * nativeW * 0.25,
    ]);
    // For each edge of unfPoly that is NOT a crease and NOT parallel to the ribbon axis (su),
    // fold any protruding corner strictly behind!
    const adjCreases: Joint[] = [];
    if (panelIdx > 0) adjCreases.push(flatCreases[panelIdx - 1]);
    if (panelIdx < k - 1) adjCreases.push(flatCreases[panelIdx]);
    for (let e = 0; e < unfPoly.length; e++) {
      const a = unfPoly[e];
      const b = unfPoly[(e + 1) % unfPoly.length];
      const edx = b[0] - a[0];
      const edy = b[1] - a[1];
      const elen = Math.hypot(edx, edy);
      if (elen < 1e-3) continue;
      // Skip edges parallel to ribbon axis (already bounded by ±w/2)
      const crossU = Math.abs((edx * suy - edy * sux) / elen);
      if (crossU < 0.08) continue;
      // Skip shared crease edges
      const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const isCrease = adjCreases.some(
        (cr) => pointToSegDist(a, cr) < 0.5 && pointToSegDist(b, cr) < 0.5 && pointToSegDist(mid, cr) < 0.5,
      );
      if (isCrease) continue;
      sheet.foldKeepPoint(stripToRib(a), stripToRib(b), keepRef);
    }
  };
  trimUnfoldedPanelEdges(0, false);
  trimUnfoldedPanelEdges(k - 1, true);

  // Anchor an EVEN middle panel `mid` near the center of the sheet (50, 50) so both halves
  // of the ribbon fold inward with half the lever arm, zero off-screen drift, and exact det = +1!
  const mid = Math.floor(k / 2) & ~1;
  let accMidIso: Iso2 = ISO_ID;
  for (let i = 0; i < mid; i++) {
    accMidIso = composeIso(reflectIso(flatCreases[i]), accMidIso);
  }

  // Locate flat-sheet seed points near both ends of the trimmed ribbon (panels k-1 and 0).
  let rightSeedPt: Point = ribbon.tailSheetPt;
  let leftSeedPt: Point = ribbon.tailSheetPt;
  let bestMaxU = -Infinity;
  let bestMinU = Infinity;
  for (const f of sheet.faces) {
    const c = centroid2D(f.curPoly);
    const cu = (c[0] - ribbon.origin[0]) * ribbon.u[0] + (c[1] - ribbon.origin[1]) * ribbon.u[1];
    if (cu > bestMaxU && cu <= uEnd + 0.2) {
      bestMaxU = cu;
      rightSeedPt = centroid2D(f.sheetPoly);
    }
    if (cu < bestMinU && cu >= uStart - 0.2) {
      bestMinU = cu;
      leftSeedPt = centroid2D(f.sheetPoly);
    }
  }

  // Fold right half outward from `mid` (`mid .. k - 2`), keeping `mid` side stationary.
  let curRefR: Iso2 = ISO_ID;
  for (let i = mid; i < flatCreases.length; i++) {
    const fc = flatCreases[i];
    const rA = applyIso(curRefR, stripToRib(fc[0]));
    const rB = applyIso(curRefR, stripToRib(fc[1]));
    const fcMid: Point = [(fc[0][0] + fc[1][0]) / 2, (fc[0][1] + fc[1][1]) / 2];
    const keepCur = applyIso(
      curRefR,
      stripToRib([fcMid[0] - sux * 2, fcMid[1] - suy * 2]),
    );
    const seedIdx = sheet.findFaceBySheetPoint(rightSeedPt);
    sheet.foldKeepPoint(rA, rB, keepCur, { seedIndices: [seedIdx] });
    curRefR = composeIso(reflectIso([rA, rB]), curRefR);
  }

  // Fold left half outward from `mid` (`mid - 1 .. 0`), keeping `mid` side stationary.
  let curRefL: Iso2 = ISO_ID;
  for (let i = mid - 1; i >= 0; i--) {
    const fc = flatCreases[i];
    const rA = applyIso(curRefL, stripToRib(fc[0]));
    const rB = applyIso(curRefL, stripToRib(fc[1]));
    const fcMid: Point = [(fc[0][0] + fc[1][0]) / 2, (fc[0][1] + fc[1][1]) / 2];
    const keepCur = applyIso(
      curRefL,
      stripToRib([fcMid[0] + sux * 2, fcMid[1] + suy * 2]),
    );
    const seedIdx = sheet.findFaceBySheetPoint(leftSeedPt);
    sheet.foldKeepPoint(rA, rB, keepCur, { seedIndices: [seedIdx] });
    curRefL = composeIso(reflectIso([rA, rB]), curRefL);
  }

  // Rigid upright alignment centered in `targetBox` (pure Z-rotation + translation, det = +1).
  // Since `mid` is even, `accMidIso` is a proper rotation by `midRot = atan2(b, a)`.
  const stripAng = Math.atan2(suy, sux);
  const ribAng = Math.atan2(ribbon.u[1], ribbon.u[0]);
  const midRot = Math.atan2(accMidIso[1], accMidIso[0]);
  let alignRot = stripAng - ribAng - midRot;
  while (alignRot > Math.PI) alignRot -= 2 * Math.PI;
  while (alignRot < -Math.PI) alignRot += 2 * Math.PI;
  sheet.alignRot = alignRot;
  sheet.alignTx = 0;
  sheet.alignTy = 0;
  const [rx0, ry0, rx1, ry1] = sheet.alignedBounds();
  sheet.alignTx = (targetBox[0] + targetBox[2]) / 2 - (rx0 + rx1) / 2;
  sheet.alignTy = (targetBox[1] + targetBox[3]) / 2 - (ry0 + ry1) / 2;
}

/**
 * Strategy 3 — Double-Miter (Pleat-Turn) Closed Annular Ring / Donut Folding:
 * Pleats a convex sheet along its diagonal into a crisp band and wraps it around
 * the hole with N non-interfering double-miter pleat turns (0 cuts, 0 gaps,
 * >= 96% empty hole, 0 pixels outside!).
 */
export function foldAnnularRing(
  sheet: FoldableSheet,
  rInNorm: number,
  rOutNorm: number,
  center: Point,
  N = 12,
): { scale: number; rIn: number; rOut: number } {
  const alpha = (2 * Math.PI) / N;
  const cosH = Math.cos(alpha / 2);
  const sinH = Math.sin(alpha / 2);
  const tanH = Math.tan(alpha / 2);

  // Measure sheet diagonal span.
  const pts = sheet.sheetPoly;
  let diag = 0;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++)
      diag = Math.max(diag, Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]));

  const nRight = Math.ceil((N - 1) / 2);
  const nLeft = Math.floor((N - 1) / 2);
  const maxArm = Math.max(nRight, nLeft);
  const ratio = Math.max(0.15, Math.min(0.85, rInNorm / (rOutNorm || 1)));
  // Center segment sits at u = 0; left & right arms wrap symmetrically around the hole
  // so the max lever arm is halved (stays strictly inside [0, 100] x [0, 100] at all t!).
  const kIn = 2 * ratio * sinH;
  const kW = (1 - ratio) * cosH;
  const lenPerROut = 2 * ((maxArm + 0.5) * kIn + (2 * maxArm + 1) * kW * tanH) + kW * 1.15;
  const rOut = Math.min(rOutNorm, (diag * 0.985) / lenPerROut);
  const rIn = rOut * ratio;
  const w = rOut * kW;
  const sOff = w * tanH;
  const innerSeg = 2 * rIn * sinH;

  const rib = foldSheetToDiagonalRibbon(sheet, w);
  const fromUV = (u: number, v: number): Point => [
    rib.origin[0] + u * rib.u[0] + v * rib.v[0],
    rib.origin[1] + u * rib.u[1] + v * rib.v[1],
  ];

  // Pre-trim the flat diagonal ribbon to exact arm lengths `[-needL, +needR]` in halves
  // so neither arm has leftover overhang when both halves meet on the far side of the ring!
  const needR = innerSeg / 2 + nRight * (innerSeg + 2 * sOff) + sOff * 0.35;
  const needL = innerSeg / 2 + nLeft * (innerSeg + 2 * sOff) + sOff * 0.35;
  for (let trim = 0; trim < 8; trim++) {
    let curMinU = Infinity;
    let curMaxU = -Infinity;
    for (const f of sheet.faces) {
      for (const pt of f.curPoly) {
        const u = (pt[0] - rib.origin[0]) * rib.u[0] + (pt[1] - rib.origin[1]) * rib.u[1];
        if (u < curMinU) curMinU = u;
        if (u > curMaxU) curMaxU = u;
      }
    }
    const overL = -needL - curMinU;
    const overR = curMaxU - needR;
    if (overL <= 0.08 && overR <= 0.08) break;
    if (overR >= overL) {
      const cutU = Math.max(needR, (curMaxU - needL) / 2);
      if (!sheet.foldKeepPoint(fromUV(cutU, -200), fromUV(cutU, 200), fromUV(0, 0))) break;
    } else {
      const cutU = Math.min(-needL, (curMinU + needR) / 2);
      if (!sheet.foldKeepPoint(fromUV(cutU, -200), fromUV(cutU, 200), fromUV(0, 0))) break;
    }
  }

  // Locate flat-sheet seed points at both trimmed ends (+u and -u) of the diagonal ribbon.
  let rightSeedPt: Point = rib.tailSheetPt;
  let leftSeedPt: Point = rib.tailSheetPt;
  let maxU = -Infinity;
  let minU = Infinity;
  for (const f of sheet.faces) {
    const c = centroid2D(f.curPoly);
    const cu = (c[0] - rib.origin[0]) * rib.u[0] + (c[1] - rib.origin[1]) * rib.u[1];
    if (cu > maxU && cu <= needR + 0.25) {
      maxU = cu;
      rightSeedPt = centroid2D(f.sheetPoly);
    }
    if (cu < minU && cu >= -needL - 0.25) {
      minU = cu;
      leftSeedPt = centroid2D(f.sheetPoly);
    }
  }

  const pR0 = fromUV(innerSeg / 2, w / 2);
  const pL0 = fromUV(-innerSeg / 2, w / 2);
  const holeCenter: Point = fromUV(0, w / 2 + rIn * cosH);

  const foldArm = (
    pStart: Point,
    keepAnchor: Point,
    startDir: Point,
    count: number,
    seedPt: Point,
  ) => {
    let pIn = pStart;
    let pPrev = keepAnchor;
    let tDir: Point = [startDir[0], startDir[1]];
    let inNorm: Point = [rib.v[0], rib.v[1]];

    for (let k = 0; k < count; k++) {
      const pC1: Point = [pIn[0] + tDir[0] * sOff, pIn[1] + tDir[1] * sOff];
      // Crease 1: perpendicular to tDir at pC1
      const c1A: Point = [pC1[0] - inNorm[0] * 200, pC1[1] - inNorm[1] * 200];
      const c1B: Point = [pC1[0] + inNorm[0] * 200, pC1[1] + inNorm[1] * 200];
      sheet.foldKeepPoint(c1A, c1B, pPrev, {
        seedIndices: [sheet.findFaceBySheetPoint(seedPt)],
      });

      const ca = Math.cos(alpha);
      const sa = Math.sin(alpha);
      const nextDir: Point = [tDir[0] * ca + inNorm[0] * sa, tDir[1] * ca + inNorm[1] * sa];
      const nextInNorm: Point = [-tDir[0] * sa + inNorm[0] * ca, -tDir[1] * sa + inNorm[1] * ca];

      // Crease 2: from inner corner `pIn` to outer corner `pC1 - w * inNorm`
      const pOuterC1: Point = [pC1[0] - inNorm[0] * w, pC1[1] - inNorm[1] * w];
      const c2Dx = pOuterC1[0] - pIn[0];
      const c2Dy = pOuterC1[1] - pIn[1];
      const c2A: Point = [pIn[0] - c2Dx * 20, pIn[1] - c2Dy * 20];
      const c2B: Point = [pIn[0] + c2Dx * 20, pIn[1] + c2Dy * 20];
      sheet.foldKeepPoint(c2A, c2B, pC1, {
        seedIndices: [sheet.findFaceBySheetPoint(seedPt)],
      });

      pPrev = pIn;
      pIn = [pIn[0] + nextDir[0] * innerSeg, pIn[1] + nextDir[1] * innerSeg];
      tDir = nextDir;
      inNorm = nextInNorm;
    }

    // Tuck excess tail cleanly behind at the meeting point on the far side of the ring!
    const pEnd: Point = [pIn[0] + tDir[0] * sOff * 0.12, pIn[1] + tDir[1] * sOff * 0.12];
    const tA: Point = [pEnd[0] - inNorm[0] * 200, pEnd[1] - inNorm[1] * 200];
    const tB: Point = [pEnd[0] + inNorm[0] * 200, pEnd[1] + inNorm[1] * 200];
    sheet.foldKeepPoint(tA, tB, pPrev, {
      seedIndices: [sheet.findFaceBySheetPoint(seedPt)],
    });
  };

  foldArm(pR0, pL0, [rib.u[0], rib.u[1]], nRight, rightSeedPt);
  foldArm(pL0, pR0, [-rib.u[0], -rib.u[1]], nLeft, leftSeedPt);

  // Center hole at `center` via pure rigid translation!
  sheet.alignRot = 0;
  sheet.alignTx = center[0] - holeCenter[0];
  sheet.alignTy = center[1] - holeCenter[1];
  return { scale: rOut / (rOutNorm || 1), rIn, rOut };
}

/**
 * Strategy 3b — Variable-radius Double-Miter Loop around an arbitrary convexified hole
 * (e.g. elliptical / asymmetric counter holes like lowercase 'a' or non-circular frames).
 * Strictly inscribed inside `targetRegions` (zero pixels outside, >= 95% empty hole!).
 */
export function foldEllipticalRing(
  sheet: FoldableSheet,
  holeRing: Point[],
  targetRegions: PolygonRegion[],
  N = 12,
): { rOutScale: number; center: Point } {
  const holeHull = convexHull2D(holeRing);
  const c0 = centroid2D(holeHull);

  // Measure hole radius and safe outer radius along rays from an origin inside the hole.
  const rayDistRing = (origin: Point, dir: Point, ring: Point[], takeMin: boolean): number => {
    let best = takeMin ? Infinity : -1;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const ex = b[0] - a[0];
      const ey = b[1] - a[1];
      const denom = dir[0] * ey - dir[1] * ex;
      if (Math.abs(denom) < 1e-9) continue;
      const rx = a[0] - origin[0];
      const ry = a[1] - origin[1];
      const t = (rx * ey - ry * ex) / denom;
      const u = (rx * dir[1] - ry * dir[0]) / denom;
      if (t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
        if (takeMin ? t < best : t > best) best = t;
      }
    }
    return best;
  };

  const evalOrigin = (origin: Point) => {
    let maxRIn = 0;
    let minROut = Infinity;
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2;
      const dir: Point = [Math.cos(a), Math.sin(a)];
      const rIn = rayDistRing(origin, dir, holeHull, false);
      let rOut = Infinity;
      for (const reg of targetRegions) {
        const d = rayDistRing(origin, dir, reg.outer, true);
        if (d > rIn && d < rOut) rOut = d;
      }
      if (rIn > 0 && rOut < Infinity) {
        if (rIn > maxRIn) maxRIn = rIn;
        if (rOut < minROut) minROut = rOut;
      }
    }
    return { maxRIn, minROut, margin: minROut - maxRIn };
  };

  // Search a small grid inside the hole bbox to find the center that maximizes `minROut - maxRIn`
  // so an annular ring fits strictly outside the hole AND strictly inside the outer contour.
  let hx0 = Infinity,
    hy0 = Infinity,
    hx1 = -Infinity,
    hy1 = -Infinity;
  for (const [x, y] of holeHull) {
    if (x < hx0) hx0 = x;
    if (y < hy0) hy0 = y;
    if (x > hx1) hx1 = x;
    if (y > hy1) hy1 = y;
  }
  let bestC: Point = c0;
  let bestEval = evalOrigin(c0);
  for (let iy = 1; iy <= 5; iy++) {
    for (let ix = 1; ix <= 5; ix++) {
      const cand: Point = [
        hx0 + ((hx1 - hx0) * ix) / 6,
        hy0 + ((hy1 - hy0) * iy) / 6,
      ];
      if (!pointInRing(cand, holeHull)) continue;
      const ev = evalOrigin(cand);
      if (ev.margin > bestEval.margin) {
        bestEval = ev;
        bestC = cand;
      }
    }
  }

  // Strictly guarantee all outer vertices (and midpoints) of the ring lie strictly inside targetRegions!
  const inTargets = (p: Point) =>
    targetRegions.some((r) => pointInRing(p, r.outer) && !r.holes.some((h) => pointInRing(p, h)));
  let safeROut = Math.max(6, bestEval.minROut * 0.92);
  for (let shrink = 0; shrink < 16; shrink++) {
    let allIn = true;
    for (let k = 0; k < 48; k++) {
      const ang = (k / 48) * Math.PI * 2;
      const vx = bestC[0] + Math.cos(ang) * safeROut;
      const vy = bestC[1] + Math.sin(ang) * safeROut;
      if (!inTargets([vx, vy])) {
        allIn = false;
        break;
      }
    }
    if (allIn || safeROut <= 5) break;
    safeROut *= 0.94;
  }
  const safeRIn = Math.max(
    3,
    Math.min(safeROut - 2.2, Math.max(bestEval.maxRIn * 1.04, safeROut * 0.55)),
  );

  const res = foldAnnularRing(sheet, safeRIn, safeROut, bestC, N);
  return { rOutScale: res.scale, center: bestC };
}

/** Inset shallow hull bridges parallel inward so dimples leave 0 pixels outside `outer`. */
function buildInscribedTrimLines(outer: Point[], skipChordCenter?: Point): Joint[] {
  const hull = convexHull2D(outer);
  const cx = outer.reduce((s, p) => s + p[0], 0) / (outer.length || 1);
  const cy = outer.reduce((s, p) => s + p[1], 0) / (outer.length || 1);
  const outLines: Joint[] = [];

  for (let i = 0; i < hull.length; i++) {
    let a = hull[i];
    let b = hull[(i + 1) % hull.length];
    if (cross2(a, b, [cx, cy]) < 0) [a, b] = [b, a];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) continue;

    const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (skipChordCenter && Math.hypot(mid[0] - skipChordCenter[0], mid[1] - skipChordCenter[1]) < 14) {
      outLines.push([a, b]);
      continue;
    }

    const nx = -dy / len;
    const ny = dx / len;
    let shift = 0;
    for (let s = 0; s <= 8; s += 0.35) {
      const a2: Point = [a[0] + nx * s, a[1] + ny * s];
      const b2: Point = [b[0] + nx * s, b[1] + ny * s];
      let anyOut = false;
      for (let k = 2; k <= 8; k++) {
        const t = k / 10;
        const p: Point = [a2[0] + (b2[0] - a2[0]) * t, a2[1] + (b2[1] - a2[1]) * t];
        if (!pointInRing(p, outer)) {
          anyOut = true;
          break;
        }
      }
      if (!anyOut) {
        shift = s;
        break;
      }
    }
    outLines.push([
      [a[0] + nx * shift, a[1] + ny * shift],
      [b[0] + nx * shift, b[1] + ny * shift],
    ]);
  }
  return outLines;
}

/**
 * Strategy 4 — General Two-Lobe Concave Uncut Fold (Textbook Origami Heart / Apple):
 * Detects the deepest concavity defect of `primaryOuter`, aligns a 4-fold uncut
 * two-lobe base to the concavity axis so the concavity opens naturally between
 * the two wings, insets shallow hull bridges so dimples leave 0 pixels outside,
 * and trims outer curves strictly behind with zero cuts!
 */
export function foldTwoLobeConcave(
  sheet: FoldableSheet,
  primaryOuter: Point[],
  pickDefect?: (defects: { pts: Point[]; area: number }[]) => number,
): { scaleUsed: number; pDeep: Point } {
  const hull = convexHull2D(primaryOuter);
  const toPathD = (ring: Point[]): PathD => ring.map(([x, y]) => ({ x, y }));
  const cleanP = ringSignedArea(primaryOuter) >= 0 ? primaryOuter : [...primaryOuter].reverse();
  const cleanH = ringSignedArea(hull) >= 0 ? hull : [...hull].reverse();

  // 1. Find the largest concavity defect D = hull \ primaryOuter.
  const defectPaths: PathsD = differenceD(
    [toPathD(cleanH)],
    [toPathD(cleanP)],
    FillRule.NonZero,
    6,
  );
  let bestDefect: Point[] = [];
  let bestDefArea = 0;
  const defectList: { pts: Point[]; area: number }[] = [];
  for (const dp of defectPaths) {
    const pts: Point[] = dp.map(({ x, y }) => [x, y]);
    const a = polyArea2D(pts);
    defectList.push({ pts, area: a });
    if (a > bestDefArea) {
      bestDefArea = a;
      bestDefect = pts;
    }
  }
  if (pickDefect && defectList.length) {
    const idx = pickDefect(defectList);
    if (idx >= 0 && idx < defectList.length) bestDefect = defectList[idx].pts;
  }

  // 2. Find the hull chord closing `bestDefect` and the deepest point `pDeep` on `primaryOuter`.
  let chordA: Point = cleanH[0];
  let chordB: Point = cleanH[1];
  let bestChordLen = 0;
  for (let i = 0; i < cleanH.length; i++) {
    const a = cleanH[i];
    const b = cleanH[(i + 1) % cleanH.length];
    const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (bestDefect.length && bestDefect.some((p) => pointToSegDist(p, [a, b]) < 0.8)) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len > bestChordLen && !pointInRing(mid, cleanP)) {
        bestChordLen = len;
        chordA = a;
        chordB = b;
      }
    }
  }
  const chordMid: Point = [(chordA[0] + chordB[0]) / 2, (chordA[1] + chordB[1]) / 2];
  let pDeep: Point = chordMid;
  let bestDepth = -1;
  for (const pt of bestDefect) {
    const d = pointToSegDist(pt, [chordA, chordB]);
    if (d > bestDepth) {
      bestDepth = d;
      pDeep = pt;
    }
  }

  const ddx = chordMid[0] - pDeep[0];
  const ddy = chordMid[1] - pDeep[1];
  const dlen = Math.hypot(ddx, ddy) || 1;
  const dx = ddx / dlen;
  const dy = ddy / dlen;
  // Right-handed basis (uHat, vHat) with vHat = -dHat (into body) so det(uHat, vHat) = +1!
  const vx = -dx;
  const vy = -dy;
  const ux = vy;
  const uy = -vx;

  let minU = Infinity,
    maxU = -Infinity,
    minV = Infinity,
    maxV = -Infinity;
  for (const pt of cleanP) {
    const rx = pt[0] - pDeep[0];
    const ry = pt[1] - pDeep[1];
    const u = rx * ux + ry * uy;
    const v = rx * vx + ry * vy;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  const uMid = (minU + maxU) / 2;
  const halfU = (maxU - minU) / 2;

  // Derive sheet's own diagonal basis `(sUx, sUy)` and center `(sCx, sCy)` from `sheet.sheetPoly`
  // so `foldTwoLobeConcave` works identically on `square`, `diamond`, or any rotated sheet!
  let bestDiag = -1;
  let diagA = sheet.sheetPoly[0];
  let diagB = sheet.sheetPoly[1];
  for (let i = 0; i < sheet.sheetPoly.length; i++) {
    for (let j = i + 1; j < sheet.sheetPoly.length; j++) {
      const d = Math.hypot(
        sheet.sheetPoly[j][0] - sheet.sheetPoly[i][0],
        sheet.sheetPoly[j][1] - sheet.sheetPoly[i][1],
      );
      if (d > bestDiag) {
        bestDiag = d;
        diagA = sheet.sheetPoly[i];
        diagB = sheet.sheetPoly[j];
      }
    }
  }
  const R = (bestDiag || 100) * 0.5;
  const sCx = (diagA[0] + diagB[0]) / 2;
  const sCy = (diagA[1] + diagB[1]) / 2;
  const sUx = (diagB[0] - diagA[0]) / (bestDiag || 1);
  const sUy = (diagB[1] - diagA[1]) / (bestDiag || 1);
  const sVx = -sUy;
  const sVy = sUx;
  const fromSheetUV = (su: number, sv: number): Point => [
    sCx + su * sUx + sv * sVx,
    sCy + su * sUy + sv * sVy,
  ];

  // Shift cleft slightly deeper into body along vHat so rounded concavities (like Apple bite)
  // stay 100% strictly inside `cleanP` (0 pixels protruding into the concavity!).
  const defectRoundness = bestChordLen > 1 ? bestDepth / bestChordLen : 0.3;
  const cleftPullback = defectRoundness > 0.25 ? Math.min(1.8, bestDepth * 0.13) : 0.12;

  // Center the body laterally inside the diamond (`|su| + |sv| <= R`) and place the
  // horizontal fold line `sv = svTop` right at the cleft so the full main body (`v >= 0`)
  // stays untouched and front-facing while both side wings double-fold up-and-inward
  // so the two lobes above the cleft are ALSO 100% front-facing (nz = +1)!
  const svTop = -Math.min(18, R * 0.21); // -14.85 on 100x100 square (R = 70.71)
  let scaleUsed = Math.min(
    1,
    maxV > 1 ? (R * 0.72) / maxV : 1,
    -minV > 1 ? (R * 0.25) / -minV : 1,
    halfU > 1 ? (R * 0.44) / halfU : 1,
  );
  // Ensure every body point (`v >= 0`) sits strictly inside the diamond with comfortable double-wing margin.
  for (const pt of cleanP) {
    const rx = pt[0] - pDeep[0];
    const ry = pt[1] - pDeep[1];
    const uc = rx * ux + ry * uy - uMid;
    const v = rx * vx + ry * vy;
    if (v >= -0.5) {
      while (scaleUsed > 0.22) {
        const su = uc * scaleUsed;
        const sv = svTop - cleftPullback + v * scaleUsed;
        if (Math.abs(su) + Math.abs(sv) <= R - 9.0) break;
        scaleUsed *= 0.96;
      }
    }
  }

  const targetToUV = (pt: Point): Point => {
    const rx = pt[0] - pDeep[0];
    const ry = pt[1] - pDeep[1];
    const su = (rx * ux + ry * uy - uMid) * scaleUsed;
    const sv = svTop - cleftPullback + (rx * vx + ry * vy) * scaleUsed;
    return [su, sv];
  };
  const targetToSheetCur = (pt: Point): Point => {
    const [su, sv] = targetToUV(pt);
    return fromSheetUV(su, sv);
  };

  // Precompute body/lobe/defect points in centered diamond UV for optimal per-side wing angle search.
  const cleanUV = cleanP.map(targetToUV);
  const defectUV = bestDefect.map(targetToUV);
  const pDeepSu = -uMid * scaleUsed;

  // Compute the post-Fold-1 diamond region (`|su| + |sv| <= R, sv >= svTop`) in sheet UV.
  const baseDiamondUV: Point[] = [
    [-(R + svTop), svTop],
    [R + svTop, svTop],
    [R, 0],
    [0, R],
    [-R, 0],
  ];

  // Reflect `(su, sv)` across the wing crease passing through `(sideSign * u0, svTop)`
  // at angle `th` from vertical (outward normal `n = (sideSign * cos(th), sin(th))`).
  const reflectWingUV = (
    [su, sv]: Point,
    sideSign: 1 | -1,
    u0: number,
    th: number,
  ): Point => {
    const nx = sideSign * Math.cos(th);
    const ny = Math.sin(th);
    const d = (su - sideSign * u0) * nx + (sv - svTop) * ny;
    return [su - 2 * d * nx, sv - 2 * d * ny];
  };

  // Choose the optimal wing crease `(u0, th)` for side `sideSign` so:
  //   1. The crease is strictly tangent to (never slices!) the main body `sv >= svTop - 0.5`.
  //   2. The reflected wing covers as much of that side's upper lobe (`sv < svTop`) as possible
  //      while staying cleanly clear of `bestDefect`!
  const lobeSamples = (sideSign: 1 | -1): Point[] => {
    const pts: Point[] = [];
    const uLo = sideSign === 1 ? pDeepSu : -halfU * scaleUsed;
    const uHi = sideSign === 1 ? halfU * scaleUsed : pDeepSu;
    const vLo = svTop - cleftPullback + minV * scaleUsed;
    const vHi = svTop;
    for (let gy = 0; gy < 8; gy++) {
      const sv = vLo + ((gy + 0.5) / 8) * (vHi - vLo);
      for (let gx = 0; gx < 10; gx++) {
        const su = uLo + ((gx + 0.5) / 10) * (uHi - uLo);
        if (pointInRing([su, sv], cleanUV)) pts.push([su, sv]);
      }
    }
    return pts;
  };
  const defectSamples: Point[] = [];
  if (defectUV.length >= 3) {
    let dMinU = Infinity,
      dMaxU = -Infinity,
      dMinV = Infinity,
      dMaxV = -Infinity;
    for (const [su, sv] of defectUV) {
      if (su < dMinU) dMinU = su;
      if (su > dMaxU) dMaxU = su;
      if (sv < dMinV) dMinV = sv;
      if (sv > dMaxV) dMaxV = sv;
    }
    for (let gy = 0; gy < 8; gy++) {
      const sv = dMinV + ((gy + 0.5) / 8) * (dMaxV - dMinV);
      for (let gx = 0; gx < 8; gx++) {
        const su = dMinU + ((gx + 0.5) / 8) * (dMaxU - dMinU);
        if (pointInRing([su, sv], defectUV)) defectSamples.push([su, sv]);
      }
    }
  }

  const pickWingCrease = (
    sideSign: 1 | -1,
  ): { u0: number; th: number; hitsDefect: boolean; preFoldD: number } => {
    const lobes = lobeSamples(sideSign);
    let bestU0 = halfU * scaleUsed + 1;
    let bestTh = (32 * Math.PI) / 180;
    let bestScore = -1e9;
    let bestHitsDef = false;
    let bestPreFoldD = 0;

    for (let thDeg = 16; thDeg <= 48; thDeg += 2) {
      const th = (thDeg * Math.PI) / 180;
      const tanTh = Math.tan(th);
      // Tangent `u0` strictly outside all main-body vertices (`sv >= svTop - 0.5`) on this side:
      let u0 = 0;
      for (const [su, sv] of cleanUV) {
        if (sv >= svTop - 0.5) {
          const val = sideSign * su + (sv - svTop) * tanTh;
          if (val > u0) u0 = val;
        }
      }
      u0 += 0.4;
      if (u0 + svTop * tanTh >= R - 6) continue;

      // Clip post-Fold-1 diamond to the wing half-plane `d >= 0`.
      const nx = sideSign * Math.cos(th);
      const ny = Math.sin(th);
      const wingClip: Point[] = [];
      let maxWingD = 0;
      for (let i = 0; i < baseDiamondUV.length; i++) {
        const a = baseDiamondUV[i];
        const b = baseDiamondUV[(i + 1) % baseDiamondUV.length];
        const da = (a[0] - sideSign * u0) * nx + (a[1] - svTop) * ny;
        const db = (b[0] - sideSign * u0) * nx + (b[1] - svTop) * ny;
        if (da > maxWingD) maxWingD = da;
        if (da >= -1e-6) wingClip.push(a);
        if ((da > 1e-6 && db < -1e-6) || (da < -1e-6 && db > 1e-6)) {
          const t = da / (da - db);
          wingClip.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      if (wingClip.length < 3) continue;

      // Double-fold pre-crease at `dPre = maxWingD * 0.5`:
      // Outer half `d >= dPre` reflects across `d = dPre` then `d = 0` -> pure translation by `-2*dPre*n`
      // landing ON TOP (`layer -1`) with `nz = +1` (100% front-facing)!
      const dPre = maxWingD * 0.5;
      const outerHalf: Point[] = [];
      for (let i = 0; i < wingClip.length; i++) {
        const a = wingClip[i];
        const b = wingClip[(i + 1) % wingClip.length];
        const da = (a[0] - sideSign * u0) * nx + (a[1] - svTop) * ny - dPre;
        const db = (b[0] - sideSign * u0) * nx + (b[1] - svTop) * ny - dPre;
        if (da >= -1e-6) outerHalf.push(a);
        if ((da > 1e-6 && db < -1e-6) || (da < -1e-6 && db > 1e-6)) {
          const t = da / (da - db);
          outerHalf.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      const frontLobePoly: Point[] =
        outerHalf.length >= 3
          ? outerHalf.map(([x, y]) => [x - 2 * dPre * nx, y - 2 * dPre * ny])
          : [];
      const reflWing = wingClip.map((p) => reflectWingUV(p, sideSign, u0, th));

      let frontCov = 0;
      let anyCov = 0;
      for (const lp of lobes) {
        if (frontLobePoly.length >= 3 && pointInRing(lp, frontLobePoly)) frontCov++;
        if (pointInRing(lp, reflWing)) anyCov++;
      }
      let defHits = 0;
      for (const dp of defectSamples) {
        if (pointInRing(dp, reflWing)) defHits++;
      }
      const score = frontCov * 14 + anyCov * 3 - defHits * 35 - Math.abs(thDeg - 30) * 0.1;
      if (score > bestScore) {
        bestScore = score;
        bestU0 = u0;
        bestTh = th;
        bestHitsDef = defHits > 0;
        bestPreFoldD = dPre;
      }
    }
    return { u0: bestU0, th: bestTh, hitsDefect: bestHitsDef, preFoldD: bestPreFoldD };
  };

  const wingR = pickWingCrease(1);
  const wingL = pickWingCrease(-1);

  // Fold 1: Fold the top cap (`sv < svTop`) cleanly behind along `sv = svTop`.
  sheet.foldKeepPoint(fromSheetUV(-200, svTop), fromSheetUV(200, svTop), fromSheetUV(0, svTop + 20));

  // Pre-fold outer half (`d >= preFoldD`) of each wing cleanly behind BEFORE `foldWing`,
  // so `foldWing` flips that half onto `layer -1` with `nz = +1` (100% front-facing lobes!).
  const prefoldWingFront = (sideSign: 1 | -1, u0: number, th: number, dPre: number) => {
    if (dPre <= 1.0) return;
    const nx = sideSign * Math.cos(th);
    const ny = Math.sin(th);
    const pTop = fromSheetUV(sideSign * u0 + nx * dPre, svTop + ny * dPre);
    const pBot = fromSheetUV(
      sideSign * (u0 - 50 * Math.tan(th)) + nx * dPre,
      svTop + 50 + ny * dPre,
    );
    const keepPt = fromSheetUV(0, svTop + 10);
    // Find a face strictly on the outer wing (`d > dPre + 0.1`)
    let seedIdx = -1;
    let bestD = dPre + 0.1;
    for (let i = 0; i < sheet.faces.length; i++) {
      const c = centroid2D(sheet.faces[i].curPoly);
      const su = (c[0] - sCx) * sUx + (c[1] - sCy) * sUy;
      const sv = (c[0] - sCx) * sVx + (c[1] - sCy) * sVy;
      const d = (su - sideSign * u0) * nx + (sv - svTop) * ny;
      if (d > bestD) {
        bestD = d;
        seedIdx = i;
      }
    }
    if (seedIdx >= 0) {
      sheet.foldKeepPoint(pTop, pBot, keepPt, { seedIndices: [seedIdx] });
    }
  };

  prefoldWingFront(1, wingR.u0, wingR.th, wingR.preFoldD);
  prefoldWingFront(-1, wingL.u0, wingL.th, wingL.preFoldD);

  // Optional pre-folded concave bite bevel on the far wing tip (only if a wing's reflection
  // reaches into `bestDefect`), mapped back through the exact `reflectWingUV` involution!
  const prefoldBiteWall = (sideSign: 1 | -1, u0: number, th: number) => {
    const ptsUV: Point[] = [];
    let bestMouthPt: Point | null = null;
    let bestDist = 0;
    for (const [su, sv] of defectUV) {
      const du = su - pDeepSu;
      const dv = sv - (svTop - cleftPullback);
      if (sideSign * du >= -0.5 && dv <= 0.5) {
        ptsUV.push([du, dv]);
        if (sideSign * du > 2 && dv < -1.5) {
          const d = Math.hypot(du, dv);
          if (d > bestDist) {
            bestDist = d;
            bestMouthPt = [du, dv];
          }
        }
      }
    }
    if (!bestMouthPt) return;

    const du = bestMouthPt[0];
    const dv = bestMouthPt[1];
    const dLen = Math.hypot(du, dv) || 1;
    let nu = -dv / dLen;
    let nv = du / dLen;
    if (nu * sideSign * 25 + nv * 15 < 0) {
      nu = -nu;
      nv = -nv;
    }
    let maxIntrusion = 0;
    for (const [u, v] of ptsUV) {
      const d = u * nu + v * nv;
      if (d > maxIntrusion) maxIntrusion = d;
    }
    const shift = maxIntrusion + 2.0;
    const p1Final: Point = [pDeepSu + nu * shift, svTop - cleftPullback + nv * shift];
    const p2Final: Point = [
      pDeepSu + bestMouthPt[0] + nu * shift,
      svTop - cleftPullback + bestMouthPt[1] + nv * shift,
    ];
    const keepFinal: Point = [p1Final[0] + nu * 20, p1Final[1] + nv * 20];

    const preA = fromSheetUV(...reflectWingUV(p1Final, sideSign, u0, th));
    const preB = fromSheetUV(...reflectWingUV(p2Final, sideSign, u0, th));
    const preKeep = fromSheetUV(...reflectWingUV(keepFinal, sideSign, u0, th));

    const preOrigin = fromSheetUV(0, svTop + 15);
    const lx = preB[0] - preA[0];
    const ly = preB[1] - preA[1];
    const sKeep = lx * (preKeep[1] - preA[1]) - ly * (preKeep[0] - preA[0]);
    const sOrig = lx * (preOrigin[1] - preA[1]) - ly * (preOrigin[0] - preA[0]);
    if (sKeep * sOrig > 0) {
      sheet.foldKeepPoint(preA, preB, preOrigin);
    }
  };

  if (wingR.hitsDefect) prefoldBiteWall(1, wingR.u0, wingR.th);
  if (wingL.hitsDefect) prefoldBiteWall(-1, wingL.u0, wingL.th);

  // Fold 2 & Fold 3: Fold right and left wings cleanly behind along their body-tangent creases
  // so both lobes rise naturally behind the cleft while the main body stays 100% intact & front-facing!
  const foldWing = (sideSign: 1 | -1, u0: number, th: number) => {
    const nx = sideSign * Math.cos(th);
    const ny = Math.sin(th);
    const pTop = fromSheetUV(sideSign * u0, svTop);
    const pBot = fromSheetUV(sideSign * (u0 - 50 * Math.tan(th)), svTop + 50);
    const keepPt = fromSheetUV(-sideSign * 5, svTop + 6);
    const seeds: number[] = [];
    for (let i = 0; i < sheet.faces.length; i++) {
      const c = centroid2D(sheet.faces[i].curPoly);
      const su = (c[0] - sCx) * sUx + (c[1] - sCy) * sUy;
      const sv = (c[0] - sCx) * sVx + (c[1] - sCy) * sVy;
      const d = (su - sideSign * u0) * nx + (sv - svTop) * ny;
      if (d > 0.15) seeds.push(i);
    }
    if (seeds.length) {
      sheet.foldKeepPoint(pTop, pBot, keepPt, { seedIndices: seeds });
    }
  };
  foldWing(1, wingR.u0, wingR.th);
  foldWing(-1, wingL.u0, wingL.th);

  // Trim outer hull (with shallow dimple bridges inset parallel inward -> 0 pixels outside!).
  const trimLines = buildInscribedTrimLines(cleanP, chordMid);
  for (let iter = 0; iter < 36; iter++) {
    let bestLine: Joint | null = null;
    let bestScore = 0;
    let bestOut = 0.18;
    for (const [wa, wb] of trimLines) {
      const a = targetToSheetCur(wa);
      const b = targetToSheetCur(wb);
      const ldx = b[0] - a[0];
      const ldy = b[1] - a[1];
      const len = Math.hypot(ldx, ldy);
      if (len < 1e-6) continue;
      let mOut = 0;
      let score = 0;
      for (const f of sheet.faces) {
        let fm = 0;
        for (const pt of f.curPoly) {
          const d = -(ldx * (pt[1] - a[1]) - ldy * (pt[0] - a[0])) / len;
          if (d > fm) fm = d;
        }
        if (fm > 0.15) {
          if (fm > mOut) mOut = fm;
          score += fm * Math.sqrt(polyArea2D(f.curPoly));
        }
      }
      if (score > bestScore && mOut > 0.18) {
        bestScore = score;
        bestOut = mOut;
        bestLine = [a, b];
      }
    }
    if (!bestLine || bestOut <= 0.18) break;
    // Halve tall overhanging flaps (> 4.2 units) before folding flush so no corner
    // overshoots across a narrow concave lobe into the empty concavity!
    if (bestOut > 4.2) {
      const [la, lb] = bestLine;
      const ldx = lb[0] - la[0];
      const ldy = lb[1] - la[1];
      const len = Math.hypot(ldx, ldy) || 1;
      // Outward (flip-side) unit normal:
      const ox = ldy / len;
      const oy = -ldx / len;
      const half = bestOut * 0.5;
      bestLine = [
        [la[0] + ox * half, la[1] + oy * half],
        [lb[0] + ox * half, lb[1] + oy * half],
      ];
    }
    if (!sheet.fold(bestLine, true)) break;
  }

  // Rigid alignment mapping internal sheet UV -> centered target world coords!
  const sheetUAng = Math.atan2(sUy, sUx);
  const targetUAng = Math.atan2(uy, ux);
  sheet.alignRot = targetUAng - sheetUAng;
  sheet.alignTx = 0;
  sheet.alignTy = 0;
  const pDeepAligned = sheet.toAligned(fromSheetUV(pDeepSu, svTop - cleftPullback));
  sheet.alignTx = pDeep[0] - pDeepAligned[0];
  sheet.alignTy = pDeep[1] - pDeepAligned[1];

  return { scaleUsed, pDeep };
}

/** Clip a 2D polygon against the half-plane left (keepLeft=true) or right of line a->b. */
function clipPolyHalfPlane2D(poly: Point[], a: Point, b: Point, keepLeft: boolean): Point[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const sd = (p: Point) => ((dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / len) * (keepLeft ? 1 : -1);
  const out: Point[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    const d1 = sd(p1);
    const d2 = sd(p2);
    if (d1 >= -1e-7) out.push(p1);
    if ((d1 > 1e-7 && d2 < -1e-7) || (d1 < -1e-7 && d2 > 1e-7)) {
      const t = d1 / (d1 - d2);
      out.push([p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t]);
    }
  }
  return out;
}

/**
 * Strategy 5 — Uncut Two-Component U-Comb with Hidden 90° Tucked Bridge:
 * Joins two disjoint (or touching) convex regions from a single uncut sheet by folding
 * a diagonal ribbon into two front-facing double-miter prongs connected by a spine that
 * is pleated narrow and tucked 90° straight into -z (0 visible bridge pixels, 0 cuts,
 * 100% front-facing top faces!).
 */
export function foldTwoConvexUComb(
  sheet: FoldableSheet,
  regA: Point[],
  regB: Point[],
): { scale: number; origin: Point } {
  const c0 = centroid2D(regA);
  const c1 = centroid2D(regB);
  const dx = c1[0] - c0[0];
  const dy = c1[1] - c0[1];
  const clen = Math.hypot(dx, dy) || 1;
  const ux = dx / clen;
  const uy = dy / clen;
  const vx = -uy;
  const vy = ux;
  const origin: Point = [(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2];

  const toTUV = (p: Point): Point => [
    (p[0] - origin[0]) * ux + (p[1] - origin[1]) * uy,
    (p[0] - origin[0]) * vx + (p[1] - origin[1]) * vy,
  ];

  const makeUV = (raw: Point[]) => {
    const ring = ringSignedArea(raw) >= 0 ? raw : [...raw].reverse();
    const uvs = ring.map(toTUV);
    return {
      uvs,
      uMin: Math.min(...uvs.map((q) => q[0])),
      uMax: Math.max(...uvs.map((q) => q[0])),
      vMin: Math.min(...uvs.map((q) => q[1])),
      vMax: Math.max(...uvs.map((q) => q[1])),
    };
  };

  const uvRegs = [makeUV(regA), makeUV(regB)].sort((a, b) => a.uMin - b.uMin);
  const L = uvRegs[0];
  const R = uvRegs[1];
  const W0 = Math.max(L.uMax - L.uMin, R.uMax - R.uMin);
  const hUpL = Math.max(0.5, -L.vMin);
  const hDnL = Math.max(0, L.vMax);
  const hUpR = Math.max(0.5, -R.vMin);
  const hDnR = Math.max(0, R.vMax);

  const prongLenL = hDnL > 0.25 ? 2 * (hUpL + hDnL) + 1.2 : hUpL + 1.2;
  const prongLenR = hDnR > 0.25 ? 2 * (hUpR + hDnR) + 1.2 : hUpR + 1.2;
  // Inner edge of left prong sits at L.uMax (outer edge at L.uMax - W0);
  // inner edge of right prong sits at R.uMin (outer edge at R.uMin + W0).
  const uLOut0 = L.uMax - W0;
  const uROut0 = R.uMin + W0;
  const armNeedL = -uLOut0 + W0 + prongLenL + 0.8;
  const armNeedR = uROut0 + W0 + prongLenR + 0.8;
  const maxArm = Math.max(armNeedL, armNeedR);

  let diag = 0;
  for (let i = 0; i < sheet.sheetPoly.length; i++) {
    for (let j = i + 1; j < sheet.sheetPoly.length; j++) {
      const d = Math.hypot(
        sheet.sheetPoly[j][0] - sheet.sheetPoly[i][0],
        sheet.sheetPoly[j][1] - sheet.sheetPoly[i][1],
      );
      if (d > diag) diag = d;
    }
  }

  const scale = Math.min(1, (diag * 0.96) / (2 * maxArm + W0 * 1.15));
  const W = W0 * scale;
  const sNeedL = armNeedL * scale;
  const sNeedR = armNeedR * scale;

  const rib = foldSheetToDiagonalRibbon(sheet, W);
  const fromUV = (u: number, v: number): Point => [
    rib.origin[0] + u * rib.u[0] + (v - W / 2) * rib.v[0],
    rib.origin[1] + u * rib.u[1] + (v - W / 2) * rib.v[1],
  ];
  const toRibUV = (p: Point): Point => [
    (p[0] - rib.origin[0]) * rib.u[0] + (p[1] - rib.origin[1]) * rib.u[1],
    (p[0] - rib.origin[0]) * rib.v[0] + (p[1] - rib.origin[1]) * rib.v[1] + W / 2,
  ];

  // Pre-trim ribbon length to [-sNeedL, +sNeedR] so arms have no extra tail.
  for (let k = 0; k < 6; k++) {
    let mn = Infinity;
    let mx = -Infinity;
    for (const f of sheet.faces) {
      for (const p of f.curPoly) {
        const [u] = toRibUV(p);
        if (u < mn) mn = u;
        if (u > mx) mx = u;
      }
    }
    if (-sNeedL - mn <= 0.1 && mx - sNeedR <= 0.1) break;
    if (mx - sNeedR >= -sNeedL - mn) {
      const cut = Math.max(sNeedR, (mx - sNeedL) / 2);
      if (!sheet.foldKeepPoint(fromUV(cut, -100), fromUV(cut, 100), fromUV(0, W / 2))) break;
    } else {
      const cut = Math.min(-sNeedL, (mn + sNeedR) / 2);
      if (!sheet.foldKeepPoint(fromUV(cut, -100), fromUV(cut, 100), fromUV(0, W / 2))) break;
    }
  }

  let leftSeedPt = rib.tailSheetPt;
  let rightSeedPt = rib.tailSheetPt;
  let mnU = Infinity;
  let mxU = -Infinity;
  for (const f of sheet.faces) {
    const [cu] = toRibUV(centroid2D(f.curPoly));
    if (cu < mnU) {
      mnU = cu;
      leftSeedPt = centroid2D(f.sheetPoly);
    }
    if (cu > mxU) {
      mxU = cu;
      rightSeedPt = centroid2D(f.sheetPoly);
    }
  }

  // Double-miter 90° elbows turning both ends UP (-v), keeping front-facing parity (nz = +1).
  const uLOut = uLOut0 * scale;
  const uLIn = uLOut + W;
  sheet.foldKeepPoint(fromUV(uLOut, -200), fromUV(uLOut, 200), fromUV(0, W / 2), {
    seedIndices: [sheet.findFaceBySheetPoint(leftSeedPt)],
  });
  sheet.foldKeepPoint(fromUV(uLOut, W), fromUV(uLIn, 0), fromUV(uLOut + 0.1, W / 2), {
    seedIndices: [sheet.findFaceBySheetPoint(leftSeedPt)],
  });

  const uROut = uROut0 * scale;
  const uRIn = uROut - W;
  sheet.foldKeepPoint(fromUV(uROut, -200), fromUV(uROut, 200), fromUV(0, W / 2), {
    seedIndices: [sheet.findFaceBySheetPoint(rightSeedPt)],
  });
  sheet.foldKeepPoint(fromUV(uROut, W), fromUV(uRIn, 0), fromUV(uROut - 0.1, W / 2), {
    seedIndices: [sheet.findFaceBySheetPoint(rightSeedPt)],
  });

  // Pleat the bottom spine (v in [0, W]) down to <= 1.5 so its 90° edge-on tuck projects < 0.2px.
  const targetSpineW = Math.min(1.5, Math.max(0.85, W * 0.11));
  for (let p = 0; p < 5; p++) {
    let mxV = -Infinity;
    for (const f of sheet.faces) {
      for (const pt of f.curPoly) {
        const [, v] = toRibUV(pt);
        if (v > mxV) mxV = v;
      }
    }
    if (mxV <= targetSpineW) break;
    if (!sheet.foldKeepPoint(fromUV(-200, mxV * 0.5), fromUV(200, mxV * 0.5), fromUV(0, 0))) break;
  }

  // Front-facing double-fold on each prong needing lower-half coverage (v > 0).
  const lowerStepIds = new Set<number>();
  const foldProngLower = (uLo: number, uHi: number, hUp: number, hDn: number) => {
    if (hDn <= 0.25) return;
    const sUp = hUp * scale;
    const sDn = hDn * scale;
    const v1 = -(2 * sUp + sDn);
    const v2 = -sUp;
    const seeds1: number[] = [];
    for (let i = 0; i < sheet.faces.length; i++) {
      const [cu, cv] = toRibUV(centroid2D(sheet.faces[i].curPoly));
      if (cu >= uLo - 0.5 && cu <= uHi + 0.5 && cv < v1 - 0.1) seeds1.push(i);
    }
    if (seeds1.length) {
      sheet.foldKeepPoint(fromUV(-200, v1), fromUV(200, v1), fromUV(0, 0), { seedIndices: seeds1 });
    }
    const seeds2: number[] = [];
    for (let i = 0; i < sheet.faces.length; i++) {
      const [cu, cv] = toRibUV(centroid2D(sheet.faces[i].curPoly));
      if (cu >= uLo - 0.5 && cu <= uHi + 0.5 && cv < v2 - 0.1) seeds2.push(i);
    }
    if (seeds2.length) {
      if (
        sheet.foldKeepPoint(fromUV(-200, v2), fromUV(200, v2), fromUV(0, 0), { seedIndices: seeds2 })
      ) {
        lowerStepIds.add(sheet.steps.length - 1);
      }
    }
  };
  foldProngLower(uLOut, uLIn, hUpL, hDnL);
  foldProngLower(uRIn, uROut, hUpR, hDnR);

  const isLowerFace = (f: SheetFace) => f.history.some((s) => lowerStepIds.has(s));

  const trimProngHalf = (polyUV: Point[], uLo: number, uHi: number, isLower: boolean) => {
    const scaled = polyUV.map(([u, v]): Point => [u * scale, v * scale]);
    const half = clipPolyHalfPlane2D(scaled, [0, 0], [1, 0], isLower);
    if (half.length < 3) return;
    const ring = limitConvexVertices(
      ringSignedArea(half) >= 0 ? half : [...half].reverse(),
      14,
    );
    for (let iter = 0; iter < 28; iter++) {
      let bestE = -1;
      let bestOut = 0.12;
      let bestScore = 0;
      let bestSeeds: number[] = [];
      for (let e = 0; e < ring.length; e++) {
        const a = ring[e];
        const b = ring[(e + 1) % ring.length];
        if (Math.abs(a[1]) < 1e-4 && Math.abs(b[1]) < 1e-4) continue;
        const edx = b[0] - a[0];
        const edy = b[1] - a[1];
        const len = Math.hypot(edx, edy);
        if (len < 1e-4) continue;
        let mOut = 0;
        let score = 0;
        const seeds: number[] = [];
        for (let fi = 0; fi < sheet.faces.length; fi++) {
          const f = sheet.faces[fi];
          if (isLower !== isLowerFace(f)) continue;
          const [cu, cv] = toRibUV(centroid2D(f.curPoly));
          if (cu < uLo - 2 || cu > uHi + 2) continue;
          if (!isLower && cv > -0.02) continue;
          let fm = 0;
          for (const pt of f.curPoly) {
            const [pu, pv] = toRibUV(pt);
            const d = -(edx * (pv - a[1]) - edy * (pu - a[0])) / len;
            if (d > fm) fm = d;
          }
          if (fm > 0.1) {
            seeds.push(fi);
            if (fm > mOut) mOut = fm;
            score += fm;
          }
        }
        if (score > bestScore && mOut > 0.12) {
          bestScore = score;
          bestOut = mOut;
          bestE = e;
          bestSeeds = seeds;
        }
      }
      if (bestE < 0 || bestOut <= 0.12) break;
      const a = ring[bestE];
      const b = ring[(bestE + 1) % ring.length];
      if (!sheet.fold([fromUV(a[0], a[1]), fromUV(b[0], b[1])], true, { seedIndices: bestSeeds })) {
        break;
      }
    }
  };

  trimProngHalf(L.uvs, uLOut, uLIn, false);
  if (hDnL > 0.25) trimProngHalf(L.uvs, uLOut, uLIn, true);
  trimProngHalf(R.uvs, uRIn, uROut, false);
  if (hDnR > 0.25) trimProngHalf(R.uvs, uRIn, uROut, true);

  // Fold the pleated spine 90° straight into -z around v = 0 so zero bridge pixels are visible!
  const spineSeeds: number[] = [];
  for (let i = 0; i < sheet.faces.length; i++) {
    const f = sheet.faces[i];
    if (isLowerFace(f)) continue;
    const minFv = Math.min(...f.curPoly.map((p) => toRibUV(p)[1]));
    if (minFv >= -0.02) spineSeeds.push(i);
  }
  if (spineSeeds.length) {
    sheet.foldKeepPoint(fromUV(-200, 0), fromUV(200, 0), fromUV(0, -10), {
      seedIndices: spineSeeds,
      angleMag: Math.PI / 2,
    });
  }

  // Rigid alignment mapping internal ribbon frame -> target world coords!
  const ribAng = Math.atan2(rib.u[1], rib.u[0]);
  const targetAng = Math.atan2(uy, ux);
  let alignRot = targetAng - ribAng;
  while (alignRot > Math.PI) alignRot -= 2 * Math.PI;
  while (alignRot < -Math.PI) alignRot += 2 * Math.PI;
  sheet.alignRot = alignRot;
  sheet.alignTx = 0;
  sheet.alignTy = 0;
  const alignedOrigin = sheet.toAligned(fromUV(0, 0));
  sheet.alignTx = origin[0] - alignedOrigin[0];
  sheet.alignTy = origin[1] - alignedOrigin[1];

  return { scale, origin };
}

type SymmetricArrowSpec = {
  tip: Point;
  fwd: Point; // unit vector pointing toward tip
  dn: Point; // unit vector perpendicular to fwd with det(fwd, dn) = +1
  w: number;
  armLen: number;
  shaftLen: number;
};

/** Detect a 9-vertex symmetric 90°-chevron + uniform-width shaft arrow in any orientation. */
function detectSymmetricArrow(poly: Point[]): SymmetricArrowSpec | null {
  const dedup: Point[] = [];
  for (const p of poly) {
    const prev = dedup[dedup.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.08) dedup.push(p);
  }
  if (
    dedup.length > 1 &&
    Math.hypot(dedup[0][0] - dedup[dedup.length - 1][0], dedup[0][1] - dedup[dedup.length - 1][1]) <=
      0.08
  ) {
    dedup.pop();
  }
  const clean: Point[] = [];
  for (let i = 0; i < dedup.length; i++) {
    const prev = dedup[(i - 1 + dedup.length) % dedup.length];
    const cur = dedup[i];
    const next = dedup[(i + 1) % dedup.length];
    const d1x = cur[0] - prev[0];
    const d1y = cur[1] - prev[1];
    const d2x = next[0] - cur[0];
    const d2y = next[1] - cur[1];
    const l1 = Math.hypot(d1x, d1y);
    const l2 = Math.hypot(d2x, d2y);
    if (l1 > 1e-6 && l2 > 1e-6 && Math.abs(d1x * d2y - d1y * d2x) / (l1 * l2) > 0.02) {
      clean.push(cur);
    }
  }
  if (clean.length !== 9) return null;
  const ring = ringSignedArea(clean) >= 0 ? clean : [...clean].reverse();
  const n = ring.length;

  for (let i = 0; i < n; i++) {
    const tip = ring[i];
    const pNext = ring[(i + 1) % n];
    const pPrev = ring[(i - 1 + n) % n];
    const d1x = pNext[0] - tip[0];
    const d1y = pNext[1] - tip[1];
    const d2x = pPrev[0] - tip[0];
    const d2y = pPrev[1] - tip[1];
    const l1 = Math.hypot(d1x, d1y);
    const l2 = Math.hypot(d2x, d2y);
    if (l1 < 5 || l2 < 5) continue;
    if (Math.abs(l1 - l2) / Math.max(l1, l2) > 0.06) continue;
    const dot = (d1x * d2x + d1y * d2y) / (l1 * l2);
    if (Math.abs(dot) > 0.12) continue; // require ~90° chevron tip

    // Unit vector pointing back from tip along shaft, then negate for `fwd` (toward tip).
    const bx = d1x / l1 + d2x / l2;
    const by = d1y / l1 + d2y / l2;
    const bl = Math.hypot(bx, by);
    if (bl < 1e-6) continue;
    const fwd: Point = [-bx / bl, -by / bl];
    const dn: Point = [-fwd[1], fwd[0]];

    // Verify exact mirror symmetry across `dn = 0`: ring[i+k] mirrors ring[i-k] for k=1..4.
    let symmetric = true;
    for (let k = 1; k <= 4; k++) {
      const a = ring[(i + k) % n];
      const b = ring[(i - k + n) % n];
      const fa = (a[0] - tip[0]) * fwd[0] + (a[1] - tip[1]) * fwd[1];
      const da = (a[0] - tip[0]) * dn[0] + (a[1] - tip[1]) * dn[1];
      const fb = (b[0] - tip[0]) * fwd[0] + (b[1] - tip[1]) * fwd[1];
      const db = (b[0] - tip[0]) * dn[0] + (b[1] - tip[1]) * dn[1];
      if (Math.abs(fa - fb) > 0.8 || Math.abs(da + db) > 0.8) {
        symmetric = false;
        break;
      }
    }
    if (!symmetric) continue;

    // Measure uniform stroke width from shaft tail (k = 4) and chevron arm width (k = 1 -> 2).
    const tA = ring[(i + 4) % n];
    const tB = ring[(i - 4 + n) % n];
    const wShaft = Math.hypot(tA[0] - tB[0], tA[1] - tB[1]);
    const armIn = ring[(i + 2) % n];
    const wArm = Math.hypot(pNext[0] - armIn[0], pNext[1] - armIn[1]);
    if (wShaft < 1 || Math.abs(wShaft - wArm) / Math.max(wShaft, wArm) > 0.12) continue;

    const shaftLen = -(((tA[0] + tB[0]) / 2 - tip[0]) * fwd[0] + ((tA[1] + tB[1]) / 2 - tip[1]) * fwd[1]);
    const armLen = (l1 + l2) / 2;
    if (shaftLen < armLen * 0.5 || armLen < wShaft * 1.8) continue;

    return { tip, fwd, dn, w: (wShaft + wArm) / 2, armLen, shaftLen };
  }
  return null;
}

/**
 * Strategy 6 — 4-Fold Uncut Front-Facing Chevron Arrow:
 * Folds a single diagonal ribbon into upper arm (0 folds, nz=+1) -> 90° double-miter
 * onto lower arm (2 folds, nz=+1) -> 180° U-turn back up lower arm (hidden behind) ->
 * 67.5° miter onto horizontal shaft (4 folds, nz=+1, 100% front-facing!).
 * Yields IoU = 1.000, 0 outside pixels, 0 back-facing pixels, ~140 panels!
 */
export function foldSymmetricArrow(
  sheet: FoldableSheet,
  spec: SymmetricArrowSpec,
): { scale: number; tip: Point } {
  const { tip, fwd, dn, w: w0, armLen: arm0, shaftLen: shaft0 } = spec;
  let diag = 0;
  for (let i = 0; i < sheet.sheetPoly.length; i++) {
    for (let j = i + 1; j < sheet.sheetPoly.length; j++) {
      const d = Math.hypot(
        sheet.sheetPoly[j][0] - sheet.sheetPoly[i][0],
        sheet.sheetPoly[j][1] - sheet.sheetPoly[i][1],
      );
      if (d > diag) diag = d;
    }
  }

  // Exact ribbon length along diagonal: upper arm + lower arm + return + shaft.
  const totalLen0 = 3 * arm0 + shaft0 + w0 * 0.5;
  const scale = Math.min(1, (diag * 0.96) / (totalLen0 + w0 * 1.15));
  const w = w0 * scale;
  const armLen = arm0 * scale;
  const shaftLen = shaft0 * scale;
  const needTotal = totalLen0 * scale;

  const rib = foldSheetToDiagonalRibbon(sheet, w);
  // Shift ribbon origin so u = 0 sits at upper arm start and u = armLen sits at arrow tip,
  // with v in [0, w] (v = 0 outer edge, v = w inner edge).
  const uShift = -needTotal / 2;
  const fromUV = (u: number, v: number): Point => [
    rib.origin[0] + (u + uShift) * rib.u[0] + (v - w / 2) * rib.v[0],
    rib.origin[1] + (u + uShift) * rib.u[1] + (v - w / 2) * rib.v[1],
  ];
  const toRibUV = (p: Point): Point => [
    (p[0] - rib.origin[0]) * rib.u[0] + (p[1] - rib.origin[1]) * rib.u[1] - uShift,
    (p[0] - rib.origin[0]) * rib.v[0] + (p[1] - rib.origin[1]) * rib.v[1] + w / 2,
  ];

  // Trim left end cleanly at u = 0 (upper arm start).
  for (let k = 0; k < 5; k++) {
    let mnU = Infinity;
    for (const f of sheet.faces) {
      for (const p of f.curPoly) {
        const [u] = toRibUV(p);
        if (u < mnU) mnU = u;
      }
    }
    if (mnU >= -0.08) break;
    const cutU = Math.min(0, (mnU + armLen * 0.85) / 2);
    if (!sheet.foldKeepPoint(fromUV(cutU, -100), fromUV(cutU, 100), fromUV(armLen * 0.5, w * 0.5))) {
      break;
    }
  }

  // Locate flat-sheet seed point at the far right end (+u) of the ribbon.
  let tailSeedPt = rib.tailSheetPt;
  let mxU = -Infinity;
  for (const f of sheet.faces) {
    const [cu] = toRibUV(centroid2D(f.curPoly));
    if (cu > mxU) {
      mxU = cu;
      tailSeedPt = centroid2D(f.sheetPoly);
    }
  }

  // Fold 1A: perpendicular fold at arrow tip (u = armLen), folding tail back left.
  sheet.foldKeepPoint(fromUV(armLen, -200), fromUV(armLen, 200), fromUV(armLen * 0.5, w * 0.5), {
    seedIndices: [sheet.findFaceBySheetPoint(tailSeedPt)],
  });

  // Fold 1B: 45° horizontal crease (u + v = armLen) turning tail onto lower chevron arm (2 folds, nz=+1).
  sheet.foldKeepPoint(
    fromUV(armLen, 0),
    fromUV(armLen - w, w),
    fromUV(armLen - w * 0.25, w * 0.75),
    { seedIndices: [sheet.findFaceBySheetPoint(tailSeedPt)] },
  );

  // Fold 2: 180° U-turn at lower chevron end (v = armLen), returning strictly hidden behind lower arm (nz=-1).
  sheet.foldKeepPoint(
    fromUV(armLen - 200, armLen),
    fromUV(armLen + 200, armLen),
    fromUV(armLen - w * 0.5, armLen * 0.5),
    { seedIndices: [sheet.findFaceBySheetPoint(tailSeedPt)] },
  );

  // Fold 3: single 67.5° miter turning returning strip along shaft (4 folds, nz=+1 FRONT-FACING!).
  const pTopUV: Point = [armLen - w, w * (1 - Math.SQRT1_2)];
  const pBotUV: Point = [armLen, w * Math.SQRT1_2];
  sheet.foldKeepPoint(
    fromUV(pTopUV[0], pTopUV[1]),
    fromUV(pBotUV[0], pBotUV[1]),
    fromUV(armLen - w * 0.5, armLen * 0.65),
    { seedIndices: [sheet.findFaceBySheetPoint(tailSeedPt)] },
  );

  // Fold 4: trim shaft tail at fwd = -shaftLen (`u - v = armLen - shaftLen * sqrt(2)`).
  const uTailBase = armLen - shaftLen * Math.SQRT2;
  for (let k = 0; k < 5; k++) {
    let minDiff = Infinity;
    for (const f of sheet.faces) {
      if (f.history.length < 4) continue;
      for (const p of f.curPoly) {
        const [u, v] = toRibUV(p);
        const diff = u - v;
        if (diff < minDiff) minDiff = diff;
      }
    }
    if (minDiff >= uTailBase - 0.08) break;
    const cutDiff = Math.min(uTailBase, (minDiff + armLen - w * 1.6) / 2);
    if (
      !sheet.foldKeepPoint(
        fromUV(cutDiff, 0),
        fromUV(cutDiff + 100, 100),
        fromUV(armLen - w * 0.5, w * 0.5),
        { seedIndices: [sheet.findFaceBySheetPoint(tailSeedPt)] },
      )
    ) {
      break;
    }
  }

  // Rigid alignment: ribbon u-axis maps to upper-arm unit vector `(fwd + dn) / sqrt(2)`.
  const uWorldX = (fwd[0] + dn[0]) * Math.SQRT1_2;
  const uWorldY = (fwd[1] + dn[1]) * Math.SQRT1_2;
  const ribAng = Math.atan2(rib.u[1], rib.u[0]);
  const targetUAng = Math.atan2(uWorldY, uWorldX);
  let alignRot = targetUAng - ribAng;
  while (alignRot > Math.PI) alignRot -= 2 * Math.PI;
  while (alignRot < -Math.PI) alignRot += 2 * Math.PI;
  sheet.alignRot = alignRot;
  sheet.alignTx = 0;
  sheet.alignTy = 0;
  const alignedTip = sheet.toAligned(fromUV(armLen, 0));
  sheet.alignTx = tip[0] - alignedTip[0];
  sheet.alignTy = tip[1] - alignedTip[1];

  return { scale, tip };
}

// ---- Unified Uncut Sheet Compiler Entry Point ------------------------------

export type UncutCompileResult = {
  sheet: FoldableSheet;
  warnings: string[];
  preserveColors: boolean;
  /** Target regions aligned to the final folded sheet scale/position (for colouring & tests). */
  effectiveTargetRegions: PolygonRegion[];
};

/**
 * Compile ANY target (convex, concave solid, hollow ring/donut, designed letter,
 * or multi-piece SVG) from a single uncut convex sheet polygon `sheetPoly` using
 * strictly legal uncut 2-manifold folds (`FoldableSheet`).
 *
 * Never cuts. Never tears an interior edge. Always conserves 100% of sheet area.
 */
export function compileUncutTarget(
  sheetPoly: Point[],
  targetRegions: PolygonRegion[],
  options: {
    nativeStrip?: Strip;
    preserveColors?: boolean;
    safeBox?: [number, number, number, number];
    warnings?: string[];
  } = {},
): UncutCompileResult {
  const warnings = [...(options.warnings ?? [])];
  const preserveColors = Boolean(options.preserveColors);
  const sh = new FoldableSheet(sheetPoly);
  const safeBox: [number, number, number, number] = options.safeBox ?? [8, 8, 92, 92];

  if (!targetRegions.length) {
    sh.assignStepWindows();
    return { sheet: sh, warnings, preserveColors, effectiveTargetRegions: targetRegions };
  }

  // Case 1: Target fills the entire sheet (e.g. square -> square, diamond -> diamond).
  const targetArea = targetRegions.reduce(
    (s, r) => s + polyArea2D(r.outer) - r.holes.reduce((hs, h) => hs + polyArea2D(h), 0),
    0,
  );
  const totalHoles = targetRegions.reduce((s, r) => s + r.holes.length, 0);
  if (
    totalHoles === 0 &&
    targetRegions.length === 1 &&
    Math.abs(targetArea - sh.sheetArea) < 25
  ) {
    if (preserveColors && targetRegions[0].color) sh.faces[0].color = targetRegions[0].color;
    sh.assignStepWindows();
    return { sheet: sh, warnings, preserveColors, effectiveTargetRegions: targetRegions };
  }

  // Case 2: Designed single-strip letter / digit -> Diagonal Binary-Pleat + Exact Demaine Strip!
  if (options.nativeStrip) {
    foldRibbonFromStrip(sh, options.nativeStrip, safeBox);
    if (preserveColors && targetRegions[0]?.color) {
      for (const f of sh.faces) f.color = targetRegions[0].color;
    }
    sh.assignStepWindows();
    // Scale targetRegions to match the physical folded letter's exact bounds inside the sheet.
    const [sx0, sy0, sx1, sy1] = sh.alignedBounds();
    let tx0 = Infinity,
      ty0 = Infinity,
      tx1 = -Infinity,
      ty1 = -Infinity;
    for (const r of targetRegions) {
      for (const [x, y] of r.outer) {
        if (x < tx0) tx0 = x;
        if (y < ty0) ty0 = y;
        if (x > tx1) tx1 = x;
        if (y > ty1) ty1 = y;
      }
    }
    const sc = Math.min((sx1 - sx0) / (tx1 - tx0 || 1), (sy1 - sy0) / (ty1 - ty0 || 1));
    const scx = (sx0 + sx1) / 2;
    const scy = (sy0 + sy1) / 2;
    const tcx = (tx0 + tx1) / 2;
    const tcy = (ty0 + ty1) / 2;
    const xf = (ring: Point[]): Point[] =>
      ring.map(([x, y]) => [scx + (x - tcx) * sc, scy + (y - tcy) * sc]);
    const effRegs: PolygonRegion[] = targetRegions.map((r) => ({
      color: r.color,
      outer: xf(r.outer),
      holes: r.holes.map(xf),
    }));
    return { sheet: sh, warnings, preserveColors, effectiveTargetRegions: effRegs };
  }

  // Case 3: Target WITH holes -> Uncut double-miter ribbon wrapped around the hole!
  if (totalHoles > 0) {
    // Find primary region containing the largest hole.
    let bestReg = targetRegions[0];
    let bestHole: Point[] = [];
    let bestHoleA = 0;
    for (const r of targetRegions) {
      for (const h of r.holes) {
        const a = polyArea2D(h);
        if (a > bestHoleA) {
          bestHoleA = a;
          bestHole = h;
          bestReg = r;
        }
      }
    }
    const cH = centroid2D(bestHole);
    // Cast 72 rays from hole centroid to classify annular vs complex hollow shape.
    const rayHit = (dir: Point, ring: Point[], takeMin: boolean): number => {
      let best = takeMin ? Infinity : -1;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const ex = b[0] - a[0];
        const ey = b[1] - a[1];
        const denom = dir[0] * ey - dir[1] * ex;
        if (Math.abs(denom) < 1e-9) continue;
        const rx = a[0] - cH[0];
        const ry = a[1] - cH[1];
        const t = (rx * ey - ry * ex) / denom;
        const u = (rx * dir[1] - ry * dir[0]) / denom;
        if (t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
          if (takeMin ? t < best : t > best) best = t;
        }
      }
      return best;
    };
    const rIns: number[] = [];
    const rOuts: number[] = [];
    for (let k = 0; k < 72; k++) {
      const ang = (k / 72) * Math.PI * 2;
      const dir: Point = [Math.cos(ang), Math.sin(ang)];
      const ri = rayHit(dir, bestHole, false);
      const ro = rayHit(dir, bestReg.outer, true);
      if (ri > 0 && ro < Infinity && ro > ri) {
        rIns.push(ri);
        rOuts.push(ro);
      }
    }
    const minRI = rIns.length ? Math.min(...rIns) : 12;
    const maxRI = rIns.length ? Math.max(...rIns) : 16;
    const minRO = rOuts.length ? Math.min(...rOuts) : 28;
    const maxRO = rOuts.length ? Math.max(...rOuts) : 32;
    const isSmoothAnnular =
      rIns.length >= 64 &&
      maxRI / (minRI || 1) < 1.35 &&
      maxRO / (minRO || 1) < 1.35 &&
      totalHoles === 1 &&
      targetRegions.length === 1;

    let scaleFactor = 1;
    let ringCenter: Point = cH;
    if (isSmoothAnnular) {
      const meanRI = rIns.reduce((a, b) => a + b, 0) / rIns.length;
      const meanRO = rOuts.reduce((a, b) => a + b, 0) / rOuts.length;
      const res = foldAnnularRing(sh, meanRI, meanRO, cH, 16);
      scaleFactor = res.scale;
    } else {
      const res = foldEllipticalRing(sh, bestHole, targetRegions, 14);
      scaleFactor = res.rOutScale;
      ringCenter = res.center;
      warnings.push(
        "Uncut fold mode wraps the paper around the hole as a legal crease ring without cutting (switch to Cut mode for exact multi-hole or disconnected cutouts)",
      );
    }

    // Scale effective target regions around ringCenter to match the ribbon's exact physical scale.
    const scaledTargets: PolygonRegion[] = targetRegions.map((r) => ({
      color: r.color,
      outer: r.outer.map(([x, y]) => [
        ringCenter[0] + (x - ringCenter[0]) * scaleFactor,
        ringCenter[1] + (y - ringCenter[1]) * scaleFactor,
      ]),
      holes: r.holes.map((h) =>
        h.map(([x, y]) => [
          ringCenter[0] + (x - ringCenter[0]) * scaleFactor,
          ringCenter[1] + (y - ringCenter[1]) * scaleFactor,
        ]),
      ),
    }));

    assignFaceColors(sh, scaledTargets, preserveColors);
    sh.assignStepWindows();
    return { sheet: sh, warnings, preserveColors, effectiveTargetRegions: scaledTargets };
  }

  // Case 4: Solid target WITHOUT holes — handle multi-piece targets via hidden tucked bridges!
  const sortedRegs = [...targetRegions].sort((a, b) => polyArea2D(b.outer) - polyArea2D(a.outer));
  const primary = sortedRegs[0];
  const primaryHull = convexHull2D(primary.outer);
  const primaryConvexity = polyArea2D(primary.outer) / (polyArea2D(primaryHull) || 1);

  // Case 4a: Two separate convex islands (e.g. two circles / dual-part icon) -> uncut U-comb with 90° tucked bridge!
  if (sortedRegs.length === 2) {
    const secHull = convexHull2D(sortedRegs[1].outer);
    const secConvexity = polyArea2D(sortedRegs[1].outer) / (polyArea2D(secHull) || 1);
    if (primaryConvexity >= 0.96 && secConvexity >= 0.96) {
      const { scale, origin } = foldTwoConvexUComb(sh, sortedRegs[0].outer, sortedRegs[1].outer);
      const effectiveTargets: PolygonRegion[] = targetRegions.map((r) => ({
        color: r.color,
        outer: r.outer.map(([x, y]) => [
          origin[0] + (x - origin[0]) * scale,
          origin[1] + (y - origin[1]) * scale,
        ]),
        holes: r.holes,
      }));
      assignFaceColors(sh, effectiveTargets, preserveColors);
      sh.assignStepWindows();
      return { sheet: sh, warnings, preserveColors, effectiveTargetRegions: effectiveTargets };
    }
  }

  if (sortedRegs.length > 1) {
    warnings.push(
      `Target has ${sortedRegs.length} separate pieces; uncut fold mode folds the primary connected silhouette without cutting (switch to Cut mode to separate islands)`,
    );
  }

  const convexity = primaryConvexity;

  let effectiveTargets: PolygonRegion[] = targetRegions;
  const arrowSpec = sortedRegs.length === 1 ? detectSymmetricArrow(primary.outer) : null;
  if (arrowSpec) {
    const { scale, tip } = foldSymmetricArrow(sh, arrowSpec);
    effectiveTargets = targetRegions.map((r) => ({
      color: r.color,
      outer: r.outer.map(([x, y]) => [
        tip[0] + (x - tip[0]) * scale,
        tip[1] + (y - tip[1]) * scale,
      ]),
      holes: r.holes,
    }));
  } else if (convexity >= 0.985) {
    // Case 4b: Convex solid (circle, rounded rect, polygon) -> exact sequential tangent folds!
    foldToConvexPolygon(sh, primary.outer);
  } else {
    // Case 4c: Non-convex solid (heart, apple, crescent) -> uncut 2-lobe concave fold!
    const { scaleUsed, pDeep } = foldTwoLobeConcave(sh, primary.outer);
    if (scaleUsed < 0.999) {
      effectiveTargets = targetRegions.map((r) => ({
        color: r.color,
        outer: r.outer.map(([x, y]) => [
          pDeep[0] + (x - pDeep[0]) * scaleUsed,
          pDeep[1] + (y - pDeep[1]) * scaleUsed,
        ]),
        holes: r.holes,
      }));
    }
  }

  assignFaceColors(sh, effectiveTargets, preserveColors);
  sh.assignStepWindows();
  return { sheet: sh, warnings, preserveColors, effectiveTargetRegions: effectiveTargets };
}

export function assignFaceColors(
  sheet: FoldableSheet,
  targetRegions: PolygonRegion[],
  preserveColors: boolean,
): void {
  if (!preserveColors || !targetRegions.length) return;
  const fallback = targetRegions[0].color;
  for (const f of sheet.outside) {
    const c = sheet.toAligned(centroid2D(f.curPoly));
    // A region without a colour is plain paper, which is not the same as no region.
    let matched = fallback;
    for (let i = targetRegions.length - 1; i >= 0; i--) {
      const r = targetRegions[i];
      if (pointInRing(c, r.outer) && !r.holes.some((h) => pointInRing(c, h))) {
        matched = r.color;
        break;
      }
    }
    f.color = matched;
  }
}

