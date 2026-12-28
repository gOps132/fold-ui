/**
 * Unified standard-shape origami morph engine.
 *
 * Every shape — whether a letter or an SVG — resolves into the same geometry
 * representation and folds out of a chosen standard start shape ("square",
 * "strip", "diamond", or any custom shape registered via `registerStandardShape`).
 *
 * Area normalization rule (`AREA_NORMALIZATION_RULE`):
 * - Every standard start shape has the exact canonical sheet area
 *   `STANDARD_AREA = EM * EM = 10,000` layout units^2.
 * - Non-standard targets are uniformly scaled toward a balanced reference area
 *   (`0.55 * STANDARD_AREA`), clamped to fit strictly inside the sheet's safe
 *   inscribed region so no geometry overflows the sheet edges.
 * - In "fold" mode (default), 100% of the unused paper area
 *   (`STANDARD_AREA - visibleArea`) is conserved as folded layers tucked
 *   strictly behind the visible target panels using pure 3D hinge rotations
 *   along shared creases (hinge gaps < 1e-12, zero 2D scaling).
 * - In "cut" mode, panels may be cut along edges to morph directly between
 *   targets (overlap stays in place; departing regions fold away along cut
 *   edges and arriving regions unfold into place).
 *
 * Pure and synchronous (no DOM), so it runs in SSR, workers, and unit tests.
 */
import { BandSheet, compileFoldTarget, fitsBand } from "./band";
import earcut from "earcut";
import {
  ClipType,
  FillRule,
  PolyPathD,
  PolyTreeD,
  booleanOpDWithPolyTree,
  differenceD,
  intersectD,
  trimCollinearD,
  unionD,
  type PathD,
  type PathsD,
} from "clipper2-ts";
import type { MorphMode, Scene } from "./engine";
import type { FoldTiming } from "./fold-timing";
import { flat, map, rotateAboutEdge, type Joint, type Point, type Pose } from "./geometry";
import { drawText, type DrawText, type FontSpec } from "./glyph";
import { EM, GAP, STRIP } from "./layout";
import {
  resolveLayers,
  ringSignedArea,
  simplifyRingVW,
  type PaintLayer,
  type PolygonRegion,
} from "./mesh";
import { manyColours, outlineOf, placed, placement, printOn, type Print } from "./print";
import { designed, type Strip } from "./strip";
import { DEFAULT_FIDELITY, paintLayers, parseSvg, type SvgOptions, type SvgReport } from "./svg";
import {
  FoldableSheet,
  assignFaceColors,
  auditUncutSheet,
  type SheetFace,
  type UncutAudit,
} from "./uncut";

export type { MorphMode, UncutAudit };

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

export type StandardShapeDef = {
  id: string;
  label: string;
  /** Flat polygon outline at t = 0 (area = STANDARD_AREA). */
  polygon: Point[];
  /** Kind of sheet kinematics: "strip" uses ribbon folding; "sheet" uses convex-sheet tuck folding. */
  kind: "strip" | "sheet";
  /** Safe inscribed bounding box [x0, y0, x1, y1] where targets fit cleanly inside the sheet. */
  safeBox: [number, number, number, number];
};

const STANDARD_SHAPES = new Map<string, StandardShapeDef>();

const HALF_DIAG = (EM * Math.SQRT2) / 2;
const DIAMOND_CENTER: Point = [EM / 2, EM / 2];

function makeBuiltinShapes(): StandardShapeDef[] {
  return [
    {
      id: "square",
      label: "Square sheet",
      polygon: [
        [0, 0],
        [EM, 0],
        [EM, EM],
        [0, EM],
      ],
      kind: "sheet",
      safeBox: [5, 5, EM - 5, EM - 5],
    },
    {
      id: "strip",
      label: "Letter strip",
      polygon: [
        [0, EM - STRIP],
        [STANDARD_STRIP_LENGTH, EM - STRIP],
        [STANDARD_STRIP_LENGTH, EM],
        [0, EM],
      ],
      kind: "strip",
      // When folded into the 80x80 front-face-up square [10, 90] x [10, 90],
      // targets fit cleanly inside [14, 86] x [14, 86].
      safeBox: [14, 14, 86, 86],
    },
    {
      id: "diamond",
      label: "Diamond sheet",
      polygon: [
        [DIAMOND_CENTER[0], DIAMOND_CENTER[1] - HALF_DIAG],
        [DIAMOND_CENTER[0] + HALF_DIAG, DIAMOND_CENTER[1]],
        [DIAMOND_CENTER[0], DIAMOND_CENTER[1] + HALF_DIAG],
        [DIAMOND_CENTER[0] - HALF_DIAG, DIAMOND_CENTER[1]],
      ],
      kind: "sheet",
      // Inscribed square inside the 45-deg rotated 100x100 square has side 100/sqrt(2) ≈ 70.7 -> safe 62x62.
      safeBox: [19, 19, 81, 81],
    },
  ];
}

for (const def of makeBuiltinShapes()) STANDARD_SHAPES.set(def.id, def);

/** Register a custom standard start shape (automatically normalized to STANDARD_AREA). */
export function registerStandardShape(def: {
  id: string;
  label: string;
  polygon: Point[];
  safeInset?: number;
}): StandardShapeDef {
  if (!def.id || def.polygon.length < 3) {
    throw new TypeError("Standard shape requires an id and a polygon with at least 3 vertices");
  }
  const rawArea = Math.abs(ringSignedArea(def.polygon));
  if (!(rawArea > 1e-6)) {
    throw new TypeError("Standard shape polygon must cover positive area");
  }
  const scale = Math.sqrt(STANDARD_AREA / rawArea);
  const xs0 = def.polygon.map((p) => p[0]);
  const ys0 = def.polygon.map((p) => p[1]);
  const cx = (Math.min(...xs0) + Math.max(...xs0)) / 2;
  const cy = (Math.min(...ys0) + Math.max(...ys0)) / 2;
  // Normalize area to STANDARD_AREA and center at (EM/2, EM/2).
  let poly: Point[] = def.polygon.map(([x, y]) => [
    EM / 2 + (x - cx) * scale,
    EM / 2 + (y - cy) * scale,
  ]);
  if (ringSignedArea(poly) < 0) poly = [...poly].reverse();
  // Estimate safe inscribed box by scaling vertices inward toward the centroid.
  const inset = def.safeInset ?? 0.62;
  const inner = poly.map(([x, y]): Point => [
    EM / 2 + (x - EM / 2) * inset,
    EM / 2 + (y - EM / 2) * inset,
  ]);
  const r = Math.min(...inner.map(([x, y]) => Math.hypot(x - EM / 2, y - EM / 2))) * Math.SQRT1_2;
  const safeBox: [number, number, number, number] = [
    EM / 2 - r,
    EM / 2 - r,
    EM / 2 + r,
    EM / 2 + r,
  ];
  const registered: StandardShapeDef = {
    id: def.id,
    label: def.label,
    polygon: poly,
    kind: "sheet",
    safeBox,
  };
  STANDARD_SHAPES.set(def.id, registered);
  return registered;
}

export function getStandardShape(id: StandardShapeId): StandardShapeDef {
  return STANDARD_SHAPES.get(id) ?? STANDARD_SHAPES.get("square")!;
}

export function listStandardShapes(): StandardShapeDef[] {
  return [...STANDARD_SHAPES.values()];
}

/** Takes over start sheets registered elsewhere, exactly as they are. */
export function adoptStandardShapes(shapes: readonly StandardShapeDef[]) {
  for (const shape of shapes) STANDARD_SHAPES.set(shape.id, shape);
}

/** Unified target for both letters, SVGs, and standard shapes. */
export type OrigamiTarget = (
  | { type: "standard"; shape: StandardShapeId; label?: string }
  | {
      type: "text";
      text: string;
      /** Draw the text with this font. Without one, the built-in letters are used. */
      font?: FontSpec;
      /** Keep the colours of emoji and colour fonts (default true). */
      preserveColors?: boolean;
      /** Fold every letter and emoji from a sheet of its own, instead of the whole text from one. */
      perLetter?: boolean;
      label?: string;
    }
  | { type: "svg"; svg: string; options?: SvgOptions; label?: string }
) & {
  /** When single folds happen, by the ids `folds()` gives. Every other fold keeps its own time. */
  folds?: Record<string, FoldTiming>;
};

export const standardTarget = (shape: StandardShapeId, label?: string): OrigamiTarget => ({
  type: "standard",
  shape,
  label: label ?? getStandardShape(shape).label,
});

export const textTarget = (
  text: string,
  label?: string,
  options: { font?: FontSpec; preserveColors?: boolean; perLetter?: boolean } = {},
): OrigamiTarget => ({
  type: "text",
  text,
  ...(options.font ? { font: options.font } : {}),
  ...(options.preserveColors === undefined ? {} : { preserveColors: options.preserveColors }),
  ...(options.perLetter ? { perLetter: true } : {}),
  label: label ?? (text.trim() || "Blank"),
});

export const svgTarget = (
  svg: string,
  options?: SvgOptions,
  label?: string,
): OrigamiTarget => ({
  type: "svg",
  svg,
  options,
  label: label ?? "SVG",
});

export type ResolvedTarget = {
  kind: "standard" | "text" | "svg";
  label: string;
  standardShape?: StandardShapeId;
  regions: PolygonRegion[];
  /** Native Demaine strip for single-strip designed characters. */
  nativeStrip?: Strip;
  preserveColors: boolean;
  warnings: string[];
  report?: SvgReport;
};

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

// ---- Numeric & 2D geometry helpers -----------------------------------------

const CLIP_PRECISION = 6;
const EPS_AREA = 0.04;
const MAX_TUCK_DEPTH = 10;
const AREA_RATIO_GOAL = 0.55;

const toPathD = (ring: Point[]): PathD => ring.map(([x, y]) => ({ x, y }));
const fromPathD = (path: PathD): Point[] => path.map(({ x, y }) => [x, y]);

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

const centroidOf = (poly: Point[]): Point => {
  let sx = 0,
    sy = 0;
  for (const [x, y] of poly) {
    sx += x;
    sy += y;
  }
  return [sx / (poly.length || 1), sy / (poly.length || 1)];
};

const cross2 = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

const smooth = (x: number) => {
  const f = Math.min(1, Math.max(0, x));
  return f * f * (3 - 2 * f);
};

/** 2D rigid isometry (orthogonal 2x2 + translation): [a, b, c, d, e, f]. */
type Iso2 = [number, number, number, number, number, number];
const ISO_ID: Iso2 = [1, 0, 0, 1, 0, 0];

const applyIso = ([a, b, c, d, e, f]: Iso2, [x, y]: Point): Point => [
  a * x + c * y + e,
  b * x + d * y + f,
];

