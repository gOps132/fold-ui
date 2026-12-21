import type { Point } from "./geometry";
import type { PolygonRegion } from "./mesh";
import { resolveTarget, svgTarget } from "./morph";
import { parseSvg, rasterize, type SvgShape } from "./svg";
import { skeletonStats } from "./skeleton";

/**
 * Slice 1 of the uncut solver (docs/uncut-solver.md): a decomposition report for
 * an SVG. Analysis only. It reads the target the solver already resolves,
 * counts islands and holes from the polygons, measures the skeleton and radius
 * of every island, and names the solver class the later slices will dispatch to.
 * It never folds anything and never throws.
 */
export type IslandClass = "band" | "solid";
export type SolverClass = "none" | "solid" | "band" | "composite";

export type IslandReport = {
  index: number;
  /** Area in the target's normalised units squared. */
  area: number;
  holes: number;
  bbox: [number, number, number, number];
  class: IslandClass;
  skeleton: {
    ends: number;
    junctions: number;
    cycles: number;
    /** Centreline length in normalised units. */
    length: number;
  };
  /** Stroke width 2r along the skeleton, normalised units. */
  width: { min: number; median: number; max: number; /** std / mean */ cv: number };
  /** Skeleton length / median width. Large means band-like. */
  aspect: number;
};

export type Decomposition = {
  islandCount: number;
  holeCount: number;
  /** Island pairs that touch at a point or edge (gap below 0.1 % of the diagonal). */
  pinches: number;
  /** Smallest gap between each island pair, normalised units. */
  gaps: { a: number; b: number; distance: number }[];
  islands: IslandReport[];
  solver: SolverClass;
  warnings: string[];
};

/** Raster side used for the skeleton. */
const RASTER = 256;
/** A band has a long centreline compared with its width and a steady width. */
export const BAND_MIN_ASPECT = 4;
export const BAND_MAX_CV = 0.4;
const PINCH_FRACTION = 1e-3;

const stats = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((s, v) => s + v, 0) / (values.length || 1);
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / (values.length || 1);
  return {
    min: sorted[0] ?? 0,
    median: sorted[sorted.length >> 1] ?? 0,
    max: sorted.at(-1) ?? 0,
    cv: mean ? Math.sqrt(variance) / mean : 0,
  };
};

const bboxOf = (rings: Point[][]): [number, number, number, number] => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const ring of rings)
    for (const [x, y] of ring) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  return [x0, y0, x1, y1];
};

const shoelace = (ring: Point[]) => {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return Math.abs(s) / 2;
};

const pointSegment = ([px, py]: Point, [ax, ay]: Point, [bx, by]: Point) => {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

/** Smallest distance between the outer rings of two regions (vertex to segment, both ways). */
function ringGap(a: Point[], b: Point[]) {
  let best = Infinity;
  const scan = (from: Point[], to: Point[]) => {
    for (const p of from)
      for (let i = 0, j = to.length - 1; i < to.length; j = i++)
        best = Math.min(best, pointSegment(p, to[j], to[i]));
  };
  scan(a, b);
  scan(b, a);
  return best;
}

function maskOf(region: PolygonRegion, bounds: [number, number, number, number]) {
  const shape: SvgShape = {
    rings: [region.outer, ...region.holes],
    fill: true,
    evenodd: true,
    stroke: 0,
  };
  const { alpha, scale } = rasterize([shape], RASTER, bounds);
  const mask = new Uint8Array(alpha.length);
  for (let i = 0; i < mask.length; i++) mask[i] = alpha[i] >= 128 ? 1 : 0;
  return { mask, scale };
}

export function decompose(markup: string): Decomposition {
  const empty = (warning: string): Decomposition => ({
    islandCount: 0,
    holeCount: 0,
    pinches: 0,
    gaps: [],
    islands: [],
    solver: "none",
    warnings: [warning],
  });
  try {
    if (!parseSvg(markup).shapes.length) return empty("No filled or stroked shapes");
    const target = resolveTarget(svgTarget(markup, {}, "decompose"));
    const regions = target.regions.filter((r) => r.outer.length >= 3);
    if (!regions.length) return empty(target.warnings[0] ?? "No filled or stroked shapes");

    const all = bboxOf(regions.map((r) => r.outer));
    const diagonal = Math.hypot(all[2] - all[0], all[3] - all[1]);
    const islands: IslandReport[] = regions.map((region, index) => {
      const { mask, scale } = maskOf(region, all);
      const s = skeletonStats(mask, RASTER, RASTER);
      const widths = s.widths.map((v) => v / scale);
      const width = stats(widths);
      const length = s.length / scale;
      const aspect = width.median ? length / width.median : 0;
      const area = shoelace(region.outer) - region.holes.reduce((t, h) => t + shoelace(h), 0);
      return {
        index,
        area,
        holes: region.holes.length,
        bbox: bboxOf([region.outer]),
        class: aspect >= BAND_MIN_ASPECT && width.cv <= BAND_MAX_CV ? "band" : "solid",
        skeleton: { ends: s.ends, junctions: s.junctions, cycles: s.cycles, length },
        width,
        aspect,
      };
    });

    const gaps: Decomposition["gaps"] = [];
    for (let a = 0; a < regions.length; a++)
      for (let b = a + 1; b < regions.length; b++)
        gaps.push({ a, b, distance: ringGap(regions[a].outer, regions[b].outer) });

    const solver: SolverClass =
      islands.length > 1 ? "composite" : islands[0].class === "band" ? "band" : "solid";
    return {
      islandCount: islands.length,
      holeCount: islands.reduce((t, i) => t + i.holes, 0),
      pinches: gaps.filter((g) => g.distance <= PINCH_FRACTION * diagonal).length,
      gaps,
      islands,
      solver,
      warnings: [...target.warnings],
    };
  } catch (error) {
    return empty(`Could not decompose the SVG (${(error as Error).message})`);
  }
}
