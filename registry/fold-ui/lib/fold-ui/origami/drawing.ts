/**
 * A drawing in the strip engine: which paper strips make it, and which regions
 * a single sheet has to cover. Pure geometry, no DOM.
 */
import type { Point } from "./geometry";
import { EM } from "./layout";
import { buildMesh, resolveLayers, type PolygonRegion } from "./mesh";
import { rowStrips } from "./rows";
import { analyze } from "./skeleton";
import { stripFromRoute, type Strip, type StripGlyph } from "./strip";
import { DEFAULT_FIDELITY, LIMITS, paintLayers, parseSvg, rasterize } from "./svg";

/** An SVG to fold in place of text. */
export type DrawingSpec = {
  /** SVG markup. */
  svg: string;
  /** Print the drawing's own colours on the paper. */
  preserveColors?: boolean;
};

/** Below this overlap a strip along the middle of the lines no longer looks like the drawing. */
const TRACED_ENOUGH = 0.8;
/** Strips thinner than this, in EM units, are lines rather than paper. */
const THINNEST = 3;
const RES = LIMITS.raster * 2;

const boxOf = (points: Point[]) => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1] as [number, number, number, number];
};

const within = ([x, y]: Point, ring: Point[]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i],
      [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
};

/** The colour under a point, or of the region nearest to it. */
function colourAt(p: Point, regions: PolygonRegion[]) {
  let near: string | undefined,
    best = Infinity;
  for (const { outer, holes, color } of regions) {
    if (within(p, outer) && !holes.some((h) => within(p, h))) return color;
    for (const q of outer) {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < best) [best, near] = [d, color];
    }
  }
  return near;
}

const cover = (rings: Point[][][], box: [number, number, number, number]) =>
  rasterize(
    rings.map((r) => ({ rings: r, fill: true, evenodd: true, stroke: 0 })),
    RES,
    box,
  );

/** One strip along the middle of every line, as wide as the lines are. */
function tracedStrips(regions: PolygonRegion[]): Strip[] | undefined {
  const box = boxOf(regions.flatMap((r) => r.outer));
  const { alpha, scale } = cover(
    regions.map((r) => [r.outer, ...r.holes]),
    box,
  );
  const analysis = analyze(alpha, RES, RES);
  if (!(analysis.stroke / scale >= THINNEST)) return undefined;
  const strips = analysis
    .route(analysis.stroke)
    .map((route) => stripFromRoute(route, analysis.stroke))
    .filter((s) => s.panels.length);
  if (!strips.length) return undefined;
  // The mask centres the box; undo that to land back on the drawing.
  const ox = (RES - (box[2] - box[0]) * scale) / 2,
    oy = (RES - (box[3] - box[1]) * scale) / 2;
  const back = ([x, y]: Point): Point => [box[0] + (x - ox) / scale, box[1] + (y - oy) / scale];
  const placed = strips.map((s) => ({
    ...s,
    panels: s.panels.map((poly) => poly.map(back)),
    creases: s.creases.map(([a, b]): [Point, Point] => [back(a), back(b)]),
  }));
  const paper = cover(
    placed.flatMap((s) => s.panels.map((p) => [p])),
    box,
  ).alpha;
  let both = 0,
    either = 0;
  for (let i = 0; i < alpha.length; i++) {
    if (alpha[i] && paper[i]) both++;
    if (alpha[i] || paper[i]) either++;
  }
  return both / either >= TRACED_ENOUGH ? placed : undefined;
}

/** Regions of a drawing, EM tall with its left edge at 0, or none if it has no ink. */
export function drawingRegions({ svg }: DrawingSpec): { regions: PolygonRegion[]; width: number; warnings: string[] } {
  let regions: PolygonRegion[] = [];
  const warnings: string[] = [];
  try {
    const parsed = parseSvg(svg);
    warnings.push(...parsed.warnings);
    regions = resolveLayers(paintLayers(parsed.shapes), parsed.clipBox).regions;
  } catch {
    // Unreadable markup folds like an empty one: a plain square.
  }
  if (!regions.length) {
    warnings.push("SVG has no filled or stroked area; using a square sheet");
    regions = [{ outer: [[0, 0], [EM, 0], [EM, EM], [0, EM]], holes: [] }];
  }
  const [x0, y0, x1, y1] = boxOf(regions.flatMap((r) => r.outer));
  // Very wide drawings stop at four squares across.
  const k = Math.min(EM / Math.max(y1 - y0, 1e-6), (EM * 4) / Math.max(x1 - x0, 1e-6));
  const put = ([x, y]: Point): Point => [(x - x0) * k, (y - y1) * k + EM];
  return {
    regions: regions.map((r) => ({ ...r, outer: r.outer.map(put), holes: r.holes.map((h) => h.map(put)) })),
    width: (x1 - x0) * k,
    warnings,
  };
}

/**
 * Paper strips for a drawing: along its lines when it is made of lines, woven
 * in rows when it is a filled shape, and hinged panels when neither fits.
 */
export function drawingStrips(spec: DrawingSpec): StripGlyph {
  const { regions, width } = drawingRegions(spec);
  const glyph = (strips: Strip[]): StripGlyph => ({
    strips,
    width,
    height: EM,
    ...(spec.preserveColors ? { preserveColors: true } : {}),
  });
  const traced = tracedStrips(regions);
  if (traced)
    return glyph(
      traced.map((s) => ({
        ...s,
        colors: s.panels.map((p) => colourAt(boxCentre(p), regions)),
      })),
    );
  const rows = rowStrips(regions);
  if (rows) return glyph(rows.strips);
  const mesh = buildMesh(
    regions.map((r) => ({ rings: [r.outer, ...r.holes], evenodd: true, color: r.color })),
    { maxPanels: DEFAULT_FIDELITY.maxPanels },
  );
  const [x0, y0, x1, y1] = boxOf(mesh.strips.flatMap((s) => s.panels.flat()));
  const k = Math.min(EM / Math.max(y1 - y0, 1e-6), (EM * 4) / Math.max(x1 - x0, 1e-6));
  const put = ([x, y]: Point): Point => [(x - x0) * k, (y - y1) * k + EM];
  return glyph(
    mesh.strips.map((s) => ({
      ...s,
      panels: s.panels.map((p) => p.map(put)),
      creases: s.creases.map(([a, b]): [Point, Point] => [put(a), put(b)]),
    })),
  );
}

function boxCentre(poly: Point[]): Point {
  const [x0, y0, x1, y1] = boxOf(poly);
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}