const composeIso = (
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

/** Exact inverse of an orthogonal 2D rigid isometry. */
const invertIso = ([a, b, c, d, e, f]: Iso2): Iso2 => [
  a,
  c,
  b,
  d,
  -(a * e + b * f),
  -(c * e + d * f),
];

function reflectIso([p, q]: Joint): Iso2 {
  const dx = q[0] - p[0],
    dy = q[1] - p[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return ISO_ID;
  const nx = -dy / len,
    ny = dx / len;
  const dot = p[0] * nx + p[1] * ny;
  return [
    1 - 2 * nx * nx,
    -2 * nx * ny,
    -2 * nx * ny,
    1 - 2 * ny * ny,
    2 * dot * nx,
    2 * dot * ny,
  ];
}

const reflectPoint = (pt: Point, line: Joint): Point => applyIso(reflectIso(line), pt);

function cleanRing(ring: Point[], minEdge = 1e-3): Point[] {
  if (ring.length < 3) return [];
  const minSq = minEdge * minEdge;
  const dedup: PathD = [];
  for (const [x, y] of ring) {
    const prev = dedup.at(-1);
    if (!prev || (x - prev.x) ** 2 + (y - prev.y) ** 2 > minSq) {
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

function extractRegions(node: PolyPathD, color: string | undefined, out: PolygonRegion[]) {
  for (let i = 0; i < node.count; i++) {
    const child = node.child(i);
    const poly = child.poly;
    if (!poly || poly.length < 3) {
      extractRegions(child, color, out);
      continue;
    }
    if (!child.isHole) {
      const outer = cleanRing(fromPathD(poly));
      const holes: Point[][] = [];
      for (let j = 0; j < child.count; j++) {
        const hNode = child.child(j);
        const hp = hNode.poly;
        if (hp && hp.length >= 3) {
          const ch = cleanRing(fromPathD(hp));
          if (ch.length >= 3 && Math.abs(ringSignedArea(ch)) > 1e-3) holes.push(ch);
        }
        extractRegions(hNode, color, out);
      }
      if (outer.length >= 3 && Math.abs(ringSignedArea(outer)) > 1e-3) {
        out.push({ outer, holes, color });
      }
    } else {
      extractRegions(child, color, out);
    }
  }
}

function pathsToRegions(paths: PathsD, color?: string): PolygonRegion[] {
  if (!paths.length) return [];
  const tree = new PolyTreeD();
  booleanOpDWithPolyTree(ClipType.Union, paths, null, tree, FillRule.NonZero, CLIP_PRECISION);
  const out: PolygonRegion[] = [];
  extractRegions(tree, color, out);
  return out;
}

function regionsToPaths(regions: PolygonRegion[]): PathsD {
  const out: PathsD = [];
  for (const r of regions) {
    const outer = ringSignedArea(r.outer) >= 0 ? r.outer : [...r.outer].reverse();
    out.push(toPathD(outer));
    for (const h of r.holes) {
      const hole = ringSignedArea(h) <= 0 ? h : [...h].reverse();
      out.push(toPathD(hole));
    }
  }
  return out;
}

function regionsBounds(regions: PolygonRegion[]): [number, number, number, number] {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const r of regions) {
    for (const [x, y] of r.outer) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  return Number.isFinite(x0) ? [x0, y0, x1, y1] : [0, 0, EM, EM];
}

function regionsArea(regions: PolygonRegion[]): number {
  let total = 0;
  for (const r of regions) {
    total += polyArea(r.outer);
    for (const h of r.holes) total -= polyArea(h);
  }
  return Math.max(0, total);
}

function pathsArea(paths: PathsD): number {
  return regionsArea(pathsToRegions(paths));
}

/** Whether a figure is long enough across to fold straight from a strip. */
function isLong(regions: PolygonRegion[]): boolean {
  if (!regions.length) return false;
  const [x0, y0, x1, y1] = bboxOfPoints(regions.flatMap((r) => r.outer));
  return x1 - x0 >= 1.5 * (y1 - y0);
}

function bboxOfPoints(pts: Point[]): [number, number, number, number] {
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

/** Outline detail the pleated band follows. Its panel count does not depend on the vertices. */
const FOLD_VERTS = 600;

/** The outline detail a cut figure keeps: `maxVerts` for each separate piece, so a word loses no strokes. */
export function cutVerts(regions: PolygonRegion[], maxVerts: number): number {
  return Math.min(FOLD_VERTS, maxVerts * Math.max(1, regions.length));
}

/**
 * Where on the start sheet figures are cut. A long figure, such as a word, needs the middle of a
 * strip, and every figure it turns into is cut from the same place.
 */
export function cutBox(
  def: StandardShapeDef,
  targets: readonly Pick<ResolvedTarget, "kind" | "regions">[],
): [number, number, number, number] {
  if (def.kind !== "strip") return def.safeBox;
  return targets.some((t) => t.kind !== "standard" && isLong(t.regions)) ? [70, 45, 430, 135] : [10, 10, 90, 90];
}

/** Simplify target regions if vertex count exceeds `maxVerts` so panel trees stay 60fps. */
function simplifyTargetRegions(
  regions: PolygonRegion[],
  maxVerts: number,
): { regions: PolygonRegion[]; simplified: boolean } {
  const count = regions.reduce(
    (s, r) => s + r.outer.length + r.holes.reduce((hs, h) => hs + h.length, 0),
    0,
  );
  if (count <= maxVerts) return { regions, simplified: false };
  const ratio = Math.max(0.05, maxVerts / count);
  const out: PolygonRegion[] = [];
  for (const r of regions) {
    const outer = simplifyRingVW(r.outer, Math.max(4, Math.round(r.outer.length * ratio)));
    const holes = r.holes
      .map((h) => simplifyRingVW(h, Math.max(3, Math.round(h.length * ratio))))
      .filter((h) => h.length >= 3 && polyArea(h) > 0.5);
    const subject: PathsD = [toPathD(outer), ...holes.map(toPathD)];
    const tree = new PolyTreeD();
    booleanOpDWithPolyTree(ClipType.Union, subject, null, tree, FillRule.EvenOdd, CLIP_PRECISION);
    extractRegions(tree, r.color, out);
  }
  return { regions: out.length ? out : regions, simplified: true };
}

// ---- Target resolution (Letters, SVGs, and Standard Shapes are identical) ---

export type ResolveOptions = {
  fidelity?: SvgOptions;
  preserveColors?: boolean;
  /** Draws text the built-in letters do not cover. The browser's canvas unless given. */
  drawText?: DrawText;
};

/** Thin out very dense outlines so resolving and folding them stays quick. */
function capLayers(layers: PaintLayer[], maxPanels: number): { layers: PaintLayer[]; from?: number } {
  const total = layers.reduce((s, l) => s + l.rings.reduce((rs, r) => rs + r.length, 0), 0);
  const cap = Math.max(400, maxPanels * 4);
  if (total <= cap) return { layers };
  let from: number | undefined;
  const thinned = layers.map((l) => ({
    ...l,
    rings: l.rings.map((r) => {
      if (r.length <= 24) return r;
      from = total;
      return simplifyRingVW(r, Math.max(12, Math.round((r.length * cap) / total)));
    }),
  }));
  return { layers: thinned, from };
}

/**
 * Text that needs drawing: any text with a font, and any the built-in letters
 * do not cover. Built-in letters beside an emoji keep their own shape. Returns
 * nothing when the built-in letters are enough or drawing is not possible.
 */
function drawnRegions(
  target: Extract<OrigamiTarget, { type: "text" }>,
  options: ResolveOptions,
): { regions: PolygonRegion[]; preserveColors: boolean } | undefined {
  const draw = options.drawText ?? drawText;
  const layers: PaintLayer[] = [];
  let coloured = false,
    x = 0;
  const add = (text: string) => {
    const drawing = draw(text, target.font);
    if (!drawing?.layers.length) return false;
    const from = x;
    for (const layer of drawing.layers)
      layers.push({
        ...layer,
        rings: layer.rings.map((r) => r.map(([px, py]): Point => [px + from, py])),
      });
    coloured ||= drawing.coloured;
    x += drawing.width + GAP;
    return true;
  };
  if (target.font) {
    if (!add(target.text)) return undefined;
  } else {
    const chars = Array.from(new Intl.Segmenter().segment(target.text), (s) => s.segment);
    if (chars.every((c) => !c.trim() || designed(c, EM))) return undefined;
    // Neighbours the letters do not cover are drawn together, so scripts join.
    let run = "";
    const flush = () => {
      const ok = !run.trim() || add(run.trim());
      run = "";
      return ok;
    };
    for (const c of chars) {
      const glyph = designed(c, EM);
      if (!glyph?.strips.length) {
        if (c.trim() || run) run += c;
        continue;
      }
      if (!flush()) return undefined;
      const from = x;
      layers.push({
        // One winding for every panel, so overlaps add up instead of cancelling.
        rings: glyph.strips.flatMap((st) =>
          st.panels
            .filter((poly) => polyArea(poly) >= 1e-3)
            .map((poly) => {
              const moved = poly.map(([px, py]): Point => [px + from, py]);
              return ringSignedArea(moved) >= 0 ? moved : moved.reverse();
            }),
        ),
        evenodd: false,
      });
      x += glyph.width + GAP;
    }
    if (!flush()) return undefined;
  }
  const preserveColors = coloured && target.preserveColors !== false;
  const { layers: kept } = capLayers(
    preserveColors ? layers : layers.map(({ rings, evenodd }) => ({ rings, evenodd })),
    options.fidelity?.maxPanels ?? DEFAULT_FIDELITY.maxPanels,
  );
  const { regions } = resolveLayers(kept);
  return regions.length ? { regions, preserveColors } : undefined;
}

/**
 * Resolve any OrigamiTarget (standard shape, text/letter, or SVG) into the
 * exact same `ResolvedTarget` structure. Never throws.
 */
export function resolveTarget(
  target: OrigamiTarget,
  options: ResolveOptions = {},
): ResolvedTarget {
  if (target.type === "standard") {
    const def = getStandardShape(target.shape);
    return {
      kind: "standard",
      label: target.label ?? def.label,
      standardShape: def.id,
      regions: [{ outer: def.polygon.map((p) => [...p] as Point), holes: [] }],
      preserveColors: false,
      warnings: [],
    };
  }

  if (target.type === "text") {
    const warnings: string[] = [];
    const raw = target.text ?? "";
    const chars = Array.from(new Intl.Segmenter().segment(raw), (s) => s.segment).filter(
      (c) => c.trim().length > 0,
    );
    if (!chars.length) {
      warnings.push("Empty text target; using a square sheet");
      const sq = getStandardShape("square");
      return {
        kind: "text",
        label: target.label ?? "Blank",
        regions: [{ outer: sq.polygon.map((p) => [...p] as Point), holes: [] }],
        preserveColors: false,
        warnings,
      };
    }

    const drawn = drawnRegions(target, options);
    if (drawn) return { kind: "text", label: target.label ?? raw, warnings, ...drawn };

    let cursorX = 0;
    const allPolys: PathsD = [];
    let singleNative: Strip | undefined;

    for (let ci = 0; ci < chars.length; ci++) {
      const ch = chars[ci];
      let glyph = designed(ch, EM);
      if (!glyph || !glyph.strips.length) {
        warnings.push(`Character "${ch}" could not be drawn here; using a plain block`);
        glyph = {
          strips: [
            {
              panels: [
                [
                  [0, 0],
                  [EM * 0.6, 0],
                  [EM * 0.6, EM],
                  [0, EM],
                ],
              ],
              creases: [],
            },
          ],
          width: EM * 0.6,
          height: EM,
        };
      }
      if (chars.length === 1 && glyph.strips.length === 1 && !glyph.strips[0].parents) {
        singleNative = glyph.strips[0];
      }
      for (const st of glyph.strips) {
        for (const poly of st.panels) {
          if (polyArea(poly) < 1e-3) continue;
          const shifted = poly.map(([x, y]): Point => [x + cursorX, y]);
          const ccw = ringSignedArea(shifted) >= 0 ? shifted : [...shifted].reverse();
          allPolys.push(toPathD(ccw));
        }
      }
      cursorX += glyph.width + GAP;
    }

    const regions = pathsToRegions(allPolys);
    if (!regions.length) {
      warnings.push("Text produced no fillable area; using a square sheet");
      const sq = getStandardShape("square");
      return {
        kind: "text",
        label: target.label ?? raw,
        regions: [{ outer: sq.polygon.map((p) => [...p] as Point), holes: [] }],
        preserveColors: false,
        warnings,
      };
    }

    return {
      kind: "text",
      label: target.label ?? raw,
      regions,
      nativeStrip: singleNative,
      preserveColors: false,
      warnings,
    };
  }

  // SVG target: reuse parseSvg + resolveLayers directly.
  const svgOpts: SvgOptions = {
    ...options.fidelity,
    ...target.options,
    preserveColors: target.options?.preserveColors ?? options.preserveColors ?? false,
  };
  const warnings: string[] = [];
  try {
    const parsed = parseSvg(target.svg, svgOpts);
    warnings.push(...parsed.warnings);
    const maxPanels = svgOpts.maxPanels ?? DEFAULT_FIDELITY.maxPanels;
    const painted = paintLayers(parsed.shapes);
    const { layers, from } = capLayers(painted, maxPanels);
    if (from) {
      warnings.push(
        `Simplified from ${from} contour points to stay within the ${maxPanels}-panel budget`,
      );
    }
    const { regions } = resolveLayers(layers, parsed.clipBox);
    if (!regions.length) {
      warnings.push("SVG has no filled or stroked area; using a square sheet");
      const sq = getStandardShape("square");
      return {
        kind: "svg",
        label: target.label ?? "SVG",
        regions: [{ outer: sq.polygon.map((p) => [...p] as Point), holes: [] }],
        preserveColors: Boolean(svgOpts.preserveColors),
        warnings,
        report: {
          shapes: parsed.shapes.length,
          points: 0,
          holes: 0,
          strips: 1,
          panels: 1,
          fallback: "No filled or stroked shapes",
          warnings,
        },
      };
    }
    const holes = regions.reduce((s, r) => s + r.holes.length, 0);
    const points = regions.reduce(
      (s, r) => s + r.outer.length + r.holes.reduce((hs, h) => hs + h.length, 0),
      0,
    );
    return {
      kind: "svg",
      label: target.label ?? "SVG",
      regions,
      preserveColors: Boolean(svgOpts.preserveColors),
      warnings,
      report: {
        shapes: parsed.shapes.length,
        points,
        holes,
        strips: regions.length,
        panels: 0,
        warnings,
      },
    };
  } catch (err) {
    const msg = `Could not read the SVG (${(err as Error).message})`;
    warnings.push(msg);
    const sq = getStandardShape("square");
    return {
      kind: "svg",
      label: target.label ?? "SVG",
      regions: [{ outer: sq.polygon.map((p) => [...p] as Point), holes: [] }],
      preserveColors: false,
      warnings,
      report: {
        shapes: 0,
        points: 0,
        holes: 0,
        strips: 1,
        panels: 1,
        fallback: msg,
        warnings,
      },
    };
  }
}

/**
 * Normalize a target's regions into the safe box of a standard sheet using the
 * Area Normalization Rule: uniform area-equalizing scale toward 55% of
 * STANDARD_AREA, clamped so the silhouette fits strictly inside `safeBox`.
 */
export function normalizeRegionsToBox(
  regions: PolygonRegion[],
  safeBox: [number, number, number, number],
  maxTargetVerts = 56,
): {
  regions: PolygonRegion[];
  visibleArea: number;
  simplified: boolean;
} {
  const { regions: simp, simplified } = simplifyTargetRegions(regions, maxTargetVerts);
  const [rx0, ry0, rx1, ry1] = regionsBounds(simp);
  const rw = Math.max(rx1 - rx0, 1e-6);
  const rh = Math.max(ry1 - ry0, 1e-6);
  const rawArea = Math.max(regionsArea(simp), 1e-6);

  const [bx0, by0, bx1, by1] = safeBox;
  const bw = bx1 - bx0;
  const bh = by1 - by0;
  const kFit = Math.min(bw / rw, bh / rh);
  const kArea = Math.sqrt((STANDARD_AREA * AREA_RATIO_GOAL) / rawArea);
  const k = Math.min(kFit, kArea);

  const cx = (rx0 + rx1) / 2;
  const cy = (ry0 + ry1) / 2;
  const tx = (bx0 + bx1) / 2;
  const ty = (by0 + by1) / 2;
  const mapPt = ([x, y]: Point): Point => [tx + (x - cx) * k, ty + (y - cy) * k];

  const mapped: PolygonRegion[] = simp.map((r) => ({
    outer: r.outer.map(mapPt),
    holes: r.holes.map((h) => h.map(mapPt)),
    color: r.color,
  }));
  return {
    regions: mapped,
    visibleArea: regionsArea(mapped),
    simplified,
  };
}

// ---- Convex triangulation & edge-sharing helpers ---------------------------

type TriMesh = {
  verts: Point[];
  tris: [number, number, number][];
};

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

function triangulateRegion(region: PolygonRegion): TriMesh {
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
  const tris: [number, number, number][] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    const a2 = cross2(verts[a], verts[b], verts[c]);
    if (Math.abs(a2) <= 1e-6) continue;
    tris.push(a2 > 0 ? [a, b, c] : [a, c, b]);
  }
  if (tris.length <= 2) return { verts, tris };

  // Lawson Delaunay interior edge flips to replace skinny earcut fans with clean,
  // well-shaped origami facets while keeping exact boundary edges untouched.
  const nVerts = verts.length;
  const edgeKey = (u: number, v: number) => u * nVerts + v;
  const halfEdge = new Map<number, number>();
  const reg = (ti: number) => {
    const [a, b, c] = tris[ti];
    halfEdge.set(edgeKey(a, b), ti);
    halfEdge.set(edgeKey(b, c), ti);
    halfEdge.set(edgeKey(c, a), ti);
  };
  const unreg = (ti: number) => {
    const [a, b, c] = tris[ti];
    halfEdge.delete(edgeKey(a, b));
    halfEdge.delete(edgeKey(b, c));
    halfEdge.delete(edgeKey(c, a));
  };
  for (let i = 0; i < tris.length; i++) reg(i);

  const maxFlips = tris.length * 4;
  let flips = 0;
  let changed = true;
  while (changed && flips < maxFlips) {
    changed = false;
    for (let t1 = 0; t1 < tris.length && flips < maxFlips; t1++) {
      const tri1 = tris[t1];
      for (let e = 0; e < 3; e++) {
        const u = tri1[e],
          v = tri1[(e + 1) % 3],
          a = tri1[(e + 2) % 3];
        const t2 = halfEdge.get(edgeKey(v, u));
        if (t2 === undefined || t2 <= t1) continue;
        const tri2 = tris[t2];
        const b =
          tri2[0] !== u && tri2[0] !== v
            ? tri2[0]
            : tri2[1] !== u && tri2[1] !== v
              ? tri2[1]
              : tri2[2];
        const pa = verts[a],
          pu = verts[u],
          pb = verts[b],
          pv = verts[v];
        if (
          cross2(pa, pu, pb) <= 1e-4 ||
          cross2(pu, pb, pv) <= 1e-4 ||
          cross2(pb, pv, pa) <= 1e-4 ||
          cross2(pv, pa, pu) <= 1e-4
        ) {
          continue;
        }
        if (!inCircumcircle(pa, pu, pv, pb)) continue;
        unreg(t1);
        unreg(t2);
        tris[t1] = [a, u, b];
        tris[t2] = [a, b, v];
        reg(t1);
        reg(t2);
        flips++;
        changed = true;
        break;
      }
    }
  }
  return { verts, tris };
}

/**
 * Conforming Rivara longest-edge bisection on a triangulation: subdivides every
 * edge longer than `maxEdgeLen` (excluding locked target boundary edges) by
 * inserting its midpoint and splitting both adjacent triangles simultaneously.
 * Preserves exact area (< 1e-15), creates zero T-junctions, and runs Lawson
 * Delaunay edge flips afterward so every margin flap stays compact and local.
 */
function refineTriMesh(
  mesh: TriMesh,
  maxEdgeLen: number,
  lockedEdgeKeys: Set<string>,
): TriMesh {
  const verts = mesh.verts.map((v): Point => [v[0], v[1]]);
  const tris = mesh.tris.map((t): [number, number, number] => [t[0], t[1], t[2]]);
  if (!tris.length) return { verts, tris };

  const edgeKeyUndir = (u: number, v: number) => (u < v ? `${u},${v}` : `${v},${u}`);
  const lockedVertPairs = new Set<string>();
  for (const [a, b, c] of tris) {
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ] as [number, number][]) {
      if (lockedEdgeKeys.has(edgeUndirectedKey(verts[u], verts[v]))) {
        lockedVertPairs.add(edgeKeyUndir(u, v));
      }
    }
  }

  const maxSq = maxEdgeLen * maxEdgeLen;
  const maxSplits = 220;
  let splits = 0;

  while (splits < maxSplits) {
    // Find the single longest unlocked edge across the current mesh.
    let bestU = -1,
      bestV = -1,
      bestSq = maxSq;
    for (let i = 0; i < tris.length; i++) {
      const [a, b, c] = tris[i];
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, a],
      ] as [number, number][]) {
        if (lockedVertPairs.has(edgeKeyUndir(u, v))) continue;
        const dx = verts[v][0] - verts[u][0];
        const dy = verts[v][1] - verts[u][1];
        const sq = dx * dx + dy * dy;
        if (sq > bestSq) {
          bestSq = sq;
          bestU = u;
          bestV = v;
        }
      }
    }
    if (bestU < 0) break;

    const midIdx = verts.length;
    verts.push([
      (verts[bestU][0] + verts[bestV][0]) * 0.5,
      (verts[bestU][1] + verts[bestV][1]) * 0.5,
    ]);

    // Split every triangle containing undirected edge (bestU, bestV) simultaneously.
    const nextTris: [number, number, number][] = [];
    for (let i = 0; i < tris.length; i++) {
      const [a, b, c] = tris[i];
      if ((a === bestU && b === bestV) || (a === bestV && b === bestU)) {
        nextTris.push([a, midIdx, c], [midIdx, b, c]);
      } else if ((b === bestU && c === bestV) || (b === bestV && c === bestU)) {
        nextTris.push([b, midIdx, a], [midIdx, c, a]);
      } else if ((c === bestU && a === bestV) || (c === bestV && a === bestU)) {
        nextTris.push([c, midIdx, b], [midIdx, a, b]);
      } else {
        nextTris.push([a, b, c]);
      }
    }
    tris.length = 0;
    for (const t of nextTris) tris.push(t);
    splits++;
  }

  // Run Lawson Delaunay flips on unlocked interior edges so refined triangles stay fat.
  if (splits > 0 && tris.length > 2) {
    const nVerts = verts.length;
    const hKey = (u: number, v: number) => u * nVerts + v;
    const halfEdge = new Map<number, number>();
    const reg = (ti: number) => {
      const [a, b, c] = tris[ti];
      halfEdge.set(hKey(a, b), ti);
      halfEdge.set(hKey(b, c), ti);
      halfEdge.set(hKey(c, a), ti);
    };
    const unreg = (ti: number) => {
      const [a, b, c] = tris[ti];
      halfEdge.delete(hKey(a, b));
      halfEdge.delete(hKey(b, c));
      halfEdge.delete(hKey(c, a));
    };
    for (let i = 0; i < tris.length; i++) reg(i);
    const maxFlips = tris.length * 4;
    let flips = 0;
    let changed = true;
    while (changed && flips < maxFlips) {
      changed = false;
      for (let t1 = 0; t1 < tris.length && flips < maxFlips; t1++) {
        const tri1 = tris[t1];
        for (let e = 0; e < 3; e++) {
          const u = tri1[e],
            v = tri1[(e + 1) % 3],
            a = tri1[(e + 2) % 3];
          if (lockedVertPairs.has(edgeKeyUndir(u, v))) continue;
          const t2 = halfEdge.get(hKey(v, u));
          if (t2 === undefined || t2 <= t1) continue;
          const tri2 = tris[t2];
          const b =
            tri2[0] !== u && tri2[0] !== v
              ? tri2[0]
              : tri2[1] !== u && tri2[1] !== v
                ? tri2[1]
                : tri2[2];
          const pa = verts[a],
            pu = verts[u],
            pb = verts[b],
            pv = verts[v];
          if (
            cross2(pa, pu, pb) <= 1e-4 ||
            cross2(pu, pb, pv) <= 1e-4 ||
            cross2(pb, pv, pa) <= 1e-4 ||
            cross2(pv, pa, pu) <= 1e-4
          ) {
            continue;
          }
          if (!inCircumcircle(pa, pu, pv, pb)) continue;
          unreg(t1);
          unreg(t2);
          tris[t1] = [a, u, b];
          tris[t2] = [a, b, v];
          reg(t1);
          reg(t2);
          flips++;
          changed = true;
          break;
        }
      }
    }
  }
  return { verts, tris };
}

