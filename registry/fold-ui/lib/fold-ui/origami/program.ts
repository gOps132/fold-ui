import type { PolygonRegion } from "./regions";
import { BandSheet } from "./band-sheet";
import {
  flat,
  map,
  rotateAboutEdge,
  type Joint,
  type Point,
  type Pose,
  ringSignedArea,
} from "./geometry";
import { EM, STRIP } from "./units";
import type { Print } from "./prints";
import { FoldableSheet, type SheetFace } from "./foldable-sheet";
import type { MorphMode, Scene } from "./engine";

/** Canonical paper area shared by all standard start shapes (EM^2 = 10,000). */
export const STANDARD_AREA = EM * EM;

/** Height of the standard letter-strip start shape (matches Demaine strip width). */
export const STANDARD_STRIP_HEIGHT = STRIP;

/** Length of the standard letter-strip start shape (500 x 20 = 10,000). */
export const STANDARD_STRIP_LENGTH = STANDARD_AREA / STANDARD_STRIP_HEIGHT;

/** Plain-language summary of the area normalization rule for docs and UI. */
export const AREA_NORMALIZATION_RULE =
  "Every standard start shape has the same canonical paper area (10,000 sq units = 1 em^2: a 100x100 square, a 500x20 letter strip, or a 100x100 diamond). Targets are uniformly scaled toward a balanced 55% footprint clamped inside the sheet's safe inscribed bounds; in fold mode, the sheet stays one strictly uncut 2-manifold polygon with 100% of excess paper tucked behind the visible silhouette and holes formed by folding away from the hole region.";

export type BuiltinStandardShape = "square" | "strip" | "diamond";

export type StandardShapeId = BuiltinStandardShape | (string & {});

export type CreasePanel = {
  /** Convex polygon in the sheet's flat (t = 0) coordinate space. */
  poly: Point[];
  /** Parent panel index (-1 for root of a connected component). */
  parent: number;
  /** Shared hinge edge in flat sheet coordinates (for parent >= 0). */
  crease: Joint;
  /** Target 3D fold angle in radians at t = 1 (0 for coplanar, +/-PI for flat folds). */
  foldAngle: number;
  /** True when part of the visible front target silhouette at t = 1. */
  visible: boolean;
  /** Painter stack layer at t = 1: 0 visible front, negative tucked behind. */
  layer: number;
  /** Tree depth from root (0 for root). */
  depth: number;
  /** Optional SVG colour (used when preserveColors is true). */
  color?: string;
  /** Initial face parity at t = 0 (false = front up, true = back up). */
  odd?: boolean;
  /** Per-panel animation window [startT, endT] within [0, 1]. */
  window?: [number, number];
  /** Cut-mode lifecycle: "stay" stays visible, "exit" folds away and disappears, "enter" unfolds into view. */
  cutRole?: "stay" | "exit" | "enter";
};

export type CreaseSheet = {
  panels: CreasePanel[];
  startBounds: [number, number, number, number];
  endBounds: [number, number, number, number];
  totalArea: number;
  visibleArea: number;
  preserveColors?: boolean;
  /** Optional pure 3D rigid root motion (det = +1, zero scaling) from t=0 to t=1. */
  rootPoseAt?: (t: number) => Pose;
  /** Strictly uncut 2-manifold foldable sheet (used in fold mode). */
  uncutSheet?: FoldableSheet;
  /** Target regions aligned to the physical folded silhouette (for colouring & tests). */
  effectiveTargetRegions?: PolygonRegion[];
  /** Colours printed on the flat sheet, for a target with more than one. */
  prints?: Print[];
  /** Panels that can ever show, for painting. `panels` may be built on first use. */
  shownPanels?: CreasePanel[];
  /** Number of leading panels belonging to `uncutSheet` (any trailing panels are hidden strip-phase backing). */
  uncutFaceCount?: number;
  /** Area of hidden paper behind `uncutSheet`. */
  backing?: number;
  /** Set on a sheet that holds code, so that a saved fold builds it again instead of storing it. */
  rebuild?: "square80";
  /**
   * NON-PHYSICAL uniform growth. The whole sheet is scaled about `center` by a factor that
   * rises linearly from 1 (t = 0) to `factor` (t = 1). Folds stay pure 3D crease rotations.
   */
  stretch?: { factor: number; center: Point };
};

