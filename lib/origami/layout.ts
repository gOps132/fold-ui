import type { Scene } from "./engine";
import {
  arrange,
  cellWidth,
  envelopeOf,
  frame,
  type Arrangement,
  type Box,
  type Seed,
} from "./arrange.ts";
import { flat, hinge, map, type Point, type Pose } from "./geometry.ts";
import { analyze } from "./skeleton.ts";
import { CAP, UNIT, stripFromRoute, type Strip, type StripGlyph } from "./strip.ts";

/** Cap height in layout units; one strip is a fifth of it, as in the designed font. */
export const EM = 100;
export const STRIP = (EM / CAP) * UNIT;
/** Space between strips at progress 0, and between glyphs. */
export const GAP = 12;
/** How glyphs without a designed route are rasterized before skeletonizing. */
export const RASTER = {
  size: 160,
  width: 480,
  height: 272,
  baseline: 200,
  font: '700 160px system-ui, -apple-system, "Hiragino Sans", "Noto Sans CJK JP", "Apple Color Emoji", "Segoe UI Emoji", sans-serif',
};

/**
 * Fold strips along the skeleton of a rasterized glyph (`alpha` is RASTER
 * sized, drawn at x = 10 on RASTER.baseline). The strip keeps the designed
 * width, so the glyph is scaled until its strokes match it, within limits.
 */
export function traceMask(alpha: Uint8Array, advance: number): StripGlyph {
  const { size, width: w, height: h, baseline } = RASTER;
  const fit = EM / (0.72 * size);
  const analysis = analyze(alpha, w, h);
  const k = Math.min(
    fit * 2,
    Math.max(fit * 0.85, analysis.stroke ? STRIP / analysis.stroke : fit),
  );
  const strips = analysis
    .route(STRIP / k)
    .map((route) =>
      stripFromRoute(
        route.map(([x, y]): Point => [x * k, (y - baseline) * k + EM]),
        STRIP,
      ),
    )
    .filter((s) => s.panels.length);
  const xs = strips.flatMap((s) => s.panels.flat().map((p) => p[0]));
  if (!xs.length) return { strips: [], width: advance * fit, height: EM };
  const x0 = Math.min(...xs);
  const shift = ([x, y]: Point): Point => [x - x0, y];
  return {
    strips: strips.map((s) => ({
      panels: s.panels.map((poly) => poly.map(shift)),
      creases: s.creases.map(([a, b]) => [shift(a), shift(b)]),
    })),
    width: Math.max(...xs) - x0,
    height: EM,
  };
}

export const area = (poly: Point[]) =>
  Math.abs(
    poly.reduce((sum, [x, y], i) => {
      const [u, v] = poly[(i + 1) % poly.length];
      return sum + x * v - u * y;
    }, 0),
  ) / 2;
const center = (poly: Point[]): Point => [
  poly.reduce((s, p) => s + p[0], 0) / poly.length,
  poly.reduce((s, p) => s + p[1], 0) / poly.length,
];
// Along the strip: from the previous crease (edge 0-1) to the next (2-3).
const heading = (poly: Point[]): Point => [
  poly[2][0] + poly[3][0] - poly[0][0] - poly[1][0],
  poly[2][1] + poly[3][1] - poly[0][1] - poly[1][1],
];

/** Where a pose draws a point, with the renderer's oblique depth. */
export function project(pose: Pose, point: Point): Point {
  const [x, y, z] = map(pose, point);
  return [x + 0.19 * z, y - 0.25 * z];
}

// Unfold from a horizontal panel near the middle, so the chain is short and
// the strip turns as little as possible on its way to the baseline.
function rootOf({ panels }: Strip) {
  const mid = (panels.length - 1) / 2;
  let best = Math.floor(mid),
    score = Infinity;
  panels.forEach((poly, i) => {
    const [dx, dy] = heading(poly);
    const tilted = Math.abs(dx) > Math.abs(dy) * 2 ? 0 : 1;
    const cost = tilted * panels.length + Math.abs(i - mid);
    if (area(poly) > 1e-3 && cost < score) {
      score = cost;
      best = i;
    }
  });
  return best;
}

export type Piece = { poly: Point[]; pose: Pose; odd: boolean };
/** Panel poses of one strip hinged open from `root`, in draw order. */
export function chain(
  { panels, creases }: Strip,
  root: number,
  t: number,
  scene: Scene,
): Piece[] {
  const n = panels.length,
    steps = Math.max(1, root, n - 1 - root);
  const pieces: Piece[] = [{ poly: panels[root], pose: flat, odd: false }];
  for (const dir of [-1, 1]) {
    let pose = flat;
    for (let i = root + dir; i >= 0 && i < n; i += dir) {
      const depth = Math.abs(i - root) - 1;
      pose = hinge(
        pose,
        creases[dir === 1 ? i - 1 : i],
        t * steps - depth,
        depth,
        scene,
      );
      pieces.push({ poly: panels[i], pose, odd: depth % 2 === 0 });
    }
  }
  return pieces;
}