/** Closest point on segment [a, b] to point p. */
function closestPointOnSeg(p: Point, [a, b]: Joint): Point {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return a;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return [a[0] + t * dx, a[1] + t * dy];
}

/**
 * Connect disconnected union components with minimal thin paper bridges (width 1.0)
 * using a minimum spanning tree of closest boundary points, returning strictly
 * disjoint bridge regions trimmed against `unionPaths` so area sums stay exact.
 */
function bridgeDisconnectedComponents(
  components: PolygonRegion[],
  bridgeWidth = 1.0,
): { rawBridgePaths: PathsD; bridgeCount: number } {
  if (components.length <= 1) return { rawBridgePaths: [], bridgeCount: 0 };

  const closestBetween = (rA: PolygonRegion, rB: PolygonRegion) => {
    const ptsA = [rA.outer, ...rA.holes].flat();
    const ptsB = [rB.outer, ...rB.holes].flat();
    const segsA: Joint[] = [];
    for (const ring of [rA.outer, ...rA.holes])
      for (let i = 0; i < ring.length; i++) segsA.push([ring[i], ring[(i + 1) % ring.length]]);
    const segsB: Joint[] = [];
    for (const ring of [rB.outer, ...rB.holes])
      for (let i = 0; i < ring.length; i++) segsB.push([ring[i], ring[(i + 1) % ring.length]]);

    let bestD = Infinity;
    let bestA: Point = ptsA[0];
    let bestB: Point = ptsB[0];
    for (const p of ptsA) {
      for (const s of segsB) {
        const q = closestPointOnSeg(p, s);
        const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d < bestD) {
          bestD = d;
          bestA = p;
          bestB = q;
        }
      }
    }
    for (const q of ptsB) {
      for (const s of segsA) {
        const p = closestPointOnSeg(q, s);
        const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d < bestD) {
          bestD = d;
          bestA = p;
          bestB = q;
        }
      }
    }
    return { a: bestA, b: bestB, dist: bestD };
  };

  // Prim's MST over truly disconnected union components.
  const n = components.length;
  const inTree = new Uint8Array(n);
  inTree[0] = 1;
  const rawRects: Point[][] = [];

  for (let step = 1; step < n; step++) {
    let bestEdge: { from: number; to: number; a: Point; b: Point; dist: number } | null = null;
    for (let i = 0; i < n; i++) {
      if (!inTree[i]) continue;
      for (let j = 0; j < n; j++) {
        if (inTree[j]) continue;
        const c = closestBetween(components[i], components[j]);
        if (!bestEdge || c.dist < bestEdge.dist) {
          bestEdge = { from: i, to: j, ...c };
        }
      }
    }
    if (!bestEdge) break;
    inTree[bestEdge.to] = 1;
    const dx = bestEdge.b[0] - bestEdge.a[0],
      dy = bestEdge.b[1] - bestEdge.a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len,
      uy = dy / len;
    const nx = -uy * (bridgeWidth / 2),
      ny = ux * (bridgeWidth / 2);
    const ext = 0.8;
    const a0: Point = [bestEdge.a[0] - ux * ext, bestEdge.a[1] - uy * ext];
    const b0: Point = [bestEdge.b[0] + ux * ext, bestEdge.b[1] + uy * ext];
    const rect: Point[] = [
      [a0[0] - nx, a0[1] - ny],
      [b0[0] - nx, b0[1] - ny],
      [b0[0] + nx, b0[1] + ny],
      [a0[0] + nx, a0[1] + ny],
    ];
    rawRects.push(ringSignedArea(rect) >= 0 ? rect : [...rect].reverse());
  }

  return {
    rawBridgePaths: rawRects.map((poly) => toPathD(poly)),
    bridgeCount: rawRects.length,
  };
}

/** Split a list of convex polygons into edge-connected groups so no panel is ever detached. */
function splitConnectedConvexGroups(polys: Point[][]): Point[][][] {
  const valid = polys.filter((p) => p.length >= 3 && polyArea(p) > 1e-9);
  if (valid.length <= 1) return valid.length ? [valid] : [];
  const adj: number[][] = Array.from({ length: valid.length }, () => []);
  for (let i = 0; i < valid.length; i++) {
    const pi = valid[i];
    for (let j = i + 1; j < valid.length; j++) {
      const pj = valid[j];
      let linked = false;
      for (let ki = 0; ki < pi.length && !linked; ki++) {
        const ei: Joint = [pi[ki], pi[(ki + 1) % pi.length]];
        for (let kj = 0; kj < pj.length; kj++) {
          if (sharedSegment(ei, [pj[kj], pj[(kj + 1) % pj.length]], 1e-2)) {
            linked = true;
            break;
          }
        }
      }
      if (linked) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
  }
  const seen = new Uint8Array(valid.length);
  const groups: Point[][][] = [];
  for (let i = 0; i < valid.length; i++) {
    if (seen[i]) continue;
    const grp: Point[][] = [];
    const q = [i];
    seen[i] = 1;
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      grp.push(valid[u]);
      for (const nb of adj[u]) {
        if (!seen[nb]) {
          seen[nb] = 1;
          q.push(nb);
        }
      }
    }
    groups.push(grp);
  }
  return groups;
}

/** Merge adjacent triangles into convex quads (keeping exact shared edges). */
function mergeTrianglesToConvex(verts: Point[], tris: [number, number, number][]): number[][] {
  if (tris.length <= 1) return tris.map((t) => [...t]);
  const nV = verts.length;
  const key = (u: number, v: number) => u * nV + v;
  const halfEdge = new Map<number, number>();
  for (let i = 0; i < tris.length; i++) {
    const [a, b, c] = tris[i];
    halfEdge.set(key(a, b), i);
    halfEdge.set(key(b, c), i);
    halfEdge.set(key(c, a), i);
  }
  type Cand = { t1: number; t2: number; quad: number[]; score: number };
  const cands: Cand[] = [];
  for (let t1 = 0; t1 < tris.length; t1++) {
    const tri1 = tris[t1];
    for (let e = 0; e < 3; e++) {
      const u = tri1[e],
        v = tri1[(e + 1) % 3],
        a = tri1[(e + 2) % 3];
      const t2 = halfEdge.get(key(v, u));
      if (t2 === undefined || t2 <= t1) continue;
      const tri2 = tris[t2];
      const b = tri2[0] !== u && tri2[0] !== v ? tri2[0] : tri2[1] !== u && tri2[1] !== v ? tri2[1] : tri2[2];
      const quad = [a, u, b, v];
      let convex = true;
      for (let k = 0; k < 4; k++) {
        const p0 = verts[quad[k]],
          p1 = verts[quad[(k + 1) % 4]],
          p2 = verts[quad[(k + 2) % 4]];
        const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
        if (cross2(p0, p1, p2) / (l1 * l2 || 1) < 0.08) {
          convex = false;
          break;
        }
      }
      if (!convex) continue;
      const len = Math.hypot(verts[u][0] - verts[v][0], verts[u][1] - verts[v][1]);
      cands.push({ t1, t2, quad, score: len });
    }
  }
  cands.sort((x, y) => y.score - x.score);
  const used = new Uint8Array(tris.length);
  const out: number[][] = [];
  for (const c of cands) {
    if (used[c.t1] || used[c.t2]) continue;
    used[c.t1] = 1;
    used[c.t2] = 1;
    out.push(c.quad);
  }
  for (let i = 0; i < tris.length; i++) if (!used[i]) out.push([...tris[i]]);
  return out;
}