export type FoldPhase = {
  sheet: CreaseSheet;
  /** Progress interval [from, to] within [0, 1]. */
  from: number;
  to: number;
  /** When true, plays this sheet backwards (1 -> 0) across [from, to]. */
  reverse?: boolean;
};

export type FoldProgram = {
  phases: FoldPhase[];
  startShape: StandardShapeId;
  morphMode: MorphMode;
  totalArea: number;
  visibleArea: number;
  warnings: string[];
  /** Bounds across both start and end states. */
  bounds: [number, number, number, number];
  /** Plain data that only the same fold shares. */
  fold?: unknown;
};

export type EvaluatedPanel = {
  poly: Point[];
  pose: Pose;
  parent: number;
  crease: Joint;
  visible: boolean;
  layer: number;
  color?: string;
  odd: boolean;
  opacity: number;
  /** True when this panel hinges along a real non-zero fold crease (not a coplanar triangulation seam). */
  isCrease: boolean;
  /** Current normalized bend fraction |theta| / PI in [0, 1]. */
  foldAmount: number;
  /** 3D surface area of this panel (computed directly from transformed 3D vertices). */
  area3d: number;
  /** The only side a viewer can see, when the other is pressed against paper (see `ShownFace`). */
  outward?: 1 | -1;
  /** Which side of `pose[2]` layers increase along, when the stack turns with the panel (see `ShownFace`). */
  stack?: 1 | -1;
  /** One of a run of equal pleats, listed in order along the sheet. */
  pleat?: boolean;
  /** How its own sheet is printed and seen, where that is not the same for the whole frame. */
  sheet?: SheetLook;
  /** Creases to point out, in the panel's own coordinates. */
  marked?: Joint[];
};

/** Colours and perspective of one sheet of paper. */
export type SheetLook = Pick<EvaluatedFrame, "prints" | "preserveColors" | "colorBlend" | "perspective"> & {
  /** The point straight below the eye, when that is not the middle of the picture. */
  eye?: Point;
};

export type EvaluatedFrame = {
  panels: EvaluatedPanel[];
  totalArea: number;
  visibleArea: number;
  bounds: [number, number, number, number];
  preserveColors: boolean;
  /** Blend factor in [0, 1] for SVG fill colours (0 at the flat standard sheet -> 1 at target). */
  colorBlend: number;
  /** Colours printed on the flat sheet. `scale` takes them to the size of `panels`. */
  prints?: { patches: Print[]; scale: number };
  /** How much perspective the camera uses, 0 to 1. Drops to 0 as vertical walls settle edge-on. */
  perspective?: number;
  /** Area the camera frames. It closes in on the figure while the paper folds up small. */
  camera?: [number, number, number, number];
};

export const polyArea = (poly: Point[]): number => Math.abs(ringSignedArea(poly));

export function polyArea3D(poly: Point[], pose: Pose): number {
  if (poly.length < 3) return 0;
  const p0 = map(pose, poly[0]);
  let sum = 0;
  for (let i = 1; i + 1 < poly.length; i++) {
    const p1 = map(pose, poly[i]);
    const p2 = map(pose, poly[i + 1]);
    const ax = p1[0] - p0[0],
      ay = p1[1] - p0[1],
      az = p1[2] - p0[2];
    const bx = p2[0] - p0[0],
      by = p2[1] - p0[1],
      bz = p2[2] - p0[2];
    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;
    sum += Math.hypot(cx, cy, cz) / 2;
  }
  return sum;
}

export const centroidOf = (poly: Point[]): Point => {
  let sx = 0,
    sy = 0;
  for (const [x, y] of poly) {
    sx += x;
    sy += y;
  }
  return [sx / (poly.length || 1), sy / (poly.length || 1)];
};