/** A 2D affine transform in canvas `transform(a, b, c, d, e, f)` order. */
export type Matrix = [number, number, number, number, number, number];
type Placement = { root: number; pivot: Point; turn: number; shift: Point };
export type Layout = {
  glyph: StripGlyph;
  placements: Placement[];
  /** Width of the glyph's strips laid end to end at progress 0. */
  open: number;
};

const OPEN = { angle: 180 } as Scene;
const turned = ([x, y]: Point, [px, py]: Point, a: number): Point => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [px + c * (x - px) - s * (y - py), py + s * (x - px) + c * (y - py)];
};

/**
 * Plan progress 0 for a glyph: each strip, fully unfolded, is turned flat and
 * set on the baseline, left to right with GAP between strips.
 */
export function plan(glyph: StripGlyph): Layout {
  const order = glyph.strips
    .map((strip, i) => ({ i, x: center(strip.panels.flat())[0] }))
    .sort((a, b) => a.x - b.x);
  const placements: Placement[] = [];
  let cursor = 0;
  for (const { i } of order) {
    const strip = glyph.strips[i],
      root = rootOf(strip);
    const pivot = center(strip.panels[root]);
    const [dx, dy] = heading(strip.panels[root]);
    let turn = -Math.atan2(dy, dx);
    if (turn > Math.PI / 2) turn -= Math.PI;
    if (turn <= -Math.PI / 2) turn += Math.PI;
    const points = chain(strip, root, 0, OPEN).flatMap(({ poly, pose }) =>
      area(poly) > 1e-3
        ? poly.map((p) => turned(project(pose, p), pivot, turn))
        : [],
    );
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const x0 = Math.min(...xs);
    placements[i] = {
      root,
      pivot,
      turn,
      shift: [cursor - x0, EM - Math.max(...ys)],
    };
    cursor += Math.max(...xs) - x0 + GAP;
  }
  return {
    glyph,
    placements,
    open: placements.length ? cursor - GAP : glyph.width,
  };
}

// Panels of a glyph with the start the flat strips give them, in draw order.
function seeds(l: Layout): Seed[] {
  const order = l.glyph.strips
    .map((strip, i) => ({ i, x: l.placements[i].shift[0] }))
    .sort((a, b) => a.x - b.x);
  const along = new Map<number, number>();
  let count = 0;
  for (const { i } of order) {
    const n = l.glyph.strips[i].panels.length,
      root = l.placements[i].root;
    // The chain lists the root, then the panels before it, then those after.
    const ids = [root, ...Array.from({ length: root }, (_, k) => root - 1 - k)];
    for (let k = root + 1; k < n; k++) ids.push(k);
    ids.forEach((panel, k) => along.set(i * 1e4 + k, count + panel));
    count += n;
  }
  return l.glyph.strips.flatMap((strip, i) => {
    const {
      root,
      pivot: [px, py],
      turn,
      shift: [sx, sy],
    } = l.placements[i];
    return chain(strip, root, 0, OPEN).map(({ poly, pose, odd }, k) => {
      const c = center(poly);
      const [x, y] = turned(project(pose, c), [px, py], turn);
      return {
        poly,
        odd,
        along: along.get(i * 1e4 + k)!,
        strip: {
          center: [x + sx, y + sy] as Point,
          turn,
          scale: 1,
          rot: [pose[0], pose[1], pose[2]] as Seed["strip"]["rot"],
        },
      };
    });
  });
}

const arranged = new WeakMap<Layout, Map<string, Arrangement>>();
type Shape = Pick<Scene, "start" | "panelOrder" | "seed">;
const STRIP_SHAPE: Shape = { start: "strip", panelOrder: "along-strip", seed: 0 };
/** How a glyph's panels start, in what order they open and where they may go. */
export function arrangement(l: Layout, shape: Shape = STRIP_SHAPE) {
  let byShape = arranged.get(l);
  if (!byShape) arranged.set(l, (byShape = new Map()));
  const key = `${shape.start}|${shape.panelOrder}|${shape.seed}`;
  let a = byShape.get(key);
  if (!a) byShape.set(key, (a = arrange(seeds(l), l.glyph.width, shape)));
  return a;
}

/** The box panels of this glyph stay inside at every progress. */
export const envelope = (l: Layout, scene: Scene): Box =>
  envelopeOf(arrangement(l, scene), scene);

/** The glyph's advance at progress `t`, between laid out and folded. */
export const advance = (l: Layout, t: number, scene?: Scene) =>
  scene
    ? cellWidth(arrangement(l, scene), l.glyph.width, t, scene)
    : l.glyph.width + (l.open - l.glyph.width) * (1 - Math.min(1, Math.max(0, t)));

/** Every panel at progress `t`, with the placement to draw it under. */
export const pieces = (l: Layout, t: number, scene: Scene) =>
  frame(arrangement(l, scene), t, scene);

/** Apply a placement matrix to a point. */
export const place = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [
  a * x + c * y + e,
  b * x + d * y + f,
];