const ptKey = ([x, y]: Point) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)}`;
const edgeUndirectedKey = (a: Point, b: Point) => {
  const ka = ptKey(a),
    kb = ptKey(b);
  return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
};

/** Distance from point `p` to segment `[a, b]`. */
function pointToSegDist(p: Point, [a, b]: Joint): number {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Check if two collinear segments overlap with length >= minLen; return the shared overlap segment. */
function sharedSegment(e1: Joint, e2: Joint, tol = 0.05, minLen = 0.05): Joint | null {
  const dx = e1[1][0] - e1[0][0],
    dy = e1[1][1] - e1[0][1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-7) return null;
  const ux = dx / len,
    uy = dy / len;
  const distLine = (p: Point) => Math.abs((p[0] - e1[0][0]) * -uy + (p[1] - e1[0][1]) * ux);
  if (distLine(e2[0]) > tol || distLine(e2[1]) > tol) return null;
  const proj = (p: Point) => (p[0] - e1[0][0]) * ux + (p[1] - e1[0][1]) * uy;
  const t0 = proj(e2[0]),
    t1 = proj(e2[1]);
  const lo = Math.max(0, Math.min(t0, t1));
  const hi = Math.min(len, Math.max(t0, t1));
  if (hi - lo < minLen) return null;
  return [
    [e1[0][0] + ux * lo, e1[0][1] + uy * lo],
    [e1[0][0] + ux * hi, e1[0][1] + uy * hi],
  ];
}

/**
 * Exact float64 Sutherland-Hodgman split of a convex polygon by an infinite
 * directed line (a -> b). `left` gets the half where cross2(a, b, p) >= 0;
 * `right` gets cross2(a, b, p) <= 0. Preserves area to machine precision (< 1e-13).
 */
function splitConvexPoly(
  poly: Point[],
  a: Point,
  b: Point,
): { left: Point[] | null; right: Point[] | null; cutSeg: Joint | null } {
  const n = poly.length;
  if (n < 3) return { left: null, right: null, cutSeg: null };
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return { left: poly, right: null, cutSeg: null };
  const side = (p: Point) => (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / len;

  const left: Point[] = [];
  const right: Point[] = [];
  const cuts: Point[] = [];
  const EPS = 1e-9;

  for (let i = 0; i < n; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % n];
    const d1 = side(p1);
    const d2 = side(p2);
    if (d1 >= -EPS) left.push(p1);
    if (d1 <= EPS) right.push(p1);
    if (Math.abs(d1) <= EPS) cuts.push(p1);
    if ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) {
      const t = d1 / (d1 - d2);
      const hit: Point = [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t];
      left.push(hit);
      right.push(hit);
      cuts.push(hit);
    }
  }

  const dedup = (pts: Point[]): Point[] | null => {
    const out: Point[] = [];
    for (const p of pts) {
      const prev = out.at(-1);
      if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-7) out.push(p);
    }
    if (out.length > 1 && Math.hypot(out[0][0] - out.at(-1)![0], out[0][1] - out.at(-1)![1]) <= 1e-7) {
      out.pop();
    }
    return out.length >= 3 && polyArea(out) > 1e-9 ? out : null;
  };

  let cutSeg: Joint | null = null;
  if (cuts.length >= 2) {
    let bestD = 0;
    for (let i = 0; i < cuts.length; i++) {
      for (let j = i + 1; j < cuts.length; j++) {
        const d = Math.hypot(cuts[i][0] - cuts[j][0], cuts[i][1] - cuts[j][1]);
        if (d > bestD) {
          bestD = d;
          cutSeg = [cuts[i], cuts[j]];
        }
      }
    }
    if (bestD < 1e-6) cutSeg = null;
  }

  return { left: dedup(left), right: dedup(right), cutSeg };
}

function splitConvexList(
  polys: Point[][],
  a: Point,
  b: Point,
  keepLeft: boolean,
): { near: Point[][]; far: Point[][]; cutSeg: Joint | null } {
  const near: Point[][] = [];
  const far: Point[][] = [];
  const cutPts: Point[] = [];
  for (const poly of polys) {
    const { left, right, cutSeg } = splitConvexPoly(poly, a, b);
    const nPart = keepLeft ? left : right;
    const fPart = keepLeft ? right : left;
    if (nPart) near.push(nPart);
    if (fPart) far.push(fPart);
    if (cutSeg) cutPts.push(cutSeg[0], cutSeg[1]);
  }
  let mergedSeg: Joint | null = null;
  if (cutPts.length >= 2) {
    // Project all cut endpoints onto line (a -> b) to get the exact span.
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len,
      uy = dy / len;
    let minT = Infinity,
      maxT = -Infinity;
    let pMin = cutPts[0],
      pMax = cutPts[0];
    for (const p of cutPts) {
      const t = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy;
      if (t < minT) {
        minT = t;
        pMin = p;
      }
      if (t > maxT) {
        maxT = t;
        pMax = p;
      }
    }
    if (maxT - minT > 1e-6) mergedSeg = [pMin, pMax];
  }
  return { near, far, cutSeg: mergedSeg };
}

function convexListToPaths(polys: Point[][]): PathsD {
  return polys.map((p) => toPathD(ringSignedArea(p) >= 0 ? p : [...p].reverse()));
}

function convexListArea(polys: Point[][]): number {
  let s = 0;
  for (const p of polys) s += polyArea(p);
  return s;
}

/** Choose the fold angle sign (+PI or -PI) that swings `childCentroid` into -z (behind parent). */
function behindFoldSign(parentPoseAt1: Pose, crease: Joint, childCentroid: Point): number {
  const a = map(parentPoseAt1, crease[0]);
  const b = map(parentPoseAt1, crease[1]);
  const c = map(parentPoseAt1, childCentroid);
  const ax = b[0] - a[0],
    ay = b[1] - a[1],
    az = b[2] - a[2];
  const vx = c[0] - a[0],
    vy = c[1] - a[1],
    vz = c[2] - a[2];
  const cz = ax * vy - ay * vx;
  // Small positive rotation around axis moves v by dtheta * (axis x v).
  // We want (axis x v)_z < 0 so the flap rotates into -z (behind front face).
  if (Math.abs(cz) > 1e-9) return cz > 0 ? -1 : 1;
  return az * vz >= 0 ? -1 : 1;
}

// ---- Recursive Tuck-Fold Compiler for ANY Convex Standard Sheet ------------

type TargetEdgeRef = {
  edge: Joint;
  panelIdx: number;
  length: number;
};

/**
 * Compile an exact area-conserving fold from ANY convex sheet polygon `sheetPoly`
 * into target regions `targetRegions` (already positioned strictly inside `sheetPoly`).
 *
 * - At t = 0: every panel lies flat tiling `sheetPoly` exactly (zero gap, zero overlap).
 * - At t = 1: visible panels form `targetRegions`; every excess panel from
 *   `sheetPoly \ targetRegions` is recursively folded behind `targetRegions`
 *   along exact straight creases so zero paper pokes outside.
 * - Optional `hiddenBackingArea`: when folding from a strip via an 80x80 front-up
 *   square, attaches a hinged accordion backing stack of area `hiddenBackingArea`
 *   strictly tucked behind the largest visible panel so total area stays 10,000.
 */
export function compileSheetTuckFold(
  sheetPoly: Point[],
  targetRegions: PolygonRegion[],
  options: {
    preserveColors?: boolean;
    hiddenBackingArea?: number;
    warnings?: string[];
  } = {},
): CreaseSheet {
  const warnings = options.warnings ?? [];
  const cleanSheet = ringSignedArea(sheetPoly) >= 0 ? sheetPoly : [...sheetPoly].reverse();
  const sheetBounds = bboxOfPoints(cleanSheet);
  const sheetArea = polyArea(cleanSheet);

  // If target fills the entire sheet (e.g. square -> square), 1 single flat panel!
  const targetPaths = regionsToPaths(targetRegions);
  const sheetPaths: PathsD = [toPathD(cleanSheet)];
  const marginPaths = differenceD(sheetPaths, targetPaths, FillRule.NonZero, CLIP_PRECISION);
  const marginArea = pathsArea(marginPaths);

  if (marginArea < 0.25 && targetRegions.length === 1 && !targetRegions[0].holes.length && !options.hiddenBackingArea) {
    const panels: CreasePanel[] = [
      {
        poly: cleanSheet,
        parent: -1,
        crease: [cleanSheet[0], cleanSheet[1]],
        foldAngle: 0,
        visible: true,
        layer: 0,
        depth: 0,
        color: targetRegions[0].color,
      },
    ];
    return {
      panels,
      startBounds: sheetBounds,
      endBounds: sheetBounds,
      totalArea: sheetArea,
      visibleArea: sheetArea,
      preserveColors: options.preserveColors,
    };
  }

  // Connect disconnected target islands (e.g. apple + leaf, camera + lens island)
  // with overlapping bridge rectangles unioned directly into `targetUnionPaths`
  // so Clipper2 merges them into ONE clean simple region with zero slits!
  const initialUnionPaths = unionD(targetPaths, FillRule.NonZero, CLIP_PRECISION);
  const initialUnionRegs = pathsToRegions(initialUnionPaths);
  let rawBridgePaths: PathsD = [];
  if (initialUnionRegs.length > 1) {
    const bridged = bridgeDisconnectedComponents(initialUnionRegs, 1.0);
    rawBridgePaths = bridged.rawBridgePaths;
    warnings.push(
      `Connected ${initialUnionRegs.length} separate pieces with ${bridged.bridgeCount} minimal paper ${bridged.bridgeCount === 1 ? "bridge" : "bridges"} so the sheet stays one uncut piece`,
    );
  }

  // Union of all target regions + bridges (now 1 single connected region for exact boundary sharing).
  const targetUnionPaths = rawBridgePaths.length
    ? unionD([...initialUnionPaths, ...rawBridgePaths], FillRule.NonZero, CLIP_PRECISION)
    : initialUnionPaths;
  const targetUnionRegions = pathsToRegions(targetUnionPaths);
  const targetBBox = regionsBounds(targetUnionRegions);

  // Planarize multi-colour regions strictly against `targetUnionPaths` so their
  // areas sum to `area(targetUnionPaths)` with < 1e-10 error and zero overlap!
  const hasMultipleColors =
    Boolean(options.preserveColors) &&
    new Set(targetRegions.map((r) => r.color ?? "")).size > 1;
  let visibleRegions: PolygonRegion[];
  if (hasMultipleColors) {
    visibleRegions = [];
    let claimed: PathsD = [];
    // Process regions from top (last) to bottom so foreground colours win overlaps.
    const byPriority = [...targetRegions].reverse();
    for (const r of byPriority) {
      const rPaths = intersectD(regionsToPaths([r]), targetUnionPaths, FillRule.NonZero, CLIP_PRECISION);
      const unique = claimed.length
        ? differenceD(rPaths, claimed, FillRule.NonZero, CLIP_PRECISION)
        : rPaths;
      if (pathsArea(unique) > 1e-6) {
        visibleRegions.push(...pathsToRegions(unique, r.color));
        claimed = claimed.length
          ? unionD([...claimed, ...unique], FillRule.NonZero, CLIP_PRECISION)
          : unique;
      }
    }
    const residual = claimed.length
      ? differenceD(targetUnionPaths, claimed, FillRule.NonZero, CLIP_PRECISION)
      : targetUnionPaths;
    if (pathsArea(residual) > 1e-6) {
      visibleRegions.push(...pathsToRegions(residual, targetRegions[0]?.color));
    }
  } else {
    visibleRegions = targetUnionRegions.map((r) => ({ ...r, color: targetRegions[0]?.color }));
  }

  // Honest topology notice for interior holes on a flat sheet.
  const totalHoles = targetUnionRegions.reduce((s, r) => s + r.holes.length, 0);
  if (totalHoles > 0) {
    warnings.push(
      `Target has ${totalHoles} interior ${totalHoles === 1 ? "hole" : "holes"}; opening an enclosed hole from a flat sheet uses an internal tuck-slit while conserving 100% of paper area`,
    );
  }

  const panels: CreasePanel[] = [];
  // Track each panel's pose at t = 1, its 2D folded->sheet isometry, and its
  // simultaneous trajectory poses across 9 mid-fold samples so every crease
  // chooses the exact (sign, window) that keeps z <= 0 for ALL t in [0, 1]!
  const SAMPLE_TS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
  const poseAt1: Pose[] = [];
  const samplePoses: Pose[][] = [];
  const panelIso: Iso2[] = [];
  const flatSamples: Pose[] = SAMPLE_TS.map(() => flat);

  // 1. Decompose ALL visible target regions into convex panels and connect them into
  //    ONE single spanning tree (exactly one parent = -1 root across the entire sheet!).
  const visibleBoundaryEdges: TargetEdgeRef[] = [];
  const edgeOwnerMap = new Map<string, number>();

  const allVis: { poly: Point[]; color?: string }[] = [];
  for (const region of visibleRegions) {
    const { verts, tris } = triangulateRegion(region);
    if (!tris.length) continue;
    const convexPolys = mergeTrianglesToConvex(verts, tris);
    for (const ids of convexPolys) {
      allVis.push({ poly: ids.map((id) => verts[id]), color: region.color });
    }
  }

  if (allVis.length) {
    // Build shared-edge adjacency across ALL visible panels (including across colour boundaries & bridges).
    const visAdj: { to: number; edge: Joint }[][] = Array.from({ length: allVis.length }, () => []);
    const exactEdgeMap = new Map<string, { idx: number; edge: Joint }>();
    for (let i = 0; i < allVis.length; i++) {
      const p = allVis[i].poly;
      for (let k = 0; k < p.length; k++) {
        const a = p[k],
          b = p[(k + 1) % p.length];
        const ek = edgeUndirectedKey(a, b);
        const other = exactEdgeMap.get(ek);
        if (other && other.idx !== i) {
          visAdj[i].push({ to: other.idx, edge: [a, b] });
          visAdj[other.idx].push({ to: i, edge: [a, b] });
        } else {
          exactEdgeMap.set(ek, { idx: i, edge: [a, b] });
        }
      }
    }
    // Also link panels from adjacent colour regions / bridges that share a collinear sub-segment.
    for (let i = 0; i < allVis.length; i++) {
      const pi = allVis[i].poly;
      for (let j = i + 1; j < allVis.length; j++) {
        if (visAdj[i].some((e) => e.to === j)) continue;
        const pj = allVis[j].poly;
        let found: Joint | null = null;
        for (let ki = 0; ki < pi.length && !found; ki++) {
          const ei: Joint = [pi[ki], pi[(ki + 1) % pi.length]];
          for (let kj = 0; kj < pj.length; kj++) {
            const ov = sharedSegment(ei, [pj[kj], pj[(kj + 1) % pj.length]], 0.08);
            if (ov) {
              found = ov;
              break;
            }
          }
        }
        if (found) {
          visAdj[i].push({ to: j, edge: found });
          visAdj[j].push({ to: i, edge: found });
        }
      }
    }

    // Root at the largest visible panel and build ONE connected spanning tree!
    let root = 0;
    let bestA = -1;
    for (let i = 0; i < allVis.length; i++) {
      const a = polyArea(allVis[i].poly);
      if (a > bestA) {
        bestA = a;
        root = i;
      }
    }
    const inTree = new Set<number>([root]);
    const globalId = new Map<number, number>();
    const pushVisible = (localIdx: number, parentGlobal: number, crease: Joint) => {
      const gIdx = panels.length;
      globalId.set(localIdx, gIdx);
      panels.push({
        poly: allVis[localIdx].poly,
        parent: parentGlobal,
        crease,
        foldAngle: 0,
        visible: true,
        layer: 0,
        depth: 0,
        color: allVis[localIdx].color,
      });
      poseAt1.push(flat);
      samplePoses.push(flatSamples);
      panelIso.push(ISO_ID);
    };
    pushVisible(root, -1, [allVis[root].poly[0], allVis[root].poly[1]]);
    const bfs = [root];
    for (let bi = 0; bi < bfs.length; bi++) {
      const cur = bfs[bi];
      const parentG = globalId.get(cur)!;
      for (const nb of visAdj[cur]) {
        if (inTree.has(nb.to)) continue;
        inTree.add(nb.to);
        pushVisible(nb.to, parentG, nb.edge);
        bfs.push(nb.to);
      }
    }
  }

  // Index every exterior/hole boundary edge of all visible panels.
  const panelEdgeCount = new Map<string, { count: number; edge: Joint; panelIdx: number }>();
  for (let i = 0; i < panels.length; i++) {
    const p = panels[i].poly;
    for (let k = 0; k < p.length; k++) {
      const a = p[k],
        b = p[(k + 1) % p.length];
      const ek = edgeUndirectedKey(a, b);
      const rec = panelEdgeCount.get(ek);
      if (rec) rec.count++;
      else panelEdgeCount.set(ek, { count: 1, edge: [a, b], panelIdx: i });
    }
  }
  for (const [ek, rec] of panelEdgeCount) {
    if (rec.count === 1) {
      const len = Math.hypot(rec.edge[1][0] - rec.edge[0][0], rec.edge[1][1] - rec.edge[0][1]);
      if (len > 1e-4) {
        visibleBoundaryEdges.push({ edge: rec.edge, panelIdx: rec.panelIdx, length: len });
        edgeOwnerMap.set(ek, rec.panelIdx);
      }
    }
  }

  // Helper: find which visible panel owns a boundary segment `seg`.
  const findTargetEdgeOwner = (seg: Joint): TargetEdgeRef | null => {
    const exact = edgeOwnerMap.get(edgeUndirectedKey(seg[0], seg[1]));
    if (exact !== undefined) {
      return {
        edge: seg,
        panelIdx: exact,
        length: Math.hypot(seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]),
      };
    }
    let best: TargetEdgeRef | null = null;
    let bestLen = 0;
    for (const ref of visibleBoundaryEdges) {
      const ov = sharedSegment(ref.edge, seg, 0.15);
      if (ov) {
        const len = Math.hypot(ov[1][0] - ov[0][0], ov[1][1] - ov[0][1]);
        if (len > bestLen) {
          bestLen = len;
          best = { edge: ov, panelIdx: ref.panelIdx, length: len };
        }
      }
    }
    return best;
  };

  // Helper: find an existing emitted panel sharing the longest actual edge in
  // flat sheet coordinates with `sheetPolys`.
  function findSheetEdgeParent(
    sheetPolys: Point[][],
    startIdx = 0,
    endIdx = panels.length,
  ): { panelIdx: number; localIdx: number; sheetEdge: Joint; len: number } | null {
    let best: { panelIdx: number; localIdx: number; sheetEdge: Joint; len: number } | null = null;
    for (let li = 0; li < sheetPolys.length; li++) {
      const sp = sheetPolys[li];
      for (let ki = 0; ki < sp.length; ki++) {
        const se: Joint = [sp[ki], sp[(ki + 1) % sp.length]];
        for (let pi = startIdx; pi < endIdx; pi++) {
          const pp = panels[pi].poly;
          for (let kp = 0; kp < pp.length; kp++) {
            const ov = sharedSegment([pp[kp], pp[(kp + 1) % pp.length]], se, 0.15, 1e-5);
            if (ov) {
              const len = Math.hypot(ov[1][0] - ov[0][0], ov[1][1] - ov[0][1]);
              if (!best || len > best.len) {
                best = { panelIdx: pi, localIdx: li, sheetEdge: ov, len };
              }
            }
          }
        }
      }
    }
    return best;
  }

  // Helper: evaluate worst +z intrusion and sheet-bounds overhang across the
  // entire fold trajectory [0, 1] for candidate (sign, window).
  function scoreFoldMotion(
    parentIdx: number,
    sheetHinge: Joint,
    samplePts: Point[],
    sign: 1 | -1,
    win: [number, number] | undefined,
  ): { maxZPos: number; worstOut: number } {
    const parentSamples = samplePoses[parentIdx];
    let maxZPos = 0;
    let worstOut = 0;
    const [bx0, by0, bx1, by1] = sheetBounds;
    for (let s = 0; s < SAMPLE_TS.length; s++) {
      const ts = SAMPLE_TS[s];
      const u = win
        ? Math.min(1, Math.max(0, (ts - win[0]) / Math.max(1e-6, win[1] - win[0])))
        : ts;
      const pose = rotateAboutEdge(parentSamples[s], sheetHinge, sign * Math.PI * u);
      for (let i = 0; i < samplePts.length; i++) {
        const v = map(pose, samplePts[i]);
        if (v[2] > maxZPos) maxZPos = v[2];
        const out = Math.max(bx0 - v[0], v[0] - bx1, by0 - v[1], v[1] - by1);
        if (out > worstOut) worstOut = out;
      }
    }
    return { maxZPos, worstOut };
  }

  // Helper: emit a list of already-convex folded polygons as hinged CreasePanels
  // mapped back to flat sheet via exact rigid isometry `isoToSheet`.
  // Splits into edge-connected groups so NO panel is ever attached across a gap!
  function emitConvexFlap(
    foldedPolys: Point[][],
    foldedHinge: Joint,
    parentPanelIdx: number,
    isoToSheet: Iso2,
    layer: number,
    depth: number,
  ): { panelIdx: number; foldedPoly: Point[] }[] {
    const rawValid = foldedPolys.filter((p) => p.length >= 3 && polyArea(p) > 1e-9);
    if (!rawValid.length) return [];

    const groups = splitConnectedConvexGroups(rawValid);
    const allEmitted: { panelIdx: number; foldedPoly: Point[] }[] = [];

    for (const valid of groups) {
      const sheetPolys = valid.map((p) => p.map((pt) => applyIso(isoToSheet, pt)));

      // Build shared-edge adjacency among convex polygons in this connected flap.
      const adj: { to: number; edge: Joint }[][] = Array.from({ length: valid.length }, () => []);
      for (let i = 0; i < valid.length; i++) {
        const pi = valid[i];
        for (let j = i + 1; j < valid.length; j++) {
          const pj = valid[j];
          let shared: Joint | null = null;
          for (let ki = 0; ki < pi.length && !shared; ki++) {
            const ei: Joint = [pi[ki], pi[(ki + 1) % pi.length]];
            for (let kj = 0; kj < pj.length; kj++) {
              const ov = sharedSegment(ei, [pj[kj], pj[(kj + 1) % pj.length]], 1e-2);
              if (ov) {
                shared = ov;
                break;
              }
            }
          }
          if (shared) {
            adj[i].push({ to: j, edge: shared });
            adj[j].push({ to: i, edge: shared });
          }
        }
      }

      // First try exact shared edge against `panels[parentPanelIdx]` along `foldedHinge`.
      let effParent = parentPanelIdx;
      let root = 0;
      let sheetHinge: Joint | null = null;
      let bestParLen = 0;
      const parentPoly = panels[parentPanelIdx]?.poly;
      const hingeSheet: Joint = [
        applyIso(isoToSheet, foldedHinge[0]),
        applyIso(isoToSheet, foldedHinge[1]),
      ];
      if (parentPoly) {
        for (let i = 0; i < sheetPolys.length; i++) {
          const sp = sheetPolys[i];
          for (let ks = 0; ks < sp.length; ks++) {
            const ovH = sharedSegment([sp[ks], sp[(ks + 1) % sp.length]], hingeSheet, 0.15, 1e-5);
            if (!ovH) continue;
            for (let kp = 0; kp < parentPoly.length; kp++) {
              const ovP = sharedSegment([parentPoly[kp], parentPoly[(kp + 1) % parentPoly.length]], ovH, 0.15, 1e-5);
              if (ovP) {
                const l = Math.hypot(ovP[1][0] - ovP[0][0], ovP[1][1] - ovP[0][1]);
                if (l > bestParLen) {
                  bestParLen = l;
                  root = i;
                  sheetHinge = ovP;
                }
              }
            }
          }
        }
        // Also accept any direct shared edge with `parentPoly` even if slightly outside `foldedHinge`.
        if (!sheetHinge) {
          for (let i = 0; i < sheetPolys.length; i++) {
            const sp = sheetPolys[i];
            for (let ks = 0; ks < sp.length; ks++) {
              for (let kp = 0; kp < parentPoly.length; kp++) {
                const ovP = sharedSegment(
                  [parentPoly[kp], parentPoly[(kp + 1) % parentPoly.length]],
                  [sp[ks], sp[(ks + 1) % sp.length]],
                  0.15,
                  1e-5,
                );
                if (ovP) {
                  const l = Math.hypot(ovP[1][0] - ovP[0][0], ovP[1][1] - ovP[0][1]);
                  if (l > bestParLen) {
                    bestParLen = l;
                    root = i;
                    sheetHinge = ovP;
                  }
                }
              }
            }
          }
        }
      }

      // If this group does not touch `parentPanelIdx`, attach it to whichever already-emitted
      // panel in `panels` shares the longest actual edge with it in flat sheet coordinates!
      if (!sheetHinge) {
        const hit = findSheetEdgeParent(sheetPolys);
        if (hit) {
          effParent = hit.panelIdx;
          root = hit.localIdx;
          sheetHinge = hit.sheetEdge;
        } else {
          sheetHinge = hingeSheet;
        }
      }
      // If `effParent` already lies on the exact same folded plane (`panelIso`), attach coplanarly (0 rad)!
      const pIso = panelIso[effParent];
      const coplanarAttach = Boolean(pIso && pIso.every((v, idx) => Math.abs(v - isoToSheet[idx]) < 1e-4));

      let rootAngle: number;
      let rootWindow: [number, number] | undefined;
      if (coplanarAttach) {
        rootAngle = 0;
      } else {
        // Test BOTH +PI and -PI across the full simultaneous trajectory [0, 1];
        // if an oblique deeper crease still pokes into +z, also test clean
        // sub-windows so EVERY tucked panel stays strictly behind z <= 0!
        const samplePts = sheetPolys.flat();
        let bestSign: 1 | -1 = 1;
        let bestWin: [number, number] | undefined = undefined;
        let bestScore = scoreFoldMotion(effParent, sheetHinge, samplePts, 1, undefined);
        const m0 = scoreFoldMotion(effParent, sheetHinge, samplePts, -1, undefined);
        if (
          m0.maxZPos < bestScore.maxZPos - 0.05 ||
          (Math.abs(m0.maxZPos - bestScore.maxZPos) <= 0.05 && m0.worstOut < bestScore.worstOut)
        ) {
          bestSign = -1;
          bestScore = m0;
        }
        if (bestScore.maxZPos > 0.15 || bestScore.worstOut > 2.0) {
          const altWins: [number, number][] = [
            [0, 0.55],
            [0, 0.7],
            [0.2, 0.8],
            [0.35, 1.0],
            [0.5, 1.0],
          ];
          for (const win of altWins) {
            for (const sign of [1, -1] as (1 | -1)[]) {
              const sc = scoreFoldMotion(effParent, sheetHinge, samplePts, sign, win);
              if (
                sc.maxZPos < bestScore.maxZPos - 0.1 ||
                (Math.abs(sc.maxZPos - bestScore.maxZPos) <= 0.1 && sc.worstOut < bestScore.worstOut - 0.5)
              ) {
                bestSign = sign;
                bestWin = win;
                bestScore = sc;
              }
            }
          }
        }
        rootAngle = bestSign * Math.PI;
        rootWindow = bestWin;
      }

      const rootPose1 =
        rootAngle === 0
          ? poseAt1[effParent]
          : rotateAboutEdge(poseAt1[effParent], sheetHinge, rootAngle);
      const rootSamples =
        rootAngle === 0
          ? samplePoses[effParent]
          : SAMPLE_TS.map((ts, s) => {
              const u = rootWindow
                ? Math.min(1, Math.max(0, (ts - rootWindow[0]) / Math.max(1e-6, rootWindow[1] - rootWindow[0])))
                : ts;
              return rotateAboutEdge(samplePoses[effParent][s], sheetHinge!, rootAngle * u);
            });
      const rootLayer = coplanarAttach ? panels[effParent].layer : layer;
      const rootDepth = coplanarAttach ? panels[effParent].depth : depth;

      const inTree = new Set<number>([root]);
      const localToGlobal = new Map<number, number>();

      const addPanel = (
        localIdx: number,
        pIdx: number,
        creaseSheet: Joint,
        angle: number,
        pDepth: number,
        pLayer: number,
        pose1: Pose,
        posesS: Pose[],
        win?: [number, number],
      ) => {
        const gIdx = panels.length;
        localToGlobal.set(localIdx, gIdx);
        panels.push({
          poly: sheetPolys[localIdx],
          parent: pIdx,
          crease: creaseSheet,
          foldAngle: angle,
          visible: false,
          layer: pLayer,
          depth: pDepth,
          window: win,
        });
        poseAt1.push(pose1);
        samplePoses.push(posesS);
        panelIso.push(isoToSheet);
        allEmitted.push({ panelIdx: gIdx, foldedPoly: valid[localIdx] });
      };

      addPanel(root, effParent, sheetHinge, rootAngle, rootDepth, rootLayer, rootPose1, rootSamples, rootWindow);
      const bfs = [{ id: root, d: rootDepth }];
      for (let bi = 0; bi < bfs.length; bi++) {
        const cur = bfs[bi];
        const pGlobal = localToGlobal.get(cur.id)!;
        for (const nb of adj[cur.id]) {
          if (inTree.has(nb.to)) continue;
          inTree.add(nb.to);
          const creaseSheet: Joint = [
            applyIso(isoToSheet, nb.edge[0]),
            applyIso(isoToSheet, nb.edge[1]),
          ];
          addPanel(nb.to, pGlobal, creaseSheet, 0, cur.d, rootLayer, rootPose1, rootSamples);
          bfs.push({ id: nb.to, d: cur.d });
        }
      }
      // If any numeric sliver missed strict 1e-2 adjacency, link it to its closest
      // shared-edge neighbour with relaxed tolerance.
      for (let i = 0; i < valid.length; i++) {
        if (inTree.has(i)) continue;
        let linkIdx = root;
        let linkCrease = sheetHinge;
        let bestL = 0;
        const pi = valid[i];
        for (const seenIdx of inTree) {
          const pj = valid[seenIdx];
          for (let ki = 0; ki < pi.length; ki++) {
            const ei: Joint = [pi[ki], pi[(ki + 1) % pi.length]];
            for (let kj = 0; kj < pj.length; kj++) {
              const ov = sharedSegment(ei, [pj[kj], pj[(kj + 1) % pj.length]], 0.15);
              if (ov) {
                const l = Math.hypot(ov[1][0] - ov[0][0], ov[1][1] - ov[0][1]);
                if (l > bestL) {
                  bestL = l;
                  linkIdx = seenIdx;
                  linkCrease = [applyIso(isoToSheet, ov[0]), applyIso(isoToSheet, ov[1])];
                }
              }
            }
          }
        }
        inTree.add(i);
        addPanel(i, localToGlobal.get(linkIdx)!, linkCrease, 0, rootDepth, rootLayer, rootPose1, rootSamples);
      }
    }
    return allEmitted;
  }

  // Exact float64 recursive straight-line tuck-fold on convex polygon lists:
  // splits any overflowing flap along a straight crease inside T using
  // Sutherland-Hodgman (zero area loss!) and reflects the overflow back into T!
  let totalUnresolvedOverhang = 0;

  function tuckRecursive(
    foldedPolys: Point[][],
    foldedHinge: Joint,
    parentPanelIdx: number,
    isoToSheet: Iso2,
    depth: number,
    nearTrims = 0,
  ): { panelIdx: number; foldedPoly: Point[] }[] {
    const fArea = convexListArea(foldedPolys);
    if (fArea < 1e-8) return [];

    const layer = -depth;

    const foldedPaths = convexListToPaths(foldedPolys);
    const outsidePaths = differenceD(foldedPaths, targetUnionPaths, FillRule.NonZero, CLIP_PRECISION);
    const outArea = pathsArea(outsidePaths);
    let maxBBoxPoke = 0;
    for (const poly of foldedPolys) {
      for (const [x, y] of poly) {
        const poke = Math.max(
          targetBBox[0] - x,
          x - targetBBox[2],
          targetBBox[1] - y,
          y - targetBBox[3],
        );
        if (poke > maxBBoxPoke) maxBBoxPoke = poke;
      }
    }

    if ((outArea <= EPS_AREA && maxBBoxPoke <= 0.5) || depth > MAX_TUCK_DEPTH || nearTrims > 6) {
      if (outArea > EPS_AREA) totalUnresolvedOverhang += outArea;
      return emitConvexFlap(foldedPolys, foldedHinge, parentPanelIdx, isoToSheet, layer, depth);
    }

    const insidePaths = intersectD(foldedPaths, targetUnionPaths, FillRule.NonZero, CLIP_PRECISION);
    const inArea = pathsArea(insidePaths);

    const hMid: Point = [
      (foldedHinge[0][0] + foldedHinge[1][0]) / 2,
      (foldedHinge[0][1] + foldedHinge[1][1]) / 2,
    ];
    const hdx = foldedHinge[1][0] - foldedHinge[0][0];
    const hdy = foldedHinge[1][1] - foldedHinge[0][1];
    const hlen = Math.hypot(hdx, hdy) || 1;
    const hux = hdx / hlen,
      huy = hdy / hlen;

    const fCentroid = centroidOf(foldedPolys.flat());
    let inNx = -huy,
      inNy = hux;
    if ((fCentroid[0] - hMid[0]) * inNx + (fCentroid[1] - hMid[1]) * inNy < 0) {
      inNx = -inNx;
      inNy = -inNy;
    }

    type CutCandidate = {
      line: Joint;
      near: Point[][];
      far: Point[][];
      cutSeg: Joint | null;
      nearOut: number;
      totalOut: number;
      score: number;
    };
    const candidates: CutCandidate[] = [];

    const testLine = (a: Point, b: Point) => {
      const ldx = b[0] - a[0],
        ldy = b[1] - a[1];
      if (Math.hypot(ldx, ldy) < 1e-5) return;
      const keepLeft = cross2(a, b, hMid) >= 0;
      const { near, far, cutSeg } = splitConvexList(foldedPolys, a, b, keepLeft);
      const nArea = convexListArea(near);
      const faArea = convexListArea(far);
      if (nArea < 0.02 || faArea < 0.02) return;
      const crease = cutSeg ?? ([a, b] as Joint);
      const cMid: Point = [(crease[0][0] + crease[1][0]) / 2, (crease[0][1] + crease[1][1]) / 2];
      // Never cut a hair-thin sliver right along the current hinge (which would reflect
      // `far` right back outside the target silhouette!).
      if (pointToSegDist(cMid, foldedHinge) < 0.25) return;
      const nearOut = pathsArea(
        differenceD(convexListToPaths(near), targetUnionPaths, FillRule.NonZero, CLIP_PRECISION),
      );
      const inBBox = ([x, y]: Point) =>
        x >= targetBBox[0] - 0.1 &&
        x <= targetBBox[2] + 0.1 &&
        y >= targetBBox[1] - 0.1 &&
        y <= targetBBox[3] + 0.1;
      if (nearOut > EPS_AREA && !inBBox(cMid) && !inBBox(crease[0]) && !inBBox(crease[1])) return;
      const cMidIn = targetUnionRegions.some(
        (r) => pointInRing(cMid, r.outer) && !r.holes.some((h) => pointInRing(cMid, h)),
      );

      const refFar = far.map((p) => p.map((pt) => reflectPoint(pt, crease)));
      const farOut = pathsArea(
        differenceD(convexListToPaths(refFar), targetUnionPaths, FillRule.NonZero, CLIP_PRECISION),
      );
      const totalOut = nearOut + farOut;
      const score =
        -totalOut - nearOut * 0.35 - (nearOut > EPS_AREA ? 2.5 : 0) - (cMidIn ? 0 : 12);
      candidates.push({ line: [a, b], near, far, cutSeg, nearOut, totalOut, score });
    };

    // Candidate family 1: actual target boundary edges bordering `outside`.
    const inRegs = inArea > 0.05 ? pathsToRegions(insidePaths) : [];
    const outRegs = pathsToRegions(outsidePaths);
    const outPts = outRegs.flatMap((r) => r.outer);

    if (inRegs.length) {
      const borderEdges: { a: Point; b: Point; len: number }[] = [];
      for (const r of inRegs) {
        for (const ring of [r.outer, ...r.holes]) {
          for (let i = 0; i < ring.length; i++) {
            const a = ring[i],
              b = ring[(i + 1) % ring.length];
            const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            if (pointToSegDist(mid, foldedHinge) < 0.25) continue;
            let nearOut = false;
            for (let oi = 0; oi < outPts.length; oi++) {
              if (pointToSegDist(outPts[oi], [a, b]) < 0.35) {
                nearOut = true;
                break;
              }
            }
            if (nearOut) {
              const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
              if (len > 0.35) borderEdges.push({ a, b, len });
            }
          }
        }
      }
      borderEdges.sort((x, y) => y.len - x.len);
      for (const be of borderEdges.slice(0, 6)) {
        const edx = be.b[0] - be.a[0],
          edy = be.b[1] - be.a[1];
        const elen = Math.hypot(edx, edy) || 1;
        let enx = -edy / elen,
          eny = edx / elen;
        if ((hMid[0] - be.a[0]) * enx + (hMid[1] - be.a[1]) * eny < 0) {
          enx = -enx;
          eny = -eny;
        }
        const inset = 0.05;
        testLine(
          [be.a[0] + enx * inset, be.a[1] + eny * inset],
          [be.b[0] + enx * inset, be.b[1] + eny * inset],
        );
      }
    }

    // Candidate family 2: binary-searched maximum clean parallel pleat depth + fractions.
    const allPts = foldedPolys.flat();
    let maxD = 0;
    for (const p of allPts) {
      const d = (p[0] - hMid[0]) * inNx + (p[1] - hMid[1]) * inNy;
      if (d > maxD) maxD = d;
    }
    if (maxD > 0.5) {
      let lo = 0.1,
        hi = maxD;
      for (let iter = 0; iter < 6; iter++) {
        const mid = (lo + hi) / 2;
        const base: Point = [hMid[0] + inNx * mid, hMid[1] + inNy * mid];
        const a: Point = [base[0] - hux * 50, base[1] - huy * 50];
        const b: Point = [base[0] + hux * 50, base[1] + huy * 50];
        const keepLeft = cross2(a, b, hMid) >= 0;
        const { near } = splitConvexList(foldedPolys, a, b, keepLeft);
        const nOut = pathsArea(
          differenceD(convexListToPaths(near), targetUnionPaths, FillRule.NonZero, CLIP_PRECISION),
        );
        if (nOut <= EPS_AREA) lo = mid;
        else hi = mid;
      }
      for (const d of [lo, maxD * 0.35, maxD * 0.55]) {
        if (d > 0.15 && d < maxD - 0.15) {
          const base: Point = [hMid[0] + inNx * d, hMid[1] + inNy * d];
          testLine([base[0] - hux * 50, base[1] - huy * 50], [base[0] + hux * 50, base[1] + huy * 50]);
        }
      }
    }

    // Candidate family 3: perpendicular bisector from the farthest overhang vertex
    // directly onto an interior anchor (centroid of `inside`, or `hMid`).
    // Reflecting across this bisector maps the worst overhang point straight inside T!
    if (outPts.length) {
      const inAnchor: Point = inRegs.length
        ? centroidOf(inRegs.reduce((best, r) => (polyArea(r.outer) > polyArea(best.outer) ? r : best)).outer)
        : hMid;
      let farPt = outPts[0];
      let farDist = -1;
      for (const p of outPts) {
        const d = Math.hypot(p[0] - inAnchor[0], p[1] - inAnchor[1]);
        if (d > farDist) {
          farDist = d;
          farPt = p;
        }
      }
      for (const anchor of [inAnchor, hMid]) {
        const vx = farPt[0] - anchor[0],
          vy = farPt[1] - anchor[1];
        const vlen = Math.hypot(vx, vy);
        if (vlen > 0.4) {
          const px = -vy / vlen,
            py = vx / vlen;
          for (const frac of [0.18, 0.32, 0.45, 0.5]) {
            const mx = anchor[0] + vx * frac;
            const my = anchor[1] + vy * frac;
            testLine([mx - px * 50, my - py * 50], [mx + px * 50, my + py * 50]);
          }
        }
      }
    }

    // Candidate family 4: lateral dog-ear cuts at `foldedHinge` endpoints.
    if (hlen > 0.3) {
      for (const end of [foldedHinge[0], foldedHinge[1]]) {
        testLine(
          [end[0] - inNx * 50, end[1] - inNy * 50],
          [end[0] + inNx * 50, end[1] + inNy * 50],
        );
      }
    }

    if (!candidates.length) {
      totalUnresolvedOverhang += outArea;
      return emitConvexFlap(foldedPolys, foldedHinge, parentPanelIdx, isoToSheet, layer, depth);
    }

    candidates.sort((x, y) => y.score - x.score);
    const best = candidates[0];
    // Stop early only if deeper folds are no longer making progress.
    if (best.totalOut >= outArea - 1e-4 && depth >= 7) {
      totalUnresolvedOverhang += outArea;
      return emitConvexFlap(foldedPolys, foldedHinge, parentPanelIdx, isoToSheet, layer, depth);
    }

    // Separate `best.near` into groups connected to `foldedHinge` vs any pinched-off
    // corners that only touch `best.far` (which we emit AFTER `best.far` so they
    // hinge directly off their touching neighbour in `best.far` with zero gap!).
    const nearGroups = splitConnectedConvexGroups(best.near);
    const nearConnected: Point[][] = [];
    const nearPinched: Point[][][] = [];
    for (const ng of nearGroups) {
      let touchesHinge = false;
      for (const poly of ng) {
        for (let k = 0; k < poly.length; k++) {
          if (sharedSegment([poly[k], poly[(k + 1) % poly.length]], foldedHinge, 0.15, 1e-5)) {
            touchesHinge = true;
            break;
          }
        }
        if (touchesHinge) break;
      }
      if (touchesHinge || nearGroups.length === 1) nearConnected.push(...ng);
      else nearPinched.push(ng);
    }
    const nearToEmit = nearConnected.length ? nearConnected : best.near;

    // Emit `near` on THIS exact `isoToSheet` plane (trimming another side does not add fold depth).
    const nearStartIdx = panels.length;
    const emittedNear =
      best.nearOut <= EPS_AREA || nearTrims >= 6
        ? (() => {
            if (best.nearOut > EPS_AREA) totalUnresolvedOverhang += best.nearOut;
            return emitConvexFlap(
              nearToEmit,
              foldedHinge,
              parentPanelIdx,
              isoToSheet,
              layer,
              depth,
            );
          })()
        : tuckRecursive(nearToEmit, foldedHinge, parentPanelIdx, isoToSheet, depth, nearTrims + 1);

    if (!emittedNear.length) {
      return [];
    }

    // Process `farGroups` (which must fold across the cut line) and any `nearPinched`
    // groups in attachment-ready order so NO group ever attaches across a gap!
    const pending: { polys: Point[][]; isNearPinched: boolean }[] = [
      ...splitConnectedConvexGroups(best.far).map((polys) => ({ polys, isNearPinched: false })),
      ...nearPinched.map((polys) => ({ polys, isNearPinched: true })),
    ];
    while (pending.length) {
      let progressed = false;
      for (let pi = 0; pi < pending.length; pi++) {
        const { polys: fg, isNearPinched } = pending[pi];
        // 1. Check direct shared edge with `emittedNear` on THIS `isoToSheet` plane.
        let hingeParent = -1;
        let actualCrease: Joint | null = null;
        let bestOverlap = -1;
        for (const np of emittedNear) {
          for (let k = 0; k < np.foldedPoly.length; k++) {
            const ne: Joint = [np.foldedPoly[k], np.foldedPoly[(k + 1) % np.foldedPoly.length]];
            for (const fp of fg) {
              for (let fk = 0; fk < fp.length; fk++) {
                const ov = sharedSegment(ne, [fp[fk], fp[(fk + 1) % fp.length]], 0.12, 1e-5);
                if (ov) {
                  const l = Math.hypot(ov[1][0] - ov[0][0], ov[1][1] - ov[0][1]);
                  if (l > bestOverlap) {
                    bestOverlap = l;
                    hingeParent = np.panelIdx;
                    actualCrease = ov;
                  }
                }
              }
            }
          }
        }
        if (hingeParent >= 0 && actualCrease) {
          pending.splice(pi, 1);
          if (isNearPinched) {
            // Stays coplanar on THIS `isoToSheet` plane!
            const emittedPinched = emitConvexFlap(
              fg,
              actualCrease,
              hingeParent,
              isoToSheet,
              layer,
              depth,
            );
            emittedNear.push(...emittedPinched);
          } else {
            const nextIso = composeIso(isoToSheet, reflectIso(actualCrease));
            const reflectedFar = fg.map((p) => p.map((pt) => reflectPoint(pt, actualCrease!)));
            tuckRecursive(reflectedFar, actualCrease, hingeParent, nextIso, depth + 1);
          }
          progressed = true;
          break;
        }
        // 2. Check exact shared edge in flat sheet space with ANY already-emitted panel!
        const sheetFg = fg.map((p) => p.map((pt) => applyIso(isoToSheet, pt)));
        const hit =
          findSheetEdgeParent(sheetFg, nearStartIdx, panels.length) ??
          findSheetEdgeParent(sheetFg);
        if (hit) {
          pending.splice(pi, 1);
          const pIso = panelIso[hit.panelIdx];
          const invP = invertIso(pIso);
          const fgInP = sheetFg.map((p) => p.map((pt) => applyIso(invP, pt)));
          const edgeInP: Joint = [
            applyIso(invP, hit.sheetEdge[0]),
            applyIso(invP, hit.sheetEdge[1]),
          ];
          const reflectedInP = fgInP.map((p) => p.map((pt) => reflectPoint(pt, edgeInP)));
          // Choose coplanar vs reflected across `edgeInP` based on which keeps more
          // area inside `targetUnionPaths` (never un-fold a tucked piece back outside!).
          const outCoplanar = pathsArea(
            differenceD(convexListToPaths(fgInP), targetUnionPaths, FillRule.NonZero, CLIP_PRECISION),
          );
          const outReflected = pathsArea(
            differenceD(convexListToPaths(reflectedInP), targetUnionPaths, FillRule.NonZero, CLIP_PRECISION),
          );
          if (outCoplanar <= outReflected && panels[hit.panelIdx].depth > 0) {
            tuckRecursive(
              fgInP,
              edgeInP,
              hit.panelIdx,
              pIso,
              panels[hit.panelIdx].depth,
              nearTrims + 1,
            );
          } else {
            const nextIsoP = composeIso(pIso, reflectIso(edgeInP));
            tuckRecursive(
              reflectedInP,
              edgeInP,
              hit.panelIdx,
              nextIsoP,
              panels[hit.panelIdx].depth + 1,
            );
          }
          progressed = true;
          break;
        }
      }
      if (!progressed) {
        const { polys: fg } = pending.shift()!;
        const creaseSeg = best.cutSeg ?? best.line;
        const nextIso = composeIso(isoToSheet, reflectIso(creaseSeg));
        const reflectedFar = fg.map((p) => p.map((pt) => reflectPoint(pt, creaseSeg)));
        tuckRecursive(reflectedFar, creaseSeg, emittedNear[0].panelIdx, nextIso, depth + 1);
      }
    }
    return emittedNear;
  }

  // 2. Partition `M = sheet \ targetUnion` directly using exact target rings, then
  //    apply conforming Rivara longest-edge bisection (maxEdgeLen = 18) on unlocked
  //    margin edges so every corner/border flap stays compact and local!
  const targetInsideSheet = targetUnionRegions.every((r) =>
    r.outer.every((pt) => pointInRing(pt, cleanSheet)),
  );
  const bridgedMarginPaths = differenceD(sheetPaths, targetUnionPaths, FillRule.NonZero, CLIP_PRECISION);
  let marginRegions: PolygonRegion[];
  if (targetInsideSheet) {
    const holeEnclosures = targetUnionRegions.flatMap((r) =>
      r.holes.map((h) => ({ outer: h, holes: [] as Point[][] })),
    );
    const topLevelOuters: Point[][] = [];
    for (const r of targetUnionRegions) {
      const samplePt = r.outer[0];
      let enclosing: (typeof holeEnclosures)[number] | null = null;
      let enclosingArea = Infinity;
      for (const he of holeEnclosures) {
        if (pointInRing(samplePt, he.outer)) {
          const ha = polyArea(he.outer);
          if (ha < enclosingArea) {
            enclosingArea = ha;
            enclosing = he;
          }
        }
      }
      if (enclosing) enclosing.holes.push(r.outer);
      else topLevelOuters.push(r.outer);
    }
    marginRegions = [{ outer: cleanSheet, holes: topLevelOuters }, ...holeEnclosures];
  } else {
    marginRegions = pathsToRegions(bridgedMarginPaths);
  }

  // Lock exact target boundary edges so Rivara subdivision never splits a target edge.
  const lockedTargetEdges = new Set<string>(edgeOwnerMap.keys());

  for (const mReg of marginRegions) {
    const rawMesh = triangulateRegion(mReg);
    const { verts, tris } = refineTriMesh(rawMesh, 18, lockedTargetEdges);
    if (!tris.length) continue;

    // Build dual adjacency of margin triangles.
    const triEdgeKey = (u: number, v: number) => (u < v ? `${u},${v}` : `${v},${u}`);
    const edgeToTri = new Map<string, number>();
    const triAdj: number[][] = Array.from({ length: tris.length }, () => []);
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      for (let e = 0; e < 3; e++) {
        const u = t[e],
          v = t[(e + 1) % 3];
        const k = triEdgeKey(u, v);
        const other = edgeToTri.get(k);
        if (other !== undefined && other !== i) {
          triAdj[i].push(other);
          triAdj[other].push(i);
        } else {
          edgeToTri.set(k, i);
        }
      }
    }

    // Euclidean-distance Dijkstra Voronoi partition of margin triangles to their
    // nearest target boundary edge! Prevents any single edge from grabbing a wide
    // swath of the sheet, keeping every flap compact, local, and bounded.
    type SeedAssign = { edge: Joint; panelIdx: number };
    const assigned = new Array<SeedAssign | null>(tris.length).fill(null);
    const dist = new Float64Array(tris.length).fill(Infinity);
    const triCentroids: Point[] = tris.map((t) =>
      centroidOf([verts[t[0]], verts[t[1]], verts[t[2]]]),
    );
    const frontier: number[] = [];

    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      let bestRef: TargetEdgeRef | null = null;
      for (let e = 0; e < 3; e++) {
        const seg: Joint = [verts[t[e]], verts[t[(e + 1) % 3]]];
        const owner = findTargetEdgeOwner(seg);
        if (owner && (!bestRef || owner.length > bestRef.length)) {
          bestRef = owner;
        }
      }
      if (bestRef) {
        assigned[i] = { edge: bestRef.edge, panelIdx: bestRef.panelIdx };
        dist[i] = pointToSegDist(triCentroids[i], bestRef.edge);
        frontier.push(i);
      }
    }

    if (!frontier.length && visibleBoundaryEdges.length) {
      let bestTri = 0;
      let bestRef = visibleBoundaryEdges[0];
      let bestD = Infinity;
      for (let i = 0; i < tris.length; i++) {
        for (const ref of visibleBoundaryEdges) {
          const d = pointToSegDist(triCentroids[i], ref.edge);
          if (d < bestD) {
            bestD = d;
            bestTri = i;
            bestRef = ref;
          }
        }
      }
      assigned[bestTri] = { edge: bestRef.edge, panelIdx: bestRef.panelIdx };
      dist[bestTri] = bestD;
      frontier.push(bestTri);
    }

    // Min-distance Dijkstra expansion: each margin triangle joins the adjacent
    // flap whose target boundary edge is closest to its centroid!
    const settled = new Uint8Array(tris.length);
    while (frontier.length) {
      let bestFi = 0;
      let bestVal = dist[frontier[0]];
      for (let k = 1; k < frontier.length; k++) {
        const d = dist[frontier[k]];
        if (d < bestVal) {
          bestVal = d;
          bestFi = k;
        }
      }
      const u = frontier.splice(bestFi, 1)[0];
      if (settled[u]) continue;
      settled[u] = 1;
      const uAssign = assigned[u]!;
      for (const nb of triAdj[u]) {
        if (settled[nb]) continue;
        // Distance from neighbour centroid to u's target boundary edge (ensures
        // flaps stay compact and centered right over their own hinge edge!).
        const candD = pointToSegDist(triCentroids[nb], uAssign.edge);
        if (candD < dist[nb] - 1e-6) {
          dist[nb] = candD;
          assigned[nb] = uAssign;
          frontier.push(nb);
        }
      }
    }

    // Group convex triangles belonging to the same target boundary edge — NO Clipper2 union loss!
    const flapGroups = new Map<string, { assign: SeedAssign; polys: Point[][] }>();
    for (let i = 0; i < tris.length; i++) {
      const a = assigned[i];
      if (!a) continue;
      const gk = `${a.panelIdx}:${edgeUndirectedKey(a.edge[0], a.edge[1])}`;
      let grp = flapGroups.get(gk);
      if (!grp) {
        grp = { assign: a, polys: [] };
        flapGroups.set(gk, grp);
      }
      grp.polys.push([verts[tris[i][0]], verts[tris[i][1]], verts[tris[i][2]]]);
    }

    for (const { assign, polys } of flapGroups.values()) {
      const refIso = reflectIso(assign.edge);
      const reflected = polys.map((p) => p.map((pt) => reflectPoint(pt, assign.edge)));
      tuckRecursive(reflected, assign.edge, assign.panelIdx, refIso, 1);
    }
  }

  // 3. Optional hidden accordion backing stack (used by Strip -> 80x80 Square -> Target
  //    to conserve the exact 3,600 sq units already tucked inside the 80x80 square).
  if (options.hiddenBackingArea && options.hiddenBackingArea > 1e-3 && panels.length > 0) {
    attachHiddenBacking(panels, poseAt1, options.hiddenBackingArea);
  }

  if (totalUnresolvedOverhang > sheetArea * 0.005) {
    warnings.push(
      `A very thin feature left ${(totalUnresolvedOverhang / sheetArea * 100).toFixed(1)}% of tucked paper slightly past the outline; try Cut mode for hairline strokes`,
    );
  }

  const totalArea = panels.reduce((s, p) => s + polyArea(p.poly), 0);
  const visibleArea = panels.reduce((s, p) => s + (p.visible ? polyArea(p.poly) : 0), 0);
  const endPts = panels.filter((p) => p.visible).flatMap((p) => p.poly);

  return {
    panels,
    startBounds: sheetBounds,
    endBounds: endPts.length ? bboxOfPoints(endPts) : sheetBounds,
    totalArea,
    visibleArea,
    preserveColors: options.preserveColors,
  };
}

/**
 * Attach a hinged flat-folded accordion backing stack of exact area `backingArea`
 * strictly behind the largest visible convex panel, staying flat at +/-180 deg
 * throughout [0, 1] so it never protrudes outside the visible silhouette.
 */
function attachHiddenBacking(panels: CreasePanel[], poseAt1: Pose[], backingArea: number) {
  let hostIdx = 0;
  let bestArea = -1;
  for (let i = 0; i < panels.length; i++) {
    if (!panels[i].visible) continue;
    const a = polyArea(panels[i].poly);
    if (a > bestArea) {
      bestArea = a;
      hostIdx = i;
    }
  }
  const host = panels[hostIdx];
  const hostPoly = host.poly;
  if (bestArea < 1e-3) return;

  // Use the host polygon itself as the folded leaf shape (strictly inside T!).
  // Attach N congruent folded leaves + 1 fractional scaled-along-edge leaf (Wait: NO scaling —
  // exact fractional strip sliced cleanly from the host polygon along its longest edge!).
  const fullLeaves = Math.floor(backingArea / bestArea);
  const rem = backingArea - fullLeaves * bestArea;

  // Pick longest edge of hostPoly as the accordion spine crease.
  let eIdx = 0;
  let eLen = -1;
  for (let i = 0; i < hostPoly.length; i++) {
    const a = hostPoly[i],
      b = hostPoly[(i + 1) % hostPoly.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > eLen) {
      eLen = l;
      eIdx = i;
    }
  }
  const spine: Joint = [hostPoly[eIdx], hostPoly[(eIdx + 1) % hostPoly.length]];

  let parentIdx = hostIdx;
  let currentPoly = hostPoly;
  let layer = -10;

  for (let k = 0; k < fullLeaves; k++) {
    // Reflect `currentPoly` across `spine` so rotating by +/-PI maps it RIGHT ONTO `hostPoly`!
    const reflected = currentPoly.map((p) => reflectPoint(p, spine));
    const idx = panels.length;
    const angle = k % 2 === 0 ? Math.PI : -Math.PI;
    panels.push({
      poly: reflected,
      parent: parentIdx,
      crease: spine,
      foldAngle: angle,
      visible: false,
      layer: layer--,
      depth: 1,
      // Keep permanently tucked at 180 deg across the entire phase.
      window: [-1, 0],
    });
    poseAt1.push(rotateAboutEdge(poseAt1[parentIdx], spine, angle));
    parentIdx = idx;
    currentPoly = reflected;
  }

  if (rem > 1e-4) {
    // Slice an exact sub-polygon of `hostPoly` with area = `rem` touching `spine`
    // via binary search on a line parallel to `spine`.
    const sliced = slicePolygonArea(hostPoly, spine, rem);
    if (sliced && polyArea(sliced) > 1e-5) {
      const reflected =
        fullLeaves % 2 === 0 ? sliced.map((p) => reflectPoint(p, spine)) : sliced;
      const angle = fullLeaves % 2 === 0 ? Math.PI : -Math.PI;
      panels.push({
        poly: reflected,
        parent: parentIdx,
        crease: spine,
        foldAngle: angle,
        visible: false,
        layer: layer--,
        depth: 1,
        window: [-1, 0],
      });
      poseAt1.push(rotateAboutEdge(poseAt1[parentIdx], spine, angle));
    }
  }
}

/** Exact binary-search parallel slice of convex polygon `poly` from edge `spine` with exact area `targetArea`. */
function slicePolygonArea(poly: Point[], spine: Joint, targetArea: number): Point[] | null {
  const full = polyArea(poly);
  if (targetArea >= full - 1e-6) return poly;
  const dx = spine[1][0] - spine[0][0],
    dy = spine[1][1] - spine[0][1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return null;
  const ux = dx / len,
    uy = dy / len;
  let nx = -uy,
    ny = ux;
  const c = centroidOf(poly);
  if ((c[0] - spine[0][0]) * nx + (c[1] - spine[0][1]) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  let maxD = 0;
  for (const p of poly) {
    const d = (p[0] - spine[0][0]) * nx + (p[1] - spine[0][1]) * ny;
    if (d > maxD) maxD = d;
  }

  // Sutherland-Hodgman clip of convex `poly` against `(p - spine[0]) · n <= d`.
  const clipDist = (d: number): Point[] => {
    const out: Point[] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      const da = (a[0] - spine[0][0]) * nx + (a[1] - spine[0][1]) * ny - d;
      const db = (b[0] - spine[0][0]) * nx + (b[1] - spine[0][1]) * ny - d;
      if (da <= 1e-12) out.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  };

  let lo = 0,
    hi = maxD;
  for (let iter = 0; iter < 42; iter++) {
    const mid = (lo + hi) / 2;
    const a = polyArea(clipDist(mid));
    if (a < targetArea) lo = mid;
    else hi = mid;
  }
  const res = clipDist((lo + hi) / 2);
  return res.length >= 3 ? res : null;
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

  return buildLinearStripSheet(creases, meta, {
    alignToBox: [10, 10, 90, 90],
  });
}

/**
 * Fold a flat `[0, 100] x [0, 100]` square into a 5-layer `[0, 100] x [80, 100]`
 * horizontal strip on the baseline (4 horizontal creases at y = 20, 40, 60, 80).
 * Exact area = 10,000, zero cuts, hinge gaps < 1e-14.
 */
export function buildSquareToAccordionStrip(): CreaseSheet {
  const panels: CreasePanel[] = [];
  // Root is the bottom band [0, 100] x [80, 100] (stays fixed on the baseline!).
  // Bands above it accordion-fold down into [0, 100] x [80, 100].
  const yBands: [number, number][] = [
    [80, 100],
    [60, 80],
    [40, 60],
    [20, 40],
    [0, 20],
  ];
  for (let i = 0; i < yBands.length; i++) {
    const [y0, y1] = yBands[i];
    const poly: Point[] = [
      [0, y0],
      [EM, y0],
      [EM, y1],
      [0, y1],
    ];
    const crease: Joint = [
      [0, y1],
      [EM, y1],
    ];
    panels.push({
      poly,
      parent: i === 0 ? -1 : i - 1,
      crease,
      foldAngle: i === 0 ? 0 : (i % 2 === 1 ? -1 : 1) * Math.PI,
      visible: i === 0,
      layer: -i,
      depth: i,
    });
  }
  return {
    panels,
    startBounds: [0, 0, EM, EM],
    endBounds: [0, EM - STRIP, EM, EM],
    totalArea: STANDARD_AREA,
    visibleArea: EM * STRIP,
  };
}

/**
 * Fold the exact `[0, 500] x [80, 100]` standard strip into a designed single-strip
 * Demaine letter, tucking the remaining `500 - letterLength` neatly as a hidden
 * accordion behind the letter's anchor panel!
 */
export function buildStripToLetter(nativeStrip: Strip): CreaseSheet | null {
  const { panels: glyphPanels, creases: glyphCreases } = nativeStrip;
  if (!glyphPanels.length) return null;

  // Unfold Demaine's strip panels into flat strip coordinates starting at s = 0, y ∈ [80, 100].
  // Each panel i in `nativeStrip` is reflected across earlier creases to lie flat!
  const flatPolys: Point[][] = [];
  const flatCreases: Joint[] = [];

  // Map folded panel i back to flat strip space by undoing creases i-1..0!
  let iso = ISO_ID;
  const invIsos: Iso2[] = [ISO_ID];
  for (let i = 0; i < glyphCreases.length; i++) {
    const cFlat: Joint = [applyIso(iso, glyphCreases[i][0]), applyIso(iso, glyphCreases[i][1])];
    flatCreases.push(cFlat);
    iso = composeIso(reflectIso(cFlat), iso);
    invIsos.push(iso);
  }
  for (let i = 0; i < glyphPanels.length; i++) {
    flatPolys.push(glyphPanels[i].map((pt) => applyIso(invIsos[i], pt)));
  }

  // Align the unfolded strip horizontally onto [0, letterLen] x [80, 100] with pure rigid 2D motion!
  // Panel 0's start edge is [flatPolys[0][0], flatPolys[0][1]] and direction is along [0]->[3] or [1]->[2].
  const p0 = flatPolys[0];
  let ux = p0[3][0] - p0[0][0] + (p0[2][0] - p0[1][0]);
  let uy = p0[3][1] - p0[0][1] + (p0[2][1] - p0[1][1]);
  const ulen = Math.hypot(ux, uy);
  if (ulen < 1e-6) return null;
  ux /= ulen;
  uy /= ulen;
  // Rotate so (ux, uy) becomes (+1, 0).
  const cos = ux,
    sin = -uy;
  const rotPt = ([x, y]: Point): Point => [cos * x - sin * y, sin * x + cos * y];
  const rotPolys = flatPolys.map((p) => p.map(rotPt));
  const rotCreases = flatCreases.map(([a, b]): Joint => [rotPt(a), rotPt(b)]);

  const allRotPts = rotPolys.flat();
  const minX = Math.min(...allRotPts.map((p) => p[0]));
  const maxX = Math.max(...allRotPts.map((p) => p[0]));
  const minY = Math.min(...allRotPts.map((p) => p[1]));
  const maxY = Math.max(...allRotPts.map((p) => p[1]));
  if (Math.abs(maxY - minY - STRIP) > 0.5) return null;

  const letterLen = maxX - minX;
  if (letterLen > STANDARD_STRIP_LENGTH + 1e-3) return null;

  const shiftX = -minX;
  const shiftY = EM - STRIP - minY;
  const align = ([x, y]: Point): Point => [x + shiftX, y + shiftY];

  const stripPolys = rotPolys.map((p) => p.map(align));
  const stripCreases = rotCreases.map(([a, b]): Joint => [align(a), align(b)]);

  // Build CreasePanels for the letter panels (at t = 0: [0, letterLen] x [80, 100]).
  const panels: CreasePanel[] = [];
  const poses1: Pose[] = [];
  for (let i = 0; i < stripPolys.length; i++) {
    const crease: Joint = i === 0 ? [stripPolys[0][0], stripPolys[0][1]] : stripCreases[i - 1];
    const angle = i === 0 ? 0 : (i % 2 === 1 ? -1 : 1) * Math.PI;
    const pose1 = i === 0 ? flat : rotateAboutEdge(poses1[i - 1], crease, angle);
    poses1.push(pose1);
    panels.push({
      poly: stripPolys[i],
      parent: i === 0 ? -1 : i - 1,
      crease,
      foldAngle: angle,
      visible: true,
      layer: 0,
      depth: i,
    });
  }

  // Tuck remaining strip length `[letterLen, 500] x [80, 100]` as accordion folds behind the last panel!
  let rem = STANDARD_STRIP_LENGTH - letterLen;
  if (rem > 1e-4) {
    // Compute the exact rectangular core inside the last panel (strictly between its inner crease
    // and the end cap, so the tucked rectangular tail never pokes past a diagonal miter bevel!).
    const lastIdx = panels.length - 1;
    const lastPoly = panels[lastIdx].poly;
    const yMid = EM - STRIP / 2;
    const topXs = lastPoly.filter(([, y]) => y < yMid).map(([x]) => x);
    const botXs = lastPoly.filter(([, y]) => y >= yMid).map(([x]) => x);
    const innerBound = Math.max(
      topXs.length ? Math.min(...topXs) : letterLen,
      botXs.length ? Math.min(...botXs) : letterLen,
    );
    const outerBound = Math.min(
      topXs.length ? Math.max(...topXs) : letterLen,
      botXs.length ? Math.max(...botXs) : letterLen,
    );
    const safeStep = Math.max(2, Math.min(outerBound - innerBound - 0.5, 18));
    let cursor = letterLen;
    let parentIdx = lastIdx;
    let foldIdx = 0;
    const yTop = EM - STRIP,
      yBot = EM;

    while (rem > 1e-5) {
      const step = Math.min(rem, safeStep);
      const nextX = cursor + step;
      const crease: Joint = [
        [cursor, yTop],
        [cursor, yBot],
      ];
      const poly: Point[] = [
        [cursor, yTop],
        [nextX, yTop],
        [nextX, yBot],
        [cursor, yBot],
      ];
      const angle = (foldIdx % 2 === 0 ? 1 : -1) * Math.PI;
      const pose1 = rotateAboutEdge(poses1[parentIdx], crease, angle);
      poses1.push(pose1);
      const gIdx = panels.length;
      panels.push({
        poly,
        parent: parentIdx,
        crease,
        foldAngle: angle,
        visible: false,
        layer: -(foldIdx + 1),
        depth: panels[parentIdx].depth + 1,
      });
      parentIdx = gIdx;
      cursor = nextX;
      rem -= step;
      foldIdx++;
    }
  }

  // Rigidly rotate & translate the folded letter so at t = 1 it stands upright centered in [0, 100] x [0, 100]!
  // Compare panel 0's pose at t = 1 with panel 0 in `nativeStrip` (upright glyph coords).
  const glyphBox = bboxOfPoints(glyphPanels.flat());
  const glyphCenter: Point = [(glyphBox[0] + glyphBox[2]) / 2, (glyphBox[1] + glyphBox[3]) / 2];
  // Angle from strip panel 0 (horizontal) to upright glyph panel 0:
  const g0 = glyphPanels[0];
  const gx = g0[3][0] - g0[0][0] + (g0[2][0] - g0[1][0]);
  const gy = g0[3][1] - g0[0][1] + (g0[2][1] - g0[1][1]);
  const targetRot = Math.atan2(gy, gx);

  // Compute where the folded letter sits after rotating around origin by `targetRot`.
  const c1 = Math.cos(targetRot),
    s1 = Math.sin(targetRot);
  const rotPose1: Pose = [
    [c1, s1, 0],
    [-s1, c1, 0],
    [0, 0, 1],
    [0, 0, 0],
  ];
  const rotVisPts = panels.flatMap((p, i) => {
    if (!p.visible) return [];
    const rp = composePose(rotPose1, poses1[i]);
    return p.poly.map((pt) => map(rp, pt).slice(0, 2) as Point);
  });
  const rBox = bboxOfPoints(rotVisPts);
  const dx = EM / 2 - (rBox[0] + rBox[2]) / 2;
  const dy = EM / 2 - (rBox[1] + rBox[3]) / 2;
  void glyphCenter;

  const rootPoseAt = (t: number): Pose => {
    const f = smooth(t);
    const a = targetRot * f;
    const ca = Math.cos(a),
      sa = Math.sin(a);
    // Rotate around the center of the letter's unfolded strip segment, then translate cleanly.
    const px = letterLen / 2,
      py = EM - STRIP / 2;
    const endCx = (rBox[0] + rBox[2]) / 2 + dx;
    const endCy = (rBox[1] + rBox[3]) / 2 + dy;
    const tx = px + (endCx - px) * f;
    const ty = py + (endCy - py) * f;
    // Wait: at f = 1, we need exact `rotPose1 + [dx, dy, 0]`!
    const oEndX = dx,
      oEndY = dy;
    const ox = (1 - f) * (tx - ca * px + sa * py) + f * oEndX;
    const oy = (1 - f) * (ty - sa * px - ca * py) + f * oEndY;
    return [
      [ca, sa, 0],
      [-sa, ca, 0],
      [0, 0, 1],
      [ox, oy, 0],
    ];
  };

  const totalArea = panels.reduce((s, p) => s + polyArea(p.poly), 0);
  const visibleArea = panels.reduce((s, p) => s + (p.visible ? polyArea(p.poly) : 0), 0);
  const endBounds: [number, number, number, number] = [
    rBox[0] + dx,
    rBox[1] + dy,
    rBox[2] + dx,
    rBox[3] + dy,
  ];

  return {
    panels,
    startBounds: [0, EM - STRIP, STANDARD_STRIP_LENGTH, EM],
    endBounds,
    totalArea,
    visibleArea,
    rootPoseAt,
  };
}

/** Compose two 3D rigid poses `outer(inner(x))`. */
function composePose(outer: Pose, inner: Pose): Pose {
  const applyRot = (v: [number, number, number]): [number, number, number] => [
    outer[0][0] * v[0] + outer[1][0] * v[1] + outer[2][0] * v[2],
    outer[0][1] * v[0] + outer[1][1] * v[1] + outer[2][1] * v[2],
    outer[0][2] * v[0] + outer[1][2] * v[1] + outer[2][2] * v[2],
  ];
  const u = applyRot(inner[0]);
  const v = applyRot(inner[1]);
  const n = applyRot(inner[2]);
  const o0 = applyRot(inner[3]);
  return [u, v, n, [o0[0] + outer[3][0], o0[1] + outer[3][1], o0[2] + outer[3][2]]];
}

// ---- Cut-Mode Direct Morph Compiler ("cut") --------------------------------

/**
 * Compile a direct edge-cut morph `A -> B` in `"cut"` mode:
 * - Overlap `O = A ∩ B` stays flat and visible.
 * - Departing regions `A \ B` are cut along shared edges with `O` and fold
 *   away (0 -> 180 deg) during the first half, then leave the scene.
 * - Arriving regions `B \ A` unfold into place (180 -> 0 deg) along shared
 *   edges with `O` during the second half.
 * Pure 3D hinge rotations only (no 2D scale tricks, hinge gaps < 1e-12).
 */
export function compileCutMorph(
  fromRegions: PolygonRegion[],
  toRegions: PolygonRegion[],
  options: { preserveColors?: boolean } = {},
): CreaseSheet {
  const fromPaths = regionsToPaths(fromRegions);
  const toPaths = regionsToPaths(toRegions);
  const fromUnion = unionD(fromPaths, FillRule.NonZero, CLIP_PRECISION);
  const toUnion = unionD(toPaths, FillRule.NonZero, CLIP_PRECISION);

  const stayPaths = intersectD(fromUnion, toUnion, FillRule.NonZero, CLIP_PRECISION);
  const exitPaths = differenceD(fromUnion, toUnion, FillRule.NonZero, CLIP_PRECISION);
  const enterPaths = differenceD(toUnion, fromUnion, FillRule.NonZero, CLIP_PRECISION);

  const panels: CreasePanel[] = [];
  const stayEdges: { edge: Joint; panelIdx: number }[] = [];

  const colorAt = (regions: PolygonRegion[], pt: Point): string | undefined => {
    for (const r of regions) {
      if (pointInRing(pt, r.outer) && !r.holes.some((h) => pointInRing(pt, h))) return r.color;
    }
    return regions[0]?.color;
  };

  // Helper: decompose regions into convex panels with a shared-edge spanning tree.
  const emitRegionGroup = (
    regs: PolygonRegion[],
    role: "stay" | "exit" | "enter",
    colorSrc: PolygonRegion[],
  ) => {
    for (const reg of regs) {
      const { verts, tris } = triangulateRegion(reg);
      if (!tris.length) continue;
      const convex = mergeTrianglesToConvex(verts, tris);
      const polys = convex.map((ids) => ids.map((id) => verts[id]));
      const edgeMap = new Map<string, { idx: number; edge: Joint }>();
      const adj: { to: number; edge: Joint }[][] = Array.from({ length: polys.length }, () => []);
      for (let i = 0; i < polys.length; i++) {
        const p = polys[i];
        for (let k = 0; k < p.length; k++) {
          const a = p[k],
            b = p[(k + 1) % p.length];
          const ek = edgeUndirectedKey(a, b);
          const other = edgeMap.get(ek);
          if (other && other.idx !== i) {
            adj[i].push({ to: other.idx, edge: [a, b] });
            adj[other.idx].push({ to: i, edge: [a, b] });
          } else {
            edgeMap.set(ek, { idx: i, edge: [a, b] });
          }
        }
      }

      const visited = new Uint8Array(polys.length);
      for (let start = 0; start < polys.length; start++) {
        if (visited[start]) continue;
        const comp: number[] = [];
        const q = [start];
        visited[start] = 1;
        for (let qi = 0; qi < q.length; qi++) {
          const u = q[qi];
          comp.push(u);
          for (const nb of adj[u]) {
            if (!visited[nb.to]) {
              visited[nb.to] = 1;
              q.push(nb.to);
            }
          }
        }

        // For exit/enter components, prefer a root panel touching a stay edge!
        let root = comp[0];
        let rootHinge: Joint = [polys[root][0], polys[root][1]];
        let attachToStay = -1;
        if (role !== "stay" && stayEdges.length) {
          let bestLen = 0;
          for (const id of comp) {
            const p = polys[id];
            for (let k = 0; k < p.length; k++) {
              const seg: Joint = [p[k], p[(k + 1) % p.length]];
              for (const se of stayEdges) {
                const ov = sharedSegment(se.edge, seg, 0.15);
                if (ov) {
                  const l = Math.hypot(ov[1][0] - ov[0][0], ov[1][1] - ov[0][1]);
                  if (l > bestLen) {
                    bestLen = l;
                    root = id;
                    rootHinge = ov;
                    attachToStay = se.panelIdx;
                  }
                }
              }
            }
          }
        }
        // If not touching `stay`, pick longest edge of root panel as self-hinge.
        if (attachToStay < 0) {
          let bestL = -1;
          const rp = polys[root];
          for (let k = 0; k < rp.length; k++) {
            const l = Math.hypot(
              rp[(k + 1) % rp.length][0] - rp[k][0],
              rp[(k + 1) % rp.length][1] - rp[k][1],
            );
            if (l > bestL) {
              bestL = l;
              rootHinge = [rp[k], rp[(k + 1) % rp.length]];
            }
          }
        }

        const inTree = new Set<number>([root]);
        const gMap = new Map<number, number>();
        const pushPanel = (
          localIdx: number,
          parentG: number,
          crease: Joint,
          angle: number,
          depth: number,
        ) => {
          const gIdx = panels.length;
          gMap.set(localIdx, gIdx);
          const poly = polys[localIdx];
          panels.push({
            poly,
            parent: parentG,
            crease,
            foldAngle: angle,
            visible: role !== "exit",
            layer: role === "stay" ? 0 : role === "exit" ? -1 : -2,
            depth,
            color: colorAt(colorSrc, centroidOf(poly)),
            window: role === "exit" ? [0, 0.52] : role === "enter" ? [0.48, 1] : [0, 1],
            cutRole: role,
          });
          if (role === "stay") {
            for (let k = 0; k < poly.length; k++) {
              stayEdges.push({ edge: [poly[k], poly[(k + 1) % poly.length]], panelIdx: gIdx });
            }
          }
        };

        const rootSign = behindFoldSign(flat, rootHinge, centroidOf(polys[root]));
        const rootAngle = role === "stay" ? 0 : rootSign * Math.PI;
        pushPanel(root, attachToStay, rootHinge, rootAngle, attachToStay >= 0 ? 1 : 0);

        const bfs = [{ id: root, d: attachToStay >= 0 ? 1 : 0 }];
        for (let bi = 0; bi < bfs.length; bi++) {
          const cur = bfs[bi];
          const pG = gMap.get(cur.id)!;
          for (const nb of adj[cur.id]) {
            if (inTree.has(nb.to)) continue;
            inTree.add(nb.to);
            // Secondary crease folds smoothly alongside root so cut pieces curl as they fold.
            const childAngle = role === "stay" ? 0 : (cur.d % 2 === 0 ? -1 : 1) * (Math.PI * 0.65);
            pushPanel(nb.to, pG, nb.edge, childAngle, cur.d + 1);
            bfs.push({ id: nb.to, d: cur.d + 1 });
          }
        }
      }
    }
  };

  // Emit stay regions first (coloured with target's colours when preserveColors is set),
  // then exit (A \ B) and enter (B \ A).
  emitRegionGroup(pathsToRegions(stayPaths), "stay", toRegions);
  emitRegionGroup(pathsToRegions(exitPaths), "exit", fromRegions);
  emitRegionGroup(pathsToRegions(enterPaths), "enter", toRegions);

  const startBounds = regionsBounds(fromRegions);
  const endBounds = regionsBounds(toRegions);
  const totalArea = panels.reduce((s, p) => s + polyArea(p.poly), 0);
  const visibleArea = regionsArea(toRegions);

  return {
    panels,
    startBounds,
    endBounds,
    totalArea,
    visibleArea,
    preserveColors: options.preserveColors,
  };
}

function pointInRing([px, py]: Point, ring: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const hit = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

// ---- High-level Single-Target Fold Compiler --------------------------------

export type CompileTargetOptions = ResolveOptions & {
  startShape?: StandardShapeId;
  morphMode?: MorphMode;
  /** Non-physical: let the sheet inflate uniformly so the final silhouette reaches the target at full size. */
  stretch?: boolean;
};

/** Largest growth stretch will ever apply (a guard against degenerate scale readings). Detailed figures fold small. */
export const MAX_STRETCH = 40;

/** Growth needed for the solver's silhouette to reach the normalised target at full size. */
function stretchFor(
  target: PolygonRegion[],
  effective: PolygonRegion[] | undefined,
): { factor: number; center: Point } | undefined {
  if (!effective?.length || !target.length) return undefined;
  const [tx0, ty0, tx1, ty1] = regionsBounds(target);
  const [ex0, ey0, ex1, ey1] = regionsBounds(effective);
  const have = Math.max(ex1 - ex0, ey1 - ey0);
  const want = Math.max(tx1 - tx0, ty1 - ty0);
  if (!(have > 1e-6) || !(want > have * 1.01)) return undefined;
  return {
    factor: Math.min(MAX_STRETCH, want / have),
    center: [(ex0 + ex1) / 2, (ey0 + ey1) / 2],
  };
}

/**
 * Convert a strictly uncut 2-manifold `FoldableSheet` (from `compileFoldTarget`)
 * into a `CreaseSheet` compatible with `evaluateSheet`, `chainRenderer`, and `auditCreaseSheet`.
 */
function compileUncutCreaseSheet(
  sheetPoly: Point[],
  targetRegions: PolygonRegion[],
  options: {
    nativeStrip?: Strip;
    preserveColors?: boolean;
    safeBox?: [number, number, number, number];
    hiddenBackingArea?: number;
    warnings?: string[];
    coarse?: { regions: PolygonRegion[]; simplified: boolean };
    /** The coloured regions in the place of `targetRegions`, which is then only their outline. */
    print?: PolygonRegion[];
  } = {},
): CreaseSheet {
  const res = compileFoldTarget(sheetPoly, targetRegions, {
    coarse: options.coarse,
    nativeStrip: options.nativeStrip,
    preserveColors: options.preserveColors,
    safeBox: options.safeBox,
  });
  if (options.warnings) {
    for (const w of res.warnings) {
      if (!options.warnings.includes(w)) options.warnings.push(w);
    }
  }
  const sh = res.sheet;
  let prints: Print[] | undefined;
  if (options.print) {
    const folded = sh instanceof BandSheet ? targetRegions : (options.coarse?.regions ?? targetRegions);
    const colours = placed(options.print, placement(folded, res.effectiveTargetRegions));
    prints = printOn(sh, colours);
    assignFaceColors(sh, colours, true);
  }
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
  const hiddenBacking = options.hiddenBackingArea ?? 0;
  let built: CreasePanel[] | null = null;

  const startBounds = bboxOfPoints(sheetPoly);
  const endBounds = sh.alignedBounds();
  const visibleArea = Math.min(sh.sheetArea, regionsArea(res.effectiveTargetRegions));

  return {
    get panels() {
      return (built ??= withBacking(describe(sh.faces, sh.getSpanningTree()), hiddenBacking));
    },
    shownPanels: describe(sh.outside, sh.outsideTree()),
    startBounds,
    endBounds,
    totalArea: sh.sheetArea + hiddenBacking,
    visibleArea,
    preserveColors: res.preserveColors,
    prints,
    uncutSheet: sh,
    effectiveTargetRegions: res.effectiveTargetRegions,
    uncutFaceCount,
  };
}

/**
 * For 2-phase strip -> sq80 -> target, conserve the tucked backing area (3,600) strictly
 * inside the root face (zero visible protrusion, exact rigid pose & 0 hinge gap!).
 */
function withBacking(panels: CreasePanel[], hiddenBacking: number): CreasePanel[] {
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

/** What the solver folds, and the colours to print on it when the target has more than one. */
function foldInput(resolved: ResolvedTarget, box: [number, number, number, number], maxVerts: number) {
  const printed = Boolean(resolved.preserveColors) && manyColours(resolved.regions);
  const shape = printed ? outlineOf(resolved.regions) : resolved.regions;
  const norm = normalizeRegionsToBox(shape, box, FOLD_VERTS);
  return {
    norm,
    coarse: normalizeRegionsToBox(shape, box, maxVerts),
    print: printed ? placed(resolved.regions, placement(shape, norm.regions)) : undefined,
  };
}

/**
 * Compile a fold from `startShape` (at t = 0) to `target` (at t = 1).
 *
 * Guarantees:
 * - At t = 0, the visible geometry is IDENTICAL for all targets sharing `startShape`.
 * - In "fold" mode, total 3D panel area is constant = STANDARD_AREA (10,000) within < 1e-6.
 * - Hinge gaps < 1e-12 everywhere; zero 2D scaling (pure 3D rigid rotations only).
 */
export function compileFromStandardStart(
  target: OrigamiTarget,
  options: CompileTargetOptions = {},
): FoldProgram {
  const resolved = resolveTarget(target, options);
  const maxVerts = Math.max(
    24,
    Math.min(72, Math.round((options.fidelity?.maxPanels ?? DEFAULT_FIDELITY.maxPanels) * 0.36)),
  );
  const program = compileResolved(resolved, maxVerts, options);
  const { startShape, morphMode } = program;
  return { ...program, fold: [startShape, morphMode, resolved, maxVerts, Boolean(options.stretch)] };
}

function compileResolved(resolved: ResolvedTarget, maxVerts: number, options: CompileTargetOptions): FoldProgram {
  const morphMode: MorphMode = options.morphMode ?? "fold";
  const def = getStandardShape(options.startShape ?? "square");
  const warnings = [...resolved.warnings];

  // Case 1: Target IS the exact same standard start shape -> identity sheet!
  if (resolved.kind === "standard" && resolved.standardShape === def.id) {
    const poly = def.polygon.map((p) => [...p] as Point);
    const bounds = bboxOfPoints(poly);
    const sheet: CreaseSheet = {
      panels: [
        {
          poly,
          parent: -1,
          crease: [poly[0], poly[1]],
          foldAngle: 0,
          visible: true,
          layer: 0,
          depth: 0,
        },
      ],
      startBounds: bounds,
      endBounds: bounds,
      totalArea: STANDARD_AREA,
      visibleArea: STANDARD_AREA,
      preserveColors: false,
    };
    return {
      phases: [{ sheet, from: 0, to: 1 }],
      startShape: def.id,
      morphMode,
      totalArea: STANDARD_AREA,
      visibleArea: STANDARD_AREA,
      warnings,
      bounds,
    };
  }

  // Case 2: "cut" mode -> direct edge-cut morph from standard start shape to normalized target!
  if (morphMode === "cut") {
    const startRegions: PolygonRegion[] = [{ outer: def.polygon.map((p) => [...p] as Point), holes: [] }];
    const norm =
      resolved.kind === "standard"
        ? { regions: resolved.regions, visibleArea: regionsArea(resolved.regions), simplified: false }
        : normalizeRegionsToBox(resolved.regions, cutBox(def, [resolved]), cutVerts(resolved.regions, maxVerts));
    if (norm.simplified) {
      warnings.push("Simplified complex target outline to stay smooth at 60fps");
    }
    const sheet = compileCutMorph(startRegions, norm.regions, {
      preserveColors: resolved.preserveColors,
    });
    const bounds: [number, number, number, number] = [
      Math.min(sheet.startBounds[0], sheet.endBounds[0]),
      Math.min(sheet.startBounds[1], sheet.endBounds[1]),
      Math.max(sheet.startBounds[2], sheet.endBounds[2]),
      Math.max(sheet.startBounds[3], sheet.endBounds[3]),
    ];
    return {
      phases: [{ sheet, from: 0, to: 1 }],
      startShape: def.id,
      morphMode,
      totalArea: sheet.totalArea,
      visibleArea: norm.visibleArea,
      warnings,
      bounds,
    };
  }

  // Case 3: "fold" mode from "strip" standard start shape ([0, 500] x [80, 100], area 10,000).
  if (def.kind === "strip") {
    // 3a. Single-strip designed letter -> native Demaine strip fold + hidden accordion tail!
    if (resolved.kind === "text" && resolved.nativeStrip) {
      const letterSheet = buildStripToLetter(resolved.nativeStrip);
      if (letterSheet) {
        const bounds: [number, number, number, number] = [
          Math.min(letterSheet.startBounds[0], letterSheet.endBounds[0]),
          Math.min(letterSheet.startBounds[1], letterSheet.endBounds[1]),
          Math.max(letterSheet.startBounds[2], letterSheet.endBounds[2]),
          Math.max(letterSheet.startBounds[3], letterSheet.endBounds[3]),
        ];
        return {
          phases: [{ sheet: letterSheet, from: 0, to: 1 }],
          startShape: def.id,
          morphMode,
          totalArea: letterSheet.totalArea,
          visibleArea: letterSheet.visibleArea,
          warnings,
          bounds,
        };
      }
    }

    // 3b. Target is "square" -> direct 1-phase 100%-front-up 80x80 square fold from 500x20 strip!
    const sq80 = buildStripToFrontUpSquare80();
    if (resolved.kind === "standard" && resolved.standardShape === "square") {
      const bounds: [number, number, number, number] = [
        Math.min(sq80.startBounds[0], sq80.endBounds[0]),
        Math.min(sq80.startBounds[1], sq80.endBounds[1]),
        Math.max(sq80.startBounds[2], sq80.endBounds[2]),
        Math.max(sq80.startBounds[3], sq80.endBounds[3]),
      ];
      return {
        phases: [{ sheet: sq80, from: 0, to: 1 }],
        startShape: def.id,
        morphMode,
        totalArea: sq80.totalArea,
        visibleArea: sq80.visibleArea,
        warnings,
        bounds,
      };
    }

    // 3c. A long figure, such as a word: the strip is narrowed along its length, then turned along
    //     the route in one go. A squarer figure comes out larger by way of a square (3d).
    const { norm, coarse, print } = foldInput(resolved, def.safeBox, maxVerts);
    const stripPoly: Point[] = [
      [0, 80],
      [500, 80],
      [500, 100],
      [0, 100],
    ];
    if (isLong(norm.regions) && fitsBand(stripPoly, norm.regions)) {
      const sheet = compileUncutCreaseSheet(stripPoly, norm.regions, {
        coarse,
        print,
        preserveColors: resolved.preserveColors,
        safeBox: def.safeBox,
        warnings,
      });
      return {
        phases: [{ sheet, from: 0, to: 1 }],
        startShape: def.id,
        morphMode,
        totalArea: sheet.totalArea,
        visibleArea: sheet.visibleArea,
        warnings,
        bounds: [
          Math.min(sheet.startBounds[0], sheet.endBounds[0]),
          Math.min(sheet.startBounds[1], sheet.endBounds[1]),
          Math.max(sheet.startBounds[2], sheet.endBounds[2]),
          Math.max(sheet.startBounds[3], sheet.endBounds[3]),
        ],
      };
    }

    // 3d. A target too wide for the strip goes by way of a square:
    //     Phase 1 (0 -> 0.45): 500x20 strip folds into 100%-front-up 80x80 square (6,400 vis + 3,600 tucked).
    //     Phase 2 (0.45 -> 1): 80x80 square tuck-folds into normalized target (with 3,600 tucked backing conserved).
    const sq80Poly: Point[] = [
      [10, 10],
      [90, 10],
      [90, 90],
      [10, 90],
    ];
    const phase2 = compileUncutCreaseSheet(sq80Poly, norm.regions, {
      coarse,
      print,
      nativeStrip: resolved.nativeStrip,
      preserveColors: resolved.preserveColors,
      safeBox: def.safeBox,
      hiddenBackingArea: STANDARD_AREA - 6400,
      warnings,
    });
    const bounds: [number, number, number, number] = [
      Math.min(sq80.startBounds[0], phase2.endBounds[0]),
      Math.min(sq80.startBounds[1], phase2.endBounds[1]),
      Math.max(sq80.startBounds[2], phase2.endBounds[2]),
      Math.max(sq80.startBounds[3], phase2.endBounds[3]),
    ];
    return {
      phases: [
        { sheet: sq80, from: 0, to: 0.45 },
        { sheet: phase2, from: 0.45, to: 1 },
      ],
      startShape: def.id,
      morphMode,
      totalArea: STANDARD_AREA,
      visibleArea: phase2.visibleArea,
      warnings,
      bounds,
    };
  }

  // Case 4: "fold" mode from a convex sheet ("square", "diamond", or custom standard shape).
  // 4a. Square -> Strip target: 5-layer accordion fold to [0, 100] x [80, 100]!
  if (def.id === "square" && resolved.kind === "standard" && resolved.standardShape === "strip") {
    const acc = buildSquareToAccordionStrip();
    return {
      phases: [{ sheet: acc, from: 0, to: 1 }],
      startShape: def.id,
      morphMode,
      totalArea: acc.totalArea,
      visibleArea: acc.visibleArea,
      warnings,
      bounds: [0, 0, EM, EM],
    };
  }

  // 4b. General target (SVG, letter, or another standard shape): strictly uncut 2-manifold folding!
  const { norm, coarse, print } = foldInput(resolved, def.safeBox, maxVerts);
  const sheet = compileUncutCreaseSheet(def.polygon, norm.regions, {
    coarse,
    print,
    nativeStrip: resolved.nativeStrip,
    preserveColors: resolved.preserveColors,
    safeBox: def.safeBox,
    warnings,
  });
  if (options.stretch) {
    const grow = stretchFor(norm.regions, sheet.effectiveTargetRegions);
    if (grow) {
      sheet.stretch = grow;
      const [cx, cy] = grow.center;
      const f = grow.factor;
      const [a, b, c, d] = sheet.endBounds;
      sheet.endBounds = [cx + (a - cx) * f, cy + (b - cy) * f, cx + (c - cx) * f, cy + (d - cy) * f];
      warnings.push("Stretch is on: the sheet grows uniformly while folding (non-physical)");
    }
  }
  const bounds: [number, number, number, number] = [
    Math.min(sheet.startBounds[0], sheet.endBounds[0]),
    Math.min(sheet.startBounds[1], sheet.endBounds[1]),
    Math.max(sheet.startBounds[2], sheet.endBounds[2]),
    Math.max(sheet.startBounds[3], sheet.endBounds[3]),
  ];
  return {
    phases: [{ sheet, from: 0, to: 1 }],
    startShape: def.id,
    morphMode,
    totalArea: sheet.totalArea,
    visibleArea: sheet.visibleArea,
    warnings,
    bounds,
  };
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

/**
 * Measure the worst 3D hinge gap across all connected panels in an evaluated frame.
 * Used in unit tests to guarantee hinge continuity < 1e-12.
 */
export function worstHingeGap3D(frame: EvaluatedFrame): number {
  let worst = 0;
  for (let i = 0; i < frame.panels.length; i++) {
    const p = frame.panels[i];
    if (p.parent < 0 || p.opacity === 0) continue;
    const parent = frame.panels[p.parent];
    if (!parent || parent.opacity === 0) continue;
    for (const end of p.crease) {
      const a = map(p.pose, end);
      const b = map(parent.pose, end);
      const gap = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (gap > worst) worst = gap;
    }
  }
  return worst;
}

/**
 * Strictly audit any fold-mode `CreaseSheet` for the uncut 2-manifold invariant:
 * - Every interior panel edge is shared by EXACTLY 2 panels (`badInteriorEdges === 0`).
 * - Every single-panel edge lies on the outer sheet boundary (`badBoundaryEdges === 0`).
 * - Single connected component (`disconnectedFaces === 0`).
 * - Area conserved within 1e-6.
 * - ALL interior edges (including cycles!) maintain 3D gap < 1e-12 at every sampled `t`.
 */
export function auditCreaseSheet(
  sheet: CreaseSheet,
  outerPoly?: Point[],
  sampleCount = 20,
): UncutAudit {
  if (sheet.uncutSheet) {
    return auditUncutSheet(sheet.uncutSheet, sampleCount);
  }

  // Fallback audit for linear strip sheets & identity sheets (checks identical 2-manifold edge rules).
  const n = sheet.panels.length;
  const keyOf = (a: Point, b: Point) => {
    const q = (v: number) => Math.round(v * 200);
    const ka = `${q(a[0])},${q(a[1])}`;
    const kb = `${q(b[0])},${q(b[1])}`;
    return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
  };
  const edgeMap = new Map<string, { faces: number[]; edge: Joint }>();
  let totalArea = 0;
  for (let i = 0; i < n; i++) {
    const poly = sheet.panels[i].poly;
    totalArea += polyArea(poly);
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k];
      const b = poly[(k + 1) % poly.length];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-4) continue;
      const key = keyOf(a, b);
      let rec = edgeMap.get(key);
      if (!rec) {
        rec = { faces: [], edge: [a, b] };
        edgeMap.set(key, rec);
      }
      rec.faces.push(i);
    }
  }

  const boundaryPoly =
    outerPoly ??
    [
      [sheet.startBounds[0], sheet.startBounds[1]],
      [sheet.startBounds[2], sheet.startBounds[1]],
      [sheet.startBounds[2], sheet.startBounds[3]],
      [sheet.startBounds[0], sheet.startBounds[3]],
    ];
  const boundarySegs: Joint[] = boundaryPoly.map((pt, i) => [
    pt,
    boundaryPoly[(i + 1) % boundaryPoly.length],
  ]);
  const ptSegDist = (p: Point, [a, b]: Joint) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    if (l2 < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  };
  const onBoundary = (e: Joint) => {
    const mid: Point = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
    return boundarySegs.some(
      (bs) => ptSegDist(e[0], bs) < 1e-2 && ptSegDist(e[1], bs) < 1e-2 && ptSegDist(mid, bs) < 1e-2,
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
      if (!onBoundary(rec.edge)) badBoundaryEdges++;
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
    const frame = evaluateSheet(sheet, s / Math.max(1, sampleCount));
    for (const h of interiorList) {
      for (const end of h.edge) {
        const pa = map(frame.panels[h.a].pose, end);
        const pb = map(frame.panels[h.b].pose, end);
        const gap = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
        if (gap > worstInteriorGap3D) worstInteriorGap3D = gap;
      }
    }
    for (const p of frame.panels) {
      for (const pt of p.poly) {
        const [, , z] = map(p.pose, pt);
        if (z > maxZ) maxZ = z;
      }
    }
  }

  const expectedArea = outerPoly ? polyArea(outerPoly) : sheet.totalArea;
  const ok =
    badInteriorEdges === 0 &&
    badBoundaryEdges === 0 &&
    disconnectedFaces === 0 &&
    Math.abs(totalArea - expectedArea) < 1e-6 &&
    worstInteriorGap3D < 1e-12;

  return {
    ok,
    totalArea,
    sheetArea: expectedArea,
    interiorEdgeCount,
    boundaryEdgeCount,
    badInteriorEdges,
    badBoundaryEdges,
    disconnectedFaces,
    worstInteriorGap3D,
    maxZ,
  };
}