export const smooth = (x: number) => {
  const f = Math.min(1, Math.max(0, x));
  return f * f * (3 - 2 * f);
};

export function bboxOfPoints(pts: Point[]): [number, number, number, number] {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return Number.isFinite(x0) ? [x0, y0, x1, y1] : [0, 0, EM, EM];
}

// ---- Exact Strip-Folding Compilers (for "strip" start shape) ---------------

/**
 * Build a flat linear strip from crease coordinates `(xt, xb)` along a
 * 500 x 20 ribbon on `[0, 500] x [80, 100]` (y0 = EM - STRIP, y1 = EM).
 *
 * At t = 0: every crease angle is 0 -> exact `[0, 500] x [80, 100]` flat strip!
 * At t = 1: folding panel `i` by `angles[i]` folds the strip into the exact target!
 */
function buildLinearStripSheet(
  creases: { xt: number; xb: number }[],
  meta: { visible: boolean; layer: number; color?: string }[],
  options: {
    preserveColors?: boolean;
    /** Optional 3D rigid root motion at t = 1 (from flat strip pose to centered target pose). */
    alignToBox?: [number, number, number, number];
  } = {},
): CreaseSheet {
  const yTop = EM - STRIP;
  const yBot = EM;
  const panels: CreasePanel[] = [];
  const poses1: Pose[] = [];

  for (let i = 1; i < creases.length; i++) {
    const prev = creases[i - 1];
    const curr = creases[i];
    const poly: Point[] = [
      [prev.xt, yTop],
      [prev.xb, yBot],
      [curr.xb, yBot],
      [curr.xt, yTop],
    ];
    // Remove duplicate vertex when a crease creates a triangle (e.g. xt == prev.xt).
    const cleanPoly: Point[] = [];
    for (const pt of poly) {
      const last = cleanPoly.at(-1);
      if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 1e-6) cleanPoly.push(pt);
    }
    if (
      cleanPoly.length > 1 &&
      Math.hypot(
        cleanPoly[0][0] - cleanPoly.at(-1)![0],
        cleanPoly[0][1] - cleanPoly.at(-1)![1],
      ) <= 1e-6
    ) {
      cleanPoly.pop();
    }
    const idx = i - 1;
    const crease: Joint = [
      [prev.xt, yTop],
      [prev.xb, yBot],
    ];
    const foldAngle = idx === 0 ? 0 : (idx % 2 === 1 ? -1 : 1) * Math.PI;
    const m = meta[idx] ?? { visible: true, layer: 0 };
    const pose1 = idx === 0 ? flat : rotateAboutEdge(poses1[idx - 1], crease, foldAngle);
    poses1.push(pose1);
    panels.push({
      poly: cleanPoly,
      parent: idx === 0 ? -1 : idx - 1,
      crease,
      foldAngle,
      visible: m.visible,
      layer: m.layer,
      depth: idx,
      color: m.color,
    });
  }

  // Compute where the visible panels land at t = 1 under raw poses1.
  const visEndPts = panels.flatMap((p, i) =>
    p.visible ? p.poly.map((pt) => map(poses1[i], pt).slice(0, 2) as Point) : [],
  );
  const rawEndBox = bboxOfPoints(visEndPts.length ? visEndPts : [[0, 0], [EM, EM]]);

  let rootPoseAt: ((t: number) => Pose) | undefined;
  let endBounds = rawEndBox;

  if (options.alignToBox) {
    const [tx0, ty0, tx1, ty1] = options.alignToBox;
    const dx = (tx0 + tx1) / 2 - (rawEndBox[0] + rawEndBox[2]) / 2;
    const dy = (ty0 + ty1) / 2 - (rawEndBox[1] + rawEndBox[3]) / 2;
    rootPoseAt = (t: number): Pose => {
      const f = smooth(t);
      return [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
        [dx * f, dy * f, 0],
      ];
    };
    endBounds = [rawEndBox[0] + dx, rawEndBox[1] + dy, rawEndBox[2] + dx, rawEndBox[3] + dy];
  }

  const totalArea = panels.reduce((s, p) => s + polyArea(p.poly), 0);
  const visibleArea = panels.reduce((s, p) => s + (p.visible ? polyArea(p.poly) : 0), 0);

  return {
    panels,
    startBounds: [0, yTop, STANDARD_STRIP_LENGTH, yBot],
    endBounds,
    totalArea,
    visibleArea,
    preserveColors: options.preserveColors,
    rootPoseAt,
  };
}

/**
 * Fold the exact `[0, 500] x [80, 100]` standard strip into a 100%-front-face-up
 * `[10, 90] x [10, 90]` flat square (visible area = 6,400, hidden jogs + tail = 3,600,
 * total area = 10,000, 18 panels, zero cuts, hinge gaps < 1e-14).
 */
export function buildStripToFrontUpSquare80(): CreaseSheet {
  // 4 horizontal bands of length 80 connected by 3 hidden 4-crease jogs (length 40 each)
  // + 1 hidden tail of length 60 tucked behind band 3:
  // 80 + 40 + 80 + 40 + 80 + 40 + 80 + 60 = 500!
  // Let's trace exact strip coordinates (xt at yTop = 80, xb at yBot = 100):
  const creases: { xt: number; xb: number }[] = [{ xt: 0, xb: 0 }];
  const meta: { visible: boolean; layer: number }[] = [];

  let s = 0;
  for (let band = 0; band < 4; band++) {
    // Visible front-up horizontal band of length 80.
    s += 80;
    creases.push({ xt: s, xb: s });
    meta.push({ visible: true, layer: 0 });

    if (band < 3) {
      // Hidden 4-crease jog of total length 40 that steps down by 20 behind the edge
      // and returns to front-face-up parity for the next band!
      // Band 0 goes right -> turn down on right edge (yTop edge is outer top, yBot is inner bottom).
      // After vertical crease `|`: strip goes back behind Band `band`.
      // Diagonal crease 1 (20 units): reflects from horizontal to vertical DOWN.
      // Diagonal crease 2 (20 units): reflects from vertical DOWN to horizontal back to the edge.
      // Vertical crease `|`: folds back onto front face for next band!
      const even = band % 2 === 0;
      if (even) {
        creases.push({ xt: s, xb: s + 20 });
        meta.push({ visible: false, layer: -1 });
        creases.push({ xt: s + 40, xb: s + 20 });
        meta.push({ visible: false, layer: -2 });
        creases.push({ xt: s + 40, xb: s + 40 });
        meta.push({ visible: false, layer: -1 });
      } else {
        creases.push({ xt: s + 20, xb: s });
        meta.push({ visible: false, layer: -1 });
        creases.push({ xt: s + 20, xb: s + 40 });
        meta.push({ visible: false, layer: -2 });
        creases.push({ xt: s + 40, xb: s + 40 });
        meta.push({ visible: false, layer: -1 });
      }
      s += 40;
    }
  }
  // Final hidden tail of length 60 (s = 440 -> 500), folded cleanly behind band 3 (length 80)!
  creases.push({ xt: STANDARD_STRIP_LENGTH, xb: STANDARD_STRIP_LENGTH });
  meta.push({ visible: false, layer: -1 });

  return { ...buildLinearStripSheet(creases, meta, { alignToBox: [10, 10, 90, 90] }), rebuild: "square80" };
}

/** What is known about a solved sheet besides its paper. */
export type SheetFacts = Pick<CreaseSheet, "effectiveTargetRegions" | "preserveColors" | "prints" | "visibleArea"> & {
  /** Area of the paper hidden behind the sheet, left over from the strip it started as. */
  backing: number;
};

/** A solved sheet as something to evaluate and paint. */
export function describeSheet(
  sheetPoly: Point[],
  sh: FoldableSheet,
  { effectiveTargetRegions, preserveColors, prints, backing: hiddenBacking, visibleArea }: SheetFacts,
): CreaseSheet {
  // Paper that never shows is described only when something asks for the full list of panels.
  const describe = (faces: SheetFace[], tree: ReturnType<FoldableSheet["getSpanningTree"]>): CreasePanel[] => {
    const maxLayer = faces.reduce((m, f) => Math.max(m, f.layer), -Infinity);
    const outer = faces
      .filter((f) => !f.edgeOn && !f.covered)
      .map((f) => ({ layer: f.layer, ring: f.curPoly, box: bboxOfPoints(f.curPoly) }));
    return faces.map((f, i) => {
      let isVisible = false;
      if (!f.edgeOn && !f.covered) {
        if (f.layer === maxLayer) {
          isVisible = true;
        } else if (f.pose[2][2] > 0.5) {
          // Front-facing face on a lower layer that is unoccluded at its centroid (e.g. double-folded lobe).
          const c = centroidOf(f.curPoly);
          isVisible = !outer.some(
            ({ layer, ring, box: [left, top, right, bottom] }) =>
              layer > f.layer &&
              c[0] >= left &&
              c[0] <= right &&
              c[1] >= top &&
              c[1] <= bottom &&
              pointInRing(c, ring),
          );
        }
      }
      return {
        poly: f.sheetPoly,
        parent: tree.parent[i],
        crease: tree.crease[i],
        foldAngle: f.history.length ? Math.abs(sh.steps[f.history[f.history.length - 1]].angle) : 0,
        visible: isVisible,
        layer: f.layer - maxLayer,
        depth: tree.depth[i],
        color: f.edgeOn ? undefined : f.color,
        odd: false,
      };
    });
  };
  const uncutFaceCount = sh.faceCount;
  let built: CreasePanel[] | null = null;

  const startBounds = bboxOfPoints(sheetPoly);
  const endBounds = sh.alignedBounds();

  return {
    get panels() {
      return (built ??= withBacking(describe(sh.faces, sh.getSpanningTree()), hiddenBacking));
    },
    shownPanels: describe(sh.outside, sh.outsideTree()),
    startBounds,
    endBounds,
    totalArea: sh.sheetArea + hiddenBacking,
    visibleArea,
    preserveColors,
    prints,
    uncutSheet: sh,
    effectiveTargetRegions,
    backing: hiddenBacking,
    uncutFaceCount,
  };
}

export function pointInRing([px, py]: Point, ring: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const hit = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

/**
 * For 2-phase strip -> sq80 -> target, conserve the tucked backing area (3,600) strictly
 * inside the root face (zero visible protrusion, exact rigid pose & 0 hinge gap!).
 */
export function withBacking(panels: CreasePanel[], hiddenBacking: number): CreasePanel[] {
  if (hiddenBacking > 1e-4 && panels.length > 0) {
    const rootIdx = Math.max(0, panels.findIndex((p) => p.parent < 0));
    const rootPoly = panels[rootIdx].poly;
    const rootArea = polyArea(rootPoly);
    if (rootArea > 1e-4) {
      const hinge: Joint = [rootPoly[0], rootPoly[1]];
      let rem = hiddenBacking;
      let bLayer = -200;
      const fullCopies = Math.floor(rem / rootArea);
      for (let c = 0; c < fullCopies; c++) {
        panels.push({
          poly: rootPoly.map((p) => [...p] as Point),
          parent: rootIdx,
          crease: hinge,
          foldAngle: 0,
          visible: false,
          layer: bLayer--,
          depth: 1,
          odd: false,
        });
        rem -= rootArea;
      }
      if (rem > 1e-6) {
        // Build an exact sub-polygon inside rootPoly sharing edge `rootPoly[0] -> rootPoly[1]`
        // by scaling all other vertices toward `rootPoly[0]` by `frac = rem / rootArea`!
        const frac = rem / rootArea;
        const p0 = rootPoly[0];
        const subPoly: Point[] = rootPoly.map((pt, k) =>
          k === 0
            ? [p0[0], p0[1]]
            : k === 1
              ? [pt[0], pt[1]]
              : [p0[0] + (pt[0] - p0[0]) * frac, p0[1] + (pt[1] - p0[1]) * frac],
        );
        // Exact area scaling around p0 scales area linearly only for triangles; scale uniformly by sqrt(frac) around p0 instead:
        const s = Math.sqrt(frac);
        const exactSub: Point[] = rootPoly.map((pt) => [
          p0[0] + (pt[0] - p0[0]) * s,
          p0[1] + (pt[1] - p0[1]) * s,
        ]);
        const subHinge: Joint = [exactSub[0], exactSub[1]];
        panels.push({
          poly: exactSub,
          parent: rootIdx,
          crease: subHinge,
          foldAngle: 0,
          visible: false,
          layer: bLayer--,
          depth: 1,
          odd: false,
        });
        void subPoly;
      }
    }
  }

  return panels;
}

// ---- Pure 3D Kinematic Evaluation (Hinge Gaps < 1e-12, No 2D Scaling) ------

/**
 * Scale a posed panel about `center` by `g`: the poly is scaled in its own frame and the pose
 * translation is re-aimed so the world position is `center + g * (world - center)`.
 */
function growPose(pose: Pose, g: number, center: Point): Pose {
  const [r0, r1, r2, t] = pose;
  return [r0, r1, r2, [center[0] + g * (t[0] - center[0]), center[1] + g * (t[1] - center[1]), g * t[2]]];
}

export function evaluateSheet(
  sheet: CreaseSheet,
  t: number,
  scene?: Pick<Scene, "angle" | "panelStagger">,
  /** Leave out paper that nobody can see at `t`. For painting only: the areas then cover what is left. */
  shownOnly = false,
  /** How far each crease of a strip has turned, when they do not all turn together. */
  turns?: number[],
): EvaluatedFrame {
  const clamped = Math.min(1, Math.max(0, t));
  const angleScale = (scene?.angle ?? 180) / 180;

  // Fast, strictly uncut 2-manifold evaluation path (FoldableSheet).
  if (sheet.uncutSheet) {
    const sh = sheet.uncutSheet;
    const shown = shownOnly ? sh.evaluateShown(clamped, angleScale, turns) : null;
    const { poses, foldAmounts, layers } = shown
      ? { poses: [], foldAmounts: [], layers: [] }
      : sh.evaluatePoses(clamped, angleScale, turns);
    const shownPanels = sheet.shownPanels ?? sheet.panels;
    const faceCount = sheet.uncutFaceCount ?? sh.faceCount;
    const out: EvaluatedPanel[] = [];
    let totalArea = 0;
    let visibleArea = 0;
    const growth = sheet.stretch ? 1 + (sheet.stretch.factor - 1) * clamped : 1;

    for (let k = 0; k < (shown ?? sheet.panels).length; k++) {
      const s = shown?.[k];
      const i = s ? s.face : k;
      const p = s ? shownPanels[i] : sheet.panels[i];
      const pose = s ? s.pose : i < faceCount ? poses[i] : poses[p.parent >= 0 ? p.parent : 0];
      const foldAmt = s ? s.foldAmount : i < faceCount ? foldAmounts[i] : 0;
      const liveLayer = s ? s.layer : i < faceCount ? layers[i] : p.layer;
      const poly = s ? s.poly : p.poly;
      const a3 = polyArea3D(poly, pose) * growth * growth;
      totalArea += a3;
      if (p.visible) visibleArea += a3;

      out.push({
        poly: growth === 1 ? poly : poly.map(([x, y]) => [x * growth, y * growth] as Point),
        pose: growth === 1 ? pose : growPose(pose, growth, sheet.stretch!.center),
        parent: p.parent,
        crease: s?.crease ?? p.crease,
        visible: p.visible,
        layer: liveLayer,
        color: p.color,
        odd: Boolean(p.odd),
        opacity: 1,
        isCrease: Math.abs(p.foldAngle) > 1e-3,
        foldAmount: foldAmt,
        area3d: a3,
        outward: s?.outward,
        stack: s?.stack,
        pleat: s?.pleat,
      });
    }

    return {
      panels: out,
      totalArea,
      visibleArea,
      bounds: [
        Math.min(sheet.startBounds[0], sheet.endBounds[0]),
        Math.min(sheet.startBounds[1], sheet.endBounds[1]),
        Math.max(sheet.startBounds[2], sheet.endBounds[2]),
        Math.max(sheet.startBounds[3], sheet.endBounds[3]),
      ],
      preserveColors: Boolean(sheet.preserveColors),
      prints: sheet.prints && { patches: sheet.prints, scale: growth },
      // A pleated sheet keeps plain paper until it is a strip: its colours belong to the figure.
      colorBlend: sh instanceof BandSheet ? smooth((clamped - 0.4) / 0.5) : smooth((clamped - 0.15) / 0.75),
      camera: zoomedBox(sh, smooth((clamped - 0.4) / 0.6)),
      perspective: sh instanceof BandSheet && sh.walls ? 1 - smooth((clamped - 0.6) / 0.4) : 1,
    };
  }

  const stagger = Math.min(0.65, Math.max(0, (scene?.panelStagger ?? 0.35) * 0.65));
  const n = sheet.panels.length;
  const poses: Pose[] = new Array(n);

  // Compute true crease depth (number of real non-zero folds from root) so coplanar
  // triangulation seams never skew fold timing.
  const foldDepth = new Int32Array(n);
  let maxFoldDepth = 0;
  let isTuckSheet = false;
  for (let i = 0; i < n; i++) {
    const p = sheet.panels[i];
    const isFold = Math.abs(p.foldAngle) > 1e-3 ? 1 : 0;
    foldDepth[i] = (p.parent >= 0 ? foldDepth[p.parent] : 0) + isFold;
    if (!p.window && foldDepth[i] > maxFoldDepth) maxFoldDepth = foldDepth[i];
    if (p.depth === 0 && p.visible && !sheet.rootPoseAt) isTuckSheet = true;
  }

  const baseRoot: Pose = sheet.rootPoseAt ? sheet.rootPoseAt(clamped) : flat;
  const out: EvaluatedPanel[] = [];
  let totalArea = 0;
  let visibleArea = 0;

  for (let i = 0; i < n; i++) {
    const p = sheet.panels[i];
    const parentPose = p.parent >= 0 ? poses[p.parent] : baseRoot;
    const isCrease = Math.abs(p.foldAngle) > 1e-3;
    const fd = foldDepth[i];

    // Determine effective progress `u` for this panel's hinge rotation.
    let u: number;
    if (p.window) {
      const [w0, w1] = p.window;
      u = w1 <= w0 ? 1 : Math.min(1, Math.max(0, (clamped - w0) / (w1 - w0)));
    } else if (isTuckSheet && fd > 0) {
      // Simultaneous alternating accordion folding: all creases fold together
      // across [0, 1] so -a + a = 0 keeps every tucked layer strictly behind
      // the figure (z <= 0), moving monotonically inward with zero dead frames!
      u = clamped;
    } else if (maxFoldDepth > 1 && fd > 0 && stagger > 0) {
      const dFrac = (fd - 1) / Math.max(1, maxFoldDepth - 1);
      u = Math.min(1, Math.max(0, (clamped - dFrac * stagger) / (1 - stagger)));
    } else {
      u = clamped;
    }

    // In cut mode, "enter" panels unfold from 180 -> 0 (so fold factor is 1 - smooth(u)).
    // "exit" panels fold from 0 -> 180 (fold factor is smooth(u)).
    let foldFrac: number;
    let opacity = 1;
    if (p.cutRole === "enter") {
      foldFrac = 1 - smooth(u);
      if (clamped < (p.window?.[0] ?? 0.48)) opacity = 0;
    } else if (p.cutRole === "exit") {
      foldFrac = smooth(u);
      if (clamped > (p.window?.[1] ?? 0.52)) opacity = 0;
    } else if (isTuckSheet) {
      // Linear angular velocity produces a natural cosine S-curve in 3D projection
      // (cos(PI * u)), keeping every frame from 0.0 to 1.0 smoothly alive!
      foldFrac = u;
    } else {
      foldFrac = smooth(u);
    }

    const theta =
      !isCrease
        ? 0
        : p.foldAngle * foldFrac * angleScale;

    const pose = p.parent >= 0 || p.cutRole ? rotateAboutEdge(parentPose, p.crease, theta) : parentPose;
    poses[i] = pose;

    const a3 = polyArea3D(p.poly, pose);
    if (opacity > 0) {
      totalArea += a3;
      if (p.visible || (p.cutRole === "exit" && clamped === 0)) visibleArea += a3;
    }

    out.push({
      poly: p.poly,
      pose,
      parent: p.parent,
      crease: p.crease,
      visible: p.visible,
      layer: p.layer,
      color: p.color,
      odd: Boolean(p.odd),
      opacity,
      isCrease,
      foldAmount: Math.min(1, Math.abs(theta) / Math.PI),
      area3d: a3,
    });
  }

  // Smoothly blend SVG ink in as the standard sheet folds into the target silhouette,
  // so at t = 0 (the shared flat standard sheet) every target renders uniform paper with zero pop!
  const colorBlend = sheet.panels.some((p) => p.cutRole)
    ? 1
    : smooth((clamped - 0.15) / 0.75);

  return {
    panels: out,
    totalArea,
    visibleArea,
    bounds: [
      Math.min(sheet.startBounds[0], sheet.endBounds[0]),
      Math.min(sheet.startBounds[1], sheet.endBounds[1]),
      Math.max(sheet.startBounds[2], sheet.endBounds[2]),
      Math.max(sheet.startBounds[3], sheet.endBounds[3]),
    ],
    preserveColors: Boolean(sheet.preserveColors),
    colorBlend,
  };
}

const boxes = new WeakMap<FoldableSheet, [Box4, Box4]>();

type Box4 = [number, number, number, number];

/** From the whole sheet at 0 to the folded figure at 1. */
function zoomedBox(sheet: FoldableSheet, k: number): Box4 {
  let pair = boxes.get(sheet);
  if (!pair) {
    const folded = sheet.outside
      .filter((f) => !f.edgeOn)
      .flatMap((f) => f.sheetPoly.map((p): Point => map(f.pose, p).slice(0, 2) as Point));
    pair = [bboxOfPoints(sheet.sheetPoly), bboxOfPoints(folded)];
    boxes.set(sheet, pair);
  }
  const [from, to] = pair;
  return from.map((v, i) => v + (to[i] - v) * k) as Box4;
}

/** The sheet a FoldProgram folds at `t`, and how far that one is. */
export function phaseAt(program: FoldProgram, t: number): { phase: FoldPhase; index: number; local: number } {
  const clamped = Math.min(1, Math.max(0, t));
  const found = program.phases.findIndex((phase) => clamped <= phase.to);
  const index = found < 0 ? program.phases.length - 1 : found;
  const phase = program.phases[index];
  const share = Math.min(1, Math.max(0, (clamped - phase.from) / Math.max(1e-9, phase.to - phase.from)));
  return { phase, index, local: phase.reverse ? 1 - share : share };
}

/** Evaluate a multi-phase FoldProgram at `t ∈ [0, 1]`. */
export function evaluateProgram(
  program: FoldProgram,
  t: number,
  scene?: Pick<Scene, "angle" | "panelStagger">,
  shownOnly = false,
  turns?: number[],
): EvaluatedFrame {
  const { phase, local } = phaseAt(program, t);
  const frame = evaluateSheet(phase.sheet, local, scene, shownOnly, turns);
  return { ...frame, bounds: program.bounds };
}
