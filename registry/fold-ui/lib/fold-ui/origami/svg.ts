/**
 * Origami SVG: fold any SVG into hinged paper panels. Pure and synchronous (no
 * DOM), so it runs in a worker, on the server and in tests.
 *
 * - `parseSvg(markup, options?)`: full SVG geometry ingestion — paths
 *   (M L H V C S Q T A Z, absolute and relative, adaptively flattened to a
 *   chord tolerance), basic shapes (rect incl. rx/ry, circle, ellipse, line,
 *   polyline, polygon), nested transforms, <use>/<symbol>/<defs>, <style>
 *   rules, viewBox/preserveAspectRatio, fill-rule (nonzero/evenodd), strokes
 *   converted to filled outlines (width, caps, joins, miterlimit, dasharray),
 *   clip paths, masks (as a hard edge at half brightness), line markers,
 *   and colours (hex, rgb, hsl, named colours, gradients flattened to their
 *   average colour). Unsupported features are reported in plain text.
 * - `foldSvg(markup, options?)`: resolves fill rules and painter's-order
 *   occlusion via Clipper2, simplifies with Visvalingam-Whyatt if over the
 *   panel budget, triangulates with earcut + Delaunay edge flips, merges into
 *   convex panels, and connects them into hinged spanning trees whose unfolded
 *   state equals the SVG silhouette. Never throws.
 */
import { FillRule, differenceD, intersectD, unionD, type PathsD } from "clipper2-ts";
import type { Point } from "./geometry";
import { EM, STRIP } from "./layout";
import { buildMesh, strokeToRings, type PaintLayer } from "./mesh";
import { stripFromRoute, type StripGlyph } from "./strip";

export type Matrix = [number, number, number, number, number, number];
export type LineCap = "butt" | "round" | "square";
export type LineJoin = "miter" | "round" | "bevel";

export type SvgShape = {
  /** Polylines in transformed root coordinates. */
  rings: Point[][];
  /** Whether each ring was explicitly closed (for stroke end caps). */
  closed?: boolean[];
  fill: boolean;
  fillColor?: string;
  evenodd: boolean;
  /** Effective stroke width in root user units, 0 for none. */
  stroke: number;
  strokeColor?: string;
  /** Pre-computed filled outline rings for the stroke (already transformed). */
  strokeRings?: Point[][];
  linecap?: LineCap;
  linejoin?: LineJoin;
  miterlimit?: number;
};

export type SvgOptions = {
  /** Curve flattening tolerance as a fraction of shape size (default 0.0025 = 0.25%). */
  tolerance?: number;
  /** Maximum panel budget before simplifying contours (default 180). */
  maxPanels?: number;
  /** Keep the SVG's own fill/stroke colours instead of mapping to the active palette. */
  preserveColors?: boolean;
};

export type SvgReport = {
  shapes: number;
  points: number;
  /** Number of holes in resolved compound regions. */
  holes: number;
  /** Number of hinged components (panel trees). */
  strips: number;
  /** Total foldable panels across all components. */
  panels: number;
  /** True when contours were simplified to stay within the fidelity panel budget. */
  simplified?: boolean;
  /** Why the plain square was used instead, if it was. */
  fallback?: string;
  warnings: string[];
};

export const DEFAULT_FIDELITY = {
  /** 0.25% of shape size gives IoU > 0.99 on curves while staying compact. */
  tolerance: 0.0025,
  /** Keeps complex SVGs smooth at 60fps during interactive drag. */
  maxPanels: 180,
} as const;

/** Limits that keep a pasted file from stalling a frame. */
export const LIMITS = {
  markup: 400_000,
  shapes: 2000,
  points: 40_000,
  /** Default raster box size for `rasterize()`. */
  raster: 208,
} as const;

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const multiply = (
  [a, b, c, d, e, f]: Matrix,
  [g, h, i, j, k, l]: Matrix,
): Matrix => [
  a * g + c * h,
  b * g + d * h,
  a * i + c * j,
  b * i + d * j,
  a * k + c * l + e,
  b * k + d * l + f,
];
const apply = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [
  a * x + c * y + e,
  b * x + d * y + f,
];
const invert = ([a, b, c, d, e, f]: Matrix): Matrix => {
  const det = a * d - b * c;
  if (!det) return IDENTITY;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
};
const scaleOf = ([a, b, c, d]: Matrix) => Math.sqrt(Math.abs(a * d - b * c));
const maxScaleOf = ([a, b, c, d]: Matrix) =>
  Math.max(Math.hypot(a, b), Math.hypot(c, d));

const NUMBER = /[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g;
const numbers = (s: string) => (s.match(NUMBER) ?? []).map(Number);

/** Parse a `transform` attribute into one matrix; unknown parts are skipped. */
export function parseTransform(value: string | undefined): Matrix {
  let m = IDENTITY;
  if (!value) return m;
  for (const [, name, args] of value.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const n = numbers(args);
    const rad = ((n[0] ?? 0) * Math.PI) / 180;
    let next: Matrix | undefined;
    switch (name) {
      case "matrix":
        if (n.length === 6) next = n as Matrix;
        break;
      case "translate":
        next = [1, 0, 0, 1, n[0] ?? 0, n[1] ?? 0];
        break;
      case "translateX":
        next = [1, 0, 0, 1, n[0] ?? 0, 0];
        break;
      case "translateY":
        next = [1, 0, 0, 1, 0, n[0] ?? 0];
        break;
      case "scale":
        next = [n[0] ?? 1, 0, 0, n[1] ?? n[0] ?? 1, 0, 0];
        break;
      case "scaleX":
        next = [n[0] ?? 1, 0, 0, 1, 0, 0];
        break;
      case "scaleY":
        next = [1, 0, 0, n[0] ?? 1, 0, 0];
        break;
      case "rotate": {
        const [cx, cy] = [n[1] ?? 0, n[2] ?? 0];
        const c = Math.cos(rad),
          s = Math.sin(rad);
        next = [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
        break;
      }
      case "skewX":
        next = [1, 0, Math.tan(rad), 1, 0, 0];
        break;
      case "skewY":
        next = [1, Math.tan(rad), 0, 1, 0, 0];
        break;
    }
    if (next && next.every(Number.isFinite)) m = multiply(m, next);
  }
  return m;
}

/**
 * Compute the SVG `viewBox` + `preserveAspectRatio` mapping matrix into a
 * target viewport `(x, y, width, height)`. Returns `slice: true` when content
 * should be clipped to the viewport rect.
 */
export function viewBoxMatrix(
  viewBox: [number, number, number, number],
  x: number,
  y: number,
  width: number,
  height: number,
  preserveAspectRatio = "xMidYMid meet",
): { matrix: Matrix; slice: boolean } {
  const [vx, vy, vw, vh] = viewBox;
  if (!(vw > 0) || !(vh > 0) || !(width > 0) || !(height > 0)) {
    return { matrix: [1, 0, 0, 1, x, y], slice: false };
  }
  const tokens = preserveAspectRatio.trim().split(/\s+/);
  // Skip optional legacy `defer` keyword.
  const align = tokens[0] === "defer" ? (tokens[1] ?? "xMidYMid") : (tokens[0] || "xMidYMid");
  const mode = tokens[0] === "defer" ? (tokens[2] ?? "meet") : (tokens[1] ?? "meet");
  if (align === "none") {
    const sx = width / vw,
      sy = height / vh;
    return {
      matrix: [sx, 0, 0, sy, x - vx * sx, y - vy * sy],
      slice: false,
    };
  }
  const slice = mode === "slice";
  const s = slice ? Math.max(width / vw, height / vh) : Math.min(width / vw, height / vh);
  const ax = align.includes("xMin") ? 0 : align.includes("xMax") ? 1 : 0.5;
  const ay = align.includes("YMin") ? 0 : align.includes("YMax") ? 1 : 0.5;
  const tx = x - vx * s + ax * (width - vw * s);
  const ty = y - vy * s + ay * (height - vh * s);
  return { matrix: [s, 0, 0, s, tx, ty], slice };
}

// ---- Adaptive curve flattening ---------------------------------------------

function distToSegmentSq(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-18) {
    const ex = p[0] - a[0],
      ey = p[1] - a[1];
    return ex * ex + ey * ey;
  }
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  const px = a[0] + t * dx - p[0],
    py = a[1] + t * dy - p[1];
  return px * px + py * py;
}

function flattenCubic(
  out: Point[],
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  tolSq: number,
  depth = 0,
) {
  // Exact upper bound on cubic Bezier chord deviation via distance from
  // control points to the chord segment p0..p3 (handles inflections & cusps).
  const d1 = distToSegmentSq(p1, p0, p3);
  const d2 = distToSegmentSq(p2, p0, p3);
  // 9/16 = (3/4)^2 is the tight Bernstein bound for cubic flatness.
  if (depth >= 10 || Math.max(d1, d2) * 0.5625 <= tolSq) {
    out.push(p3);
    return;
  }
  const p01: Point = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
  const p12: Point = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
  const p23: Point = [(p2[0] + p3[0]) / 2, (p2[1] + p3[1]) / 2];
  const p012: Point = [(p01[0] + p12[0]) / 2, (p01[1] + p12[1]) / 2];
  const p123: Point = [(p12[0] + p23[0]) / 2, (p12[1] + p23[1]) / 2];
  const mid: Point = [(p012[0] + p123[0]) / 2, (p012[1] + p123[1]) / 2];
  flattenCubic(out, p0, p01, p012, mid, tolSq, depth + 1);
  flattenCubic(out, mid, p123, p23, p3, tolSq, depth + 1);
}

function flattenQuad(
  out: Point[],
  p0: Point,
  p1: Point,
  p2: Point,
  tolSq: number,
  depth = 0,
) {
  // 1/4 = (1/2)^2 is the exact midpoint bound for quadratic Bezier flatness.
  if (depth >= 10 || distToSegmentSq(p1, p0, p2) * 0.25 <= tolSq) {
    out.push(p2);
    return;
  }
  const p01: Point = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
  const p12: Point = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
  const mid: Point = [(p01[0] + p12[0]) / 2, (p01[1] + p12[1]) / 2];
  flattenQuad(out, p0, p01, mid, tolSq, depth + 1);
  flattenQuad(out, mid, p12, p2, tolSq, depth + 1);
}

function arcStepCount(radius: number, delta: number, tol: number): number {
  const absDelta = Math.abs(delta);
  if (!(radius > 0) || !(absDelta > 1e-9)) return 1;
  const ratio = Math.min(1, Math.max(1e-6, tol / radius));
  const dTheta = 2 * Math.acos(Math.max(-1, 1 - ratio));
  return Math.min(256, Math.max(2, Math.ceil(absDelta / Math.max(dTheta, 0.025))));
}

// SVG arc implementation notes, F.6.5: endpoint to center parameterization.
function flattenArc(
  out: Point[],
  [x1, y1]: Point,
  rx: number,
  ry: number,
  phi: number,
  large: boolean,
  sweep: boolean,
  [x2, y2]: Point,
  tol: number,
) {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (!rx || !ry || (x1 === x2 && y1 === y2)) {
    out.push([x2, y2]);
    return;
  }
  const r = (phi * Math.PI) / 180,
    cos = Math.cos(r),
    sin = Math.sin(r);
  const dx = (x1 - x2) / 2,
    dy = (y1 - y2) / 2;
  const x = cos * dx + sin * dy,
    y = -sin * dx + cos * dy;
  const grow = (x * x) / (rx * rx) + (y * y) / (ry * ry);
  if (grow > 1) {
    rx *= Math.sqrt(grow);
    ry *= Math.sqrt(grow);
  }
  const num = rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x;
  const k =
    (large === sweep ? -1 : 1) *
    Math.sqrt(Math.max(0, num / (rx * rx * y * y + ry * ry * x * x)));
  const cx_ = (k * rx * y) / ry,
    cy_ = (-k * ry * x) / rx;
  const cx = cos * cx_ - sin * cy_ + (x1 + x2) / 2,
    cy = sin * cx_ + cos * cy_ + (y1 + y2) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number) =>
    Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const start = angle(1, 0, (x - cx_) / rx, (y - cy_) / ry);
  let delta = angle((x - cx_) / rx, (y - cy_) / ry, (-x - cx_) / rx, (-y - cy_) / ry);
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  const steps = arcStepCount(Math.max(rx, ry), delta, tol);
  for (let k2 = 1; k2 <= steps; k2++) {
    const a = start + (delta * k2) / steps;
    const ex = rx * Math.cos(a),
      ey = ry * Math.sin(a);
    out.push([cx + cos * ex - sin * ey, cy + sin * ex + cos * ey]);
  }
}

/** Read path data into a cursor that also understands compact arc flags. */
function reader(d: string) {
  let i = 0;
  const skip = () => {
    while (i < d.length && /[\s,]/.test(d[i])) i++;
  };
  return {
    command() {
      skip();
      return i < d.length && /[a-zA-Z]/.test(d[i]) ? d[i++] : undefined;
    },
    more() {
      skip();
      return i < d.length && /[-+.\d]/.test(d[i]);
    },
    number() {
      skip();
      NUMBER.lastIndex = i;
      const m = NUMBER.exec(d);
      if (!m || m.index !== i) throw new SyntaxError(`number at ${i}`);
      i += m[0].length;
      return Number(m[0]);
    },
    flag() {
      skip();
      const c = d[i++];
      if (c !== "0" && c !== "1") throw new SyntaxError(`flag at ${i - 1}`);
      return c === "1";
    },
  };
}

/**
 * Flatten SVG path data into subpaths within `tolerance` user units.
 * A malformed command ends parsing there and keeps everything read so far.
 */
export function parsePath(
  d: string,
  tolerance?: number,
): { rings: Point[][]; closed: boolean[]; error?: string } {
  const rings: Point[][] = [];
  const closed: boolean[] = [];
  const r = reader(d);
  // Estimate sensible tolerance if caller omitted it.
  let tol = tolerance ?? 0;
  if (!(tol > 0)) {
    const nums = numbers(d);
    let maxAbs = 100;
    if (nums.length >= 2) {
      let lo = Infinity,
        hi = -Infinity;
      for (const v of nums) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      maxAbs = Math.max(hi - lo, Math.abs(hi), Math.abs(lo), 1);
    }
    tol = Math.max(maxAbs * DEFAULT_FIDELITY.tolerance, 1e-4);
  }
  const tolSq = tol * tol;

  let ring: Point[] = [];
  let at: Point = [0, 0],
    start: Point = [0, 0];
  let control: Point | undefined,
    last = "";
  let firstMove = true;

  const flush = (isClosed: boolean) => {
    if (ring.length > 1 || (ring.length === 1 && isClosed)) {
      rings.push(ring);
      closed.push(isClosed);
    }
    ring = [];
  };

  try {
    for (let cmd = r.command(); cmd; cmd = r.command()) {
      const rel = cmd === cmd.toLowerCase();
      const C = cmd.toUpperCase();
      const pt = (relative = rel): Point => {
        const x = r.number(),
          y = r.number();
        return relative ? [at[0] + x, at[1] + y] : [x, y];
      };
      if (C === "Z") {
        if (ring.length) ring.push(start);
        flush(true);
        at = start;
        last = C;
        control = undefined;
        continue;
      }
      let first = true;
      do {
        switch (C) {
          case "M":
            if (first) {
              flush(false);
              // Per SVG spec, an initial relative `m` starts from (0,0),
              // while subsequent `m` commands are relative to current point.
              at = start = pt(rel && !firstMove);
              firstMove = false;
              ring = [at];
            } else {
              if (!ring.length) ring = [at];
              ring.push((at = pt()));
            }
            break;
          case "L":
            if (!ring.length) ring = [at];
            ring.push((at = pt()));
            break;
          case "H": {
            if (!ring.length) ring = [at];
            const x = r.number();
            ring.push((at = [rel ? at[0] + x : x, at[1]]));
            break;
          }
          case "V": {
            if (!ring.length) ring = [at];
            const y = r.number();
            ring.push((at = [at[0], rel ? at[1] + y : y]));
            break;
          }
          case "C": {
            if (!ring.length) ring = [at];
            const p1 = pt(),
              p2 = pt(),
              p3 = pt();
            flattenCubic(ring, at, p1, p2, p3, tolSq);
            control = p2;
            at = p3;
            break;
          }
          case "S": {
            if (!ring.length) ring = [at];
            const p1: Point =
              control && (last === "C" || last === "S")
                ? [2 * at[0] - control[0], 2 * at[1] - control[1]]
                : at;
            const p2 = pt(),
              p3 = pt();
            flattenCubic(ring, at, p1, p2, p3, tolSq);
            control = p2;
            at = p3;
            break;
          }
          case "Q": {
            if (!ring.length) ring = [at];
            const p1 = pt(),
              p2 = pt();
            flattenQuad(ring, at, p1, p2, tolSq);
            control = p1;
            at = p2;
            break;
          }
          case "T": {
            if (!ring.length) ring = [at];
            const p1: Point =
              control && (last === "Q" || last === "T")
                ? [2 * at[0] - control[0], 2 * at[1] - control[1]]
                : at;
            const p2 = pt();
            flattenQuad(ring, at, p1, p2, tolSq);
            control = p1;
            at = p2;
            break;
          }
          case "A": {
            if (!ring.length) ring = [at];
            const rx = r.number(),
              ry = r.number(),
              phi = r.number(),
              large = r.flag(),
              sweep = r.flag();
            const end = pt();
            flattenArc(ring, at, rx, ry, phi, large, sweep, end, tol);
            at = end;
            break;
          }
          default:
            throw new SyntaxError(`unknown command ${cmd}`);
        }
        if (C !== "C" && C !== "S" && C !== "Q" && C !== "T") control = undefined;
        last = C;
        first = false;
      } while (r.more());
    }
    flush(false);
    return { rings, closed };
  } catch (error) {
    flush(false);
    return { rings, closed, error: (error as Error).message };
  }
}

// ---- Colours (CSS/SVG named, hex, rgb, hsl, gradients) ---------------------

const NAMED_COLORS: Record<string, string> = {
  aliceblue: "#f0f8ff", antiquewhite: "#faebd7", aqua: "#00ffff", aquamarine: "#7fffd4",
  azure: "#f0ffff", beige: "#f5f5dc", bisque: "#ffe4c4", black: "#000000",
  blanchedalmond: "#ffebcd", blue: "#0000ff", blueviolet: "#8a2be2", brown: "#a52a2a",
  burlywood: "#deb887", cadetblue: "#5f9ea0", chartreuse: "#7fff00", chocolate: "#d2691e",
  coral: "#ff7f50", cornflowerblue: "#6495ed", cornsilk: "#fff8dc", crimson: "#dc143c",
  cyan: "#00ffff", darkblue: "#00008b", darkcyan: "#008b8b", darkgoldenrod: "#b8860b",
  darkgray: "#a9a9a9", darkgreen: "#006400", darkgrey: "#a9a9a9", darkkhaki: "#bdb76b",
  darkmagenta: "#8b008b", darkolivegreen: "#556b2f", darkorange: "#ff8c00", darkorchid: "#9932cc",
  darkred: "#8b0000", darksalmon: "#e9967a", darkseagreen: "#8fbc8f", darkslateblue: "#483d8b",
  darkslategray: "#2f4f4f", darkslategrey: "#2f4f4f", darkturquoise: "#00ced1", darkviolet: "#9400d3",
  deeppink: "#ff1493", deepskyblue: "#00bfff", dimgray: "#696969", dimgrey: "#696969",
  dodgerblue: "#1e90ff", firebrick: "#b22222", floralwhite: "#fffaf0", forestgreen: "#228b22",
  fuchsia: "#ff00ff", gainsboro: "#dcdcdc", ghostwhite: "#f8f8ff", gold: "#ffd700",
  goldenrod: "#daa520", gray: "#808080", green: "#008000", greenyellow: "#adff2f",
  grey: "#808080", honeydew: "#f0fff0", hotpink: "#ff69b4", indianred: "#cd5c5c",
  indigo: "#4b0082", ivory: "#fffff0", khaki: "#f0e68c", lavender: "#e6e6fa",
  lavenderblush: "#fff0f5", lawngreen: "#7cfc00", lemonchiffon: "#fffacd", lightblue: "#add8e6",
  lightcoral: "#f08080", lightcyan: "#e0ffff", lightgoldenrodyellow: "#fafad2", lightgray: "#d3d3d3",
  lightgreen: "#90ee90", lightgrey: "#d3d3d3", lightpink: "#ffb6c1", lightsalmon: "#ffa07a",
  lightseagreen: "#20b2aa", lightskyblue: "#87cefa", lightslategray: "#778899", lightslategrey: "#778899",
  lightsteelblue: "#b0c4de", lightyellow: "#ffffe0", lime: "#00ff00", limegreen: "#32cd32",
  linen: "#faf0e6", magenta: "#ff00ff", maroon: "#800000", mediumaquamarine: "#66cdaa",
  mediumblue: "#0000cd", mediumorchid: "#ba55d3", mediumpurple: "#9370db", mediumseagreen: "#3cb371",
  mediumslateblue: "#7b68ee", mediumspringgreen: "#00fa9a", mediumturquoise: "#48d1cc", mediumvioletred: "#c71585",
  midnightblue: "#191970", mintcream: "#f5fffa", mistyrose: "#ffe4e1", moccasin: "#ffe4b5",
  navajowhite: "#ffdead", navy: "#000080", oldlace: "#fdf5e6", olive: "#808000",
  olivedrab: "#6b8e23", orange: "#ffa500", orangered: "#ff4500", orchid: "#da70d6",
  palegoldenrod: "#eee8aa", palegreen: "#98fb98", paleturquoise: "#afeeee", palevioletred: "#db7093",
  papayawhip: "#ffefd5", peachpuff: "#ffdab9", peru: "#cd853f", pink: "#ffc0cb",
  plum: "#dda0dd", powderblue: "#b0e0e6", purple: "#800080", rebeccapurple: "#663399",
  red: "#ff0000", rosybrown: "#bc8f8f", royalblue: "#4169e1", saddlebrown: "#8b4513",
  salmon: "#fa8072", sandybrown: "#f4a460", seagreen: "#2e8b57", seashell: "#fff5ee",
  sienna: "#a0522d", silver: "#c0c0c0", skyblue: "#87ceeb", slateblue: "#6a5acd",
  slategray: "#708090", slategrey: "#708090", snow: "#fffafa", springgreen: "#00ff7f",
  steelblue: "#4682b4", tan: "#d2b48c", teal: "#008080", thistle: "#d8bfd8",
  tomato: "#ff6347", turquoise: "#40e0d0", violet: "#ee82ee", wheat: "#f5deb3",
  white: "#ffffff", whitesmoke: "#f5f5f5", yellow: "#ffff00", yellowgreen: "#9acd32",
};

const toHex2 = (n: number) =>
  Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, "0");
const rgbToHex = (r: number, g: number, b: number) =>
  `#${toHex2(r)}${toHex2(g)}${toHex2(b)}`;
const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/**
 * Parse a CSS/SVG color string into `{ hex, alpha }` or `null` for `none` /
 * transparent. Returns `undefined` when unparseable.
 */
export function parseColor(
  raw: string | undefined,
  currentColor = "#000000",
): { hex: string; alpha: number } | null | undefined {
  if (!raw) return undefined;
  const s = raw.trim().toLowerCase();
  if (!s || s === "none" || s === "transparent") return null;
  if (s === "currentcolor") return parseColor(currentColor, "#000000");
  if (NAMED_COLORS[s]) return { hex: NAMED_COLORS[s], alpha: 1 };

  if (s.startsWith("#")) {
    const h = s.slice(1);
    if (/^[0-9a-f]{3}$/.test(h)) {
      return { hex: `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`, alpha: 1 };
    }
    if (/^[0-9a-f]{4}$/.test(h)) {
      const a = parseInt(h[3] + h[3], 16) / 255;
      return a <= 0 ? null : { hex: `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`, alpha: a };
    }
    if (/^[0-9a-f]{6}$/.test(h)) {
      return { hex: `#${h}`, alpha: 1 };
    }
    if (/^[0-9a-f]{8}$/.test(h)) {
      const a = parseInt(h.slice(6), 16) / 255;
      return a <= 0 ? null : { hex: `#${h.slice(0, 6)}`, alpha: a };
    }
    return undefined;
  }

  const rgbMatch = /^rgba?\(([^)]+)\)$/.exec(s);
  if (rgbMatch) {
    const parts = rgbMatch[1].replace(/\//g, " ").trim().split(/[\s,]+/);
    if (parts.length >= 3) {
      const ch = (p: string) =>
        p.endsWith("%") ? (parseFloat(p) / 100) * 255 : parseFloat(p);
      const r = ch(parts[0]),
        g = ch(parts[1]),
        b = ch(parts[2]);
      const a = parts[3] !== undefined
        ? parts[3].endsWith("%")
          ? parseFloat(parts[3]) / 100
          : parseFloat(parts[3])
        : 1;
      if ([r, g, b, a].every(Number.isFinite)) {
        return a <= 0 ? null : { hex: rgbToHex(r, g, b), alpha: a };
      }
    }
  }

  const hslMatch = /^hsla?\(([^)]+)\)$/.exec(s);
  if (hslMatch) {
    const parts = hslMatch[1].replace(/\//g, " ").trim().split(/[\s,]+/);
    if (parts.length >= 3) {
      const h = ((parseFloat(parts[0]) % 360) + 360) % 360;
      const sat = Math.max(0, Math.min(1, parseFloat(parts[1]) / 100));
      const lit = Math.max(0, Math.min(1, parseFloat(parts[2]) / 100));
      const a = parts[3] !== undefined
        ? parts[3].endsWith("%")
          ? parseFloat(parts[3]) / 100
          : parseFloat(parts[3])
        : 1;
      if ([h, sat, lit, a].every(Number.isFinite)) {
        if (a <= 0) return null;
        const c = (1 - Math.abs(2 * lit - 1)) * sat;
        const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
        const m = lit - c / 2;
        const [r1, g1, b1] =
          h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
        return { hex: rgbToHex((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255), alpha: a };
      }
    }
  }

  return undefined;
}

// ---- Lightweight synchronous XML / SVG tree parser -------------------------

type SvgNode = {
  tag: string;
  attrs: Record<string, string>;
  children: SvgNode[];
  text: string;
};

const ATTR = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
function parseAttributes(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, key, a, b] of source.matchAll(ATTR)) {
    out[key] = a ?? b ?? "";
  }
  return out;
}

function parseStyleDecl(decl: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rule of decl.split(";")) {
    const idx = rule.indexOf(":");
    if (idx < 0) continue;
    const key = rule.slice(0, idx).trim().toLowerCase();
    const value = rule.slice(idx + 1).replace(/!important\s*$/i, "").trim();
    if (key && value) out[key] = value;
  }
  return out;
}

function parseXml(markup: string): SvgNode {
  const cleaned = markup
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!DOCTYPE[^>]*>/gi, "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");

  const root: SvgNode = { tag: "#root", attrs: {}, children: [], text: "" };
  const stack: SvgNode[] = [root];

  let i = 0;
  const len = cleaned.length;
  while (i < len) {
    const lt = cleaned.indexOf("<", i);
    if (lt < 0) {
      stack.at(-1)!.text += cleaned.slice(i);
      break;
    }
    if (lt > i) {
      stack.at(-1)!.text += cleaned.slice(i, lt);
    }
    // Scan to closing `>`, respecting quoted attribute values.
    let gt = lt + 1;
    let quote = "";
    while (gt < len) {
      const ch = cleaned[gt];
      if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        break;
      }
      gt++;
    }
    if (gt >= len) break;

    const raw = cleaned.slice(lt + 1, gt).trim();
    i = gt + 1;
    if (!raw || raw.startsWith("!")) continue;

    if (raw.startsWith("/")) {
      const closeName = raw.slice(1).trim().replace(/^svg:/, "").toLowerCase();
      for (let s = stack.length - 1; s >= 1; s--) {
        if (stack[s].tag === closeName) {
          stack.length = s;
          break;
        }
      }
      continue;
    }

    const selfClosing = raw.endsWith("/");
    const body = selfClosing ? raw.slice(0, -1).trim() : raw;
    const match = /^([a-zA-Z][\w:-]*)([\s\S]*)$/.exec(body);
    if (!match) continue;
    const tag = match[1].replace(/^svg:/, "").toLowerCase();
    const attrs = parseAttributes(match[2]);
    const node: SvgNode = { tag, attrs, children: [], text: "" };
    stack.at(-1)!.children.push(node);
    if (!selfClosing) stack.push(node);
  }

  return root;
}

type CssRule = { selector: string; props: Record<string, string> };
function parseCssRules(css: string): CssRule[] {
  const rules: CssRule[] = [];
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [, selGroup, decl] of stripped.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props = parseStyleDecl(decl);
    if (!Object.keys(props).length) continue;
    for (const sel of selGroup.split(",")) {
      const s = sel.trim();
      if (s) rules.push({ selector: s, props });
    }
  }
  return rules;
}

function matchesSimpleSelector(node: SvgNode, selector: string): boolean {
  // Handle single simple selector: `tag`, `.cls`, `#id`, `tag.cls`, `tag#id`.
  if (/\s|>|\+|~|\[|:/.test(selector)) return false;
  const classes = (node.attrs.class ?? "").split(/\s+/).filter(Boolean);
  const id = node.attrs.id ?? "";
  let rest = selector;
  const tagMatch = /^[a-zA-Z][\w-]*/.exec(rest);
  if (tagMatch) {
    if (tagMatch[0].toLowerCase() !== node.tag) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  while (rest.length) {
    const m = /^([.#])([\w-]+)/.exec(rest);
    if (!m) return false;
    if (m[1] === "." && !classes.includes(m[2])) return false;
    if (m[1] === "#" && id !== m[2]) return false;
    rest = rest.slice(m[0].length);
  }
  return true;
}

function resolveNodeAttrs(node: SvgNode, cssRules: CssRule[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rule of cssRules) {
    if (matchesSimpleSelector(node, rule.selector)) {
      Object.assign(out, rule.props);
    }
  }
  Object.assign(out, node.attrs);
  if (node.attrs.style) {
    Object.assign(out, parseStyleDecl(node.attrs.style));
  }
  return out;
}

function averageGradientColor(
  node: SvgNode,
  byId: Map<string, SvgNode>,
  cssRules: CssRule[],
  seen = new Set<string>(),
): string {
  const id = node.attrs.id;
  if (id) {
    if (seen.has(id)) return "#808080";
    seen.add(id);
  }
  const stops: [number, number, number][] = [];
  for (const child of node.children) {
    if (child.tag !== "stop") continue;
    const a = resolveNodeAttrs(child, cssRules);
    const col = parseColor(a["stop-color"] ?? "#000000");
    if (col) stops.push(hexToRgb(col.hex));
  }
  if (!stops.length) {
    const href = node.attrs.href ?? node.attrs["xlink:href"];
    if (href?.startsWith("#")) {
      const target = byId.get(href.slice(1));
      if (target) return averageGradientColor(target, byId, cssRules, seen);
    }
    return "#808080";
  }
  const r = stops.reduce((s, c) => s + c[0], 0) / stops.length;
  const g = stops.reduce((s, c) => s + c[1], 0) / stops.length;
  const b = stops.reduce((s, c) => s + c[2], 0) / stops.length;
  return rgbToHex(r, g, b);
}

// ---- Shape geometry builders -----------------------------------------------

const length = (v: string | undefined, ref = 100, fallback = 0) => {
  if (v === undefined) return fallback;
  const trimmed = v.trim();
  const n = parseFloat(trimmed);
  if (!Number.isFinite(n)) return fallback;
  if (trimmed.endsWith("%")) return (n / 100) * ref;
  return n;
};

function flattenEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tol: number,
): Point[] {
  const steps = Math.max(8, arcStepCount(Math.max(rx, ry), 2 * Math.PI, tol));
  const ring: Point[] = [];
  for (let k = 0; k <= steps; k++) {
    const a = (k / steps) * 2 * Math.PI;
    ring.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return ring;
}

function flattenRoundedRect(
  x: number,
  y: number,
  w: number,
  h: number,
  rxRaw: number,
  ryRaw: number,
  tol: number,
): Point[] {
  const rx = Math.min(Math.max(0, rxRaw), w / 2);
  const ry = Math.min(Math.max(0, ryRaw), h / 2);
  if (!(rx > 1e-6) || !(ry > 1e-6)) {
    return [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
      [x, y],
    ];
  }
  const steps = Math.max(2, arcStepCount(Math.max(rx, ry), Math.PI / 2, tol));
  const ring: Point[] = [];
  const corner = (cx: number, cy: number, a0: number, a1: number) => {
    for (let k = 0; k <= steps; k++) {
      const a = a0 + ((a1 - a0) * k) / steps;
      ring.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
    }
  };
  // Clockwise in y-down coordinates.
  corner(x + w - rx, y + ry, -Math.PI / 2, 0);
  corner(x + w - rx, y + h - ry, 0, Math.PI / 2);
  corner(x + rx, y + h - ry, Math.PI / 2, Math.PI);
  corner(x + rx, y + ry, Math.PI, (3 * Math.PI) / 2);
  ring.push(ring[0]);
  return ring;
}

function dashPolyline(
  pts: Point[],
  closed: boolean,
  pattern: number[],
): { points: Point[]; closed: boolean }[] {
  const dashes = pattern.filter((n) => Number.isFinite(n) && n >= 0);
  if (!dashes.length || dashes.every((d) => d === 0)) {
    return [{ points: pts, closed }];
  }
  const seq = dashes.length % 2 === 1 ? [...dashes, ...dashes] : dashes;
  const src = closed && pts.length > 1 ? [...pts, pts[0]] : pts;
  const out: { points: Point[]; closed: boolean }[] = [];
  let dashIdx = 0;
  let dashRem = seq[0];
  let drawing = true;
  let cur: Point[] = drawing ? [src[0]] : [];

  for (let i = 0; i + 1 < src.length; i++) {
    let [x0, y0] = src[i];
    const [x1, y1] = src[i + 1];
    let segLen = Math.hypot(x1 - x0, y1 - y0);
    if (segLen < 1e-9) continue;
    while (segLen > 1e-9) {
      if (dashRem <= segLen) {
        const t = dashRem / segLen;
        const nx = x0 + (x1 - x0) * t;
        const ny = y0 + (y1 - y0) * t;
        if (drawing) {
          cur.push([nx, ny]);
          if (cur.length >= 2) out.push({ points: cur, closed: false });
          cur = [];
        }
        x0 = nx;
        y0 = ny;
        segLen -= dashRem;
        dashIdx = (dashIdx + 1) % seq.length;
        dashRem = seq[dashIdx];
        drawing = dashIdx % 2 === 0;
        if (drawing) cur = [[x0, y0]];
      } else {
        if (drawing) cur.push([x1, y1]);
        dashRem -= segLen;
        segLen = 0;
      }
    }
  }
  if (drawing && cur.length >= 2) out.push({ points: cur, closed: false });
  return out;
}

// ---- Paint inheritance & SVG tree traversal --------------------------------

type Paint = {
  fill: string;
  stroke: string;
  width: string;
  rule: string;
  color: string;
  opacity: number;
  fillOpacity: number;
  strokeOpacity: number;
  linecap: LineCap;
  linejoin: LineJoin;
  miterlimit: number;
  dasharray: string;
  clipRule: string;
  markers: Record<MarkerSpot, string>;
};

type MarkerSpot = "marker-start" | "marker-mid" | "marker-end";

/** Decimals Clipper keeps for clip paths and masks; its default of 2 is too coarse for icons. */
const CLIP_DECIMALS = 5;
/** Paper is there or it is not: a mask shows what is at least this bright, times its opacity. */
const MASK_CUTOFF = 0.5;

const toPaths = (rings: Point[][]): PathsD => rings.map((r) => r.map(([x, y]) => ({ x, y })));
const fromPaths = (paths: PathsD): Point[][] => paths.map((r) => r.map(({ x, y }): Point => [x, y]));
const ruleOf = (evenodd: boolean) => (evenodd ? FillRule.EvenOdd : FillRule.NonZero);

/** The paint of a shape as non-overlapping rings, which any later nonzero clip can read. */
const paintedPaths = (s: SvgShape): { paths: PathsD; color?: string }[] => {
  const out: { paths: PathsD; color?: string }[] = [];
  if (s.fill)
    out.push({
      paths: unionD(toPaths(s.rings), [], ruleOf(s.evenodd), CLIP_DECIMALS),
      color: s.fillColor,
    });
  if (s.strokeRings?.length)
    out.push({
      paths: unionD(toPaths(s.strokeRings), [], FillRule.NonZero, CLIP_DECIMALS),
      color: s.strokeColor,
    });
  return out;
};

const luminance = (hex = "#000000") => {
  const [r, g, b] = hexToRgb(hex);
  return (0.2125 * r + 0.7154 * g + 0.0721 * b) / 255;
};

/** Keep only the part of a shape inside `region`; undefined when nothing is left. */
function clipShape(s: SvgShape, region: PathsD): SvgShape | undefined {
  const cut = (rings: Point[][], evenodd: boolean) => {
    const plain = unionD(toPaths(rings), [], ruleOf(evenodd), CLIP_DECIMALS);
    return fromPaths(intersectD(plain, region, FillRule.NonZero, CLIP_DECIMALS));
  };
  const rings = s.fill ? cut(s.rings, s.evenodd) : [];
  const strokeRings = s.strokeRings && cut(s.strokeRings, false);
  if (!rings.length && !strokeRings?.length) return undefined;
  return {
    ...s,
    rings,
    closed: rings.map(() => true),
    fill: rings.length > 0,
    evenodd: false,
    strokeRings,
  };
}

const DEFAULT_PAINT: Paint = {
  fill: "#000000",
  stroke: "none",
  width: "1",
  rule: "nonzero",
  color: "#000000",
  opacity: 1,
  fillOpacity: 1,
  strokeOpacity: 1,
  linecap: "butt",
  linejoin: "miter",
  miterlimit: 4,
  dasharray: "none",
  clipRule: "nonzero",
  markers: { "marker-start": "none", "marker-mid": "none", "marker-end": "none" },
};

const NON_DRAWABLE_CONTAINERS = new Set([
  "defs",
  "symbol",
  "clippath",
  "mask",
  "marker",
  "pattern",
  "lineargradient",
  "radialgradient",
  "filter",
  "style",
  "title",
  "desc",
  "metadata",
  "script",
]);

function estimateReferenceSize(root: SvgNode): number {
  // Check root <svg viewBox> or width/height first.
  const svg = root.children.find((c) => c.tag === "svg");
  if (svg) {
    const vb = numbers(svg.attrs.viewBox ?? "");
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
      return Math.max(vb[2], vb[3]);
    }
    const w = parseFloat(svg.attrs.width ?? "");
    const h = parseFloat(svg.attrs.height ?? "");
    if (Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) {
      return Math.max(w, h);
    }
  }
  // Fallback: inspect geometry coordinates across the tree.
  let minV = Infinity,
    maxV = -Infinity;
  const scan = (node: SvgNode) => {
    for (const key of ["d", "points", "width", "height", "r", "rx", "ry", "x2", "y2"]) {
      const val = node.attrs[key];
      if (!val) continue;
      for (const n of numbers(val)) {
        if (n < minV) minV = n;
        if (n > maxV) maxV = n;
      }
    }
    for (const c of node.children) scan(c);
  };
  scan(root);
  if (Number.isFinite(minV) && maxV > minV) return Math.max(maxV - minV, 1);
  return 100;
}

/**
 * Read every drawable element from SVG markup, resolving transforms, <use>,
 * <style>, viewBox/preserveAspectRatio, adaptive curves, strokes, colours, and
 * reporting unsupported features honestly in `warnings`.
 */
export function parseSvg(
  markup: string,
  options: SvgOptions = {},
): {
  shapes: SvgShape[];
  warnings: string[];
  viewBox?: [number, number, number, number];
  clipBox?: [number, number, number, number];
} {
  const warnSet = new Set<string>();
  const warn = (msg: string) => warnSet.add(msg);
  /** Where drawn shapes go; clip paths and masks draw into a list of their own. */
  let shapes: SvgShape[] = [];
  let drawing: "art" | "clip" | "mask" = "art";

  const raw = String(markup ?? "");
  const source = raw.slice(0, LIMITS.markup);
  if (raw.length > LIMITS.markup) {
    warn(`Markup cut at ${LIMITS.markup} characters`);
  }
  if (!source.trim()) return { shapes, warnings: [...warnSet] };

  const tree = parseXml(source);

  // First pass: collect IDs, CSS rules, gradients, and detect unsupported tags.
  const byId = new Map<string, SvgNode>();
  const cssRules: CssRule[] = [];
  const collect = (node: SvgNode) => {
    if (node.attrs.id) byId.set(node.attrs.id, node);
    if (node.tag === "style" && node.text.trim()) {
      cssRules.push(...parseCssRules(node.text));
    }
    for (const child of node.children) collect(child);
  };
  collect(tree);

  const gradients = new Map<string, string>();
  const patterns = new Set<string>();
  for (const [id, node] of byId) {
    if (node.tag === "lineargradient" || node.tag === "radialgradient") {
      gradients.set(id, averageGradientColor(node, byId, cssRules));
    } else if (node.tag === "pattern") {
      patterns.add(id);
    }
  }

  const refSize = estimateReferenceSize(tree);
  const relTol = Math.max(
    1e-4,
    Math.min(0.05, options.tolerance ?? DEFAULT_FIDELITY.tolerance),
  );
  const worldTol = Math.max(refSize * relTol, 1e-4);

  let rootViewBox: [number, number, number, number] | undefined;
  let rootClipBox: [number, number, number, number] | undefined;

  const resolvePaintValue = (
    val: string,
    currentColor: string,
  ): { hex: string; alpha: number } | null => {
    const trimmed = val.trim();
    const urlMatch = /^url\(\s*#([^)\s]+)\s*\)/i.exec(trimmed);
    if (urlMatch) {
      const id = urlMatch[1];
      if (gradients.has(id)) {
        warn("Gradients were flattened to their average colour");
        return { hex: gradients.get(id)!, alpha: 1 };
      }
      if (patterns.has(id)) {
        warn("Patterns were flattened to a solid colour");
        return { hex: "#808080", alpha: 1 };
      }
      warn(`Paint reference url(#${id}) was not found and was skipped`);
      return null;
    }
    const parsed = parseColor(trimmed, currentColor);
    if (parsed === undefined) return { hex: "#000000", alpha: 1 };
    return parsed;
  };

  /** Draw the children of a clip path or mask on their own and return what they painted. */
  const drawApart = (
    target: SvgNode,
    as: "clip" | "mask",
    matrix: Matrix,
    size: [number, number],
    ancestors: Set<string>,
  ): SvgShape[] => {
    const saved = { shapes, drawing };
    shapes = [];
    drawing = as;
    walk({ ...target, tag: "g" }, matrix, DEFAULT_PAINT, ...size, ancestors, false);
    const drawn = shapes;
    ({ shapes, drawing } = saved);
    return drawn;
  };

  /** Clip everything `node` drew since `from` to its clip path and mask. */
  const confine = (
    from: number,
    a: Record<string, string>,
    matrix: Matrix,
    size: [number, number],
    ancestors: Set<string>,
  ) => {
    const whole = shapes.slice(from);
    for (const as of ["clip", "mask"] as const) {
      const value = a[as === "clip" ? "clip-path" : "mask"]?.trim();
      if (!value || value === "none" || shapes.length === from) continue;
      const name = as === "clip" ? "Clip path" : "Mask";
      const id = /^url\(\s*["']?#([^)"'\s]+)["']?\s*\)/i.exec(value)?.[1];
      const target = id ? byId.get(id) : undefined;
      if (!id || target?.tag !== (as === "clip" ? "clippath" : "mask")) {
        warn(`${name} ${value} is not supported and was ignored`);
        continue;
      }
      if (ancestors.has(id) || ancestors.size >= 16) {
        warn(`Recursive ${name.toLowerCase()} #${id} was skipped`);
        continue;
      }
      const ta = resolveNodeAttrs(target, cssRules);
      let space = matrix;
      if (ta[as === "clip" ? "clipPathUnits" : "maskContentUnits"] === "objectBoundingBox") {
        const back = invert(matrix);
        const pts = whole.flatMap((s) => s.rings.flat().map((p) => apply(back, p)));
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        const x0 = xs.reduce((m, x) => Math.min(m, x), Infinity);
        const y0 = ys.reduce((m, y) => Math.min(m, y), Infinity);
        const w = xs.reduce((m, x) => Math.max(m, x), -Infinity) - x0;
        const h = ys.reduce((m, y) => Math.max(m, y), -Infinity) - y0;
        if (!(w > 0 && h > 0)) continue;
        space = multiply(matrix, [w, 0, 0, h, x0, y0]);
      }
      const drawn = drawApart(target, as, space, size, new Set([...ancestors, id]));
      const alphaOnly = /alpha/i.test(ta["mask-type"] ?? "");
      let region: PathsD = [];
      let soft = false;
      for (const { paths, color } of drawn.flatMap(paintedPaths)) {
        const light = as === "clip" || alphaOnly ? 1 : luminance(color);
        soft ||= light > 0.1 && light < 0.9;
        region =
          light >= MASK_CUTOFF
            ? unionD(region, paths, FillRule.NonZero, CLIP_DECIMALS)
            : differenceD(region, paths, FillRule.NonZero, CLIP_DECIMALS);
      }
      if (soft) warn("A soft mask was folded with a hard edge");
      const kept = shapes.slice(from).flatMap((s) => clipShape(s, region) ?? []);
      shapes.splice(from, Infinity, ...kept);
    }
  };

  const walk = (
    node: SvgNode,
    parentMatrix: Matrix,
    parentPaint: Paint,
    vpWidth: number,
    vpHeight: number,
    ancestors: Set<string>,
    isRootSvg: boolean,
  ) => {
    const from = shapes.length;
    draw(node, parentMatrix, parentPaint, vpWidth, vpHeight, ancestors, isRootSvg);
    if (shapes.length === from) return;
    const a = resolveNodeAttrs(node, cssRules);
    if (!a["clip-path"] && !a.mask) return;
    const matrix = multiply(parentMatrix, parseTransform(a.transform));
    confine(from, a, matrix, [vpWidth, vpHeight], ancestors);
  };

  /** Stamp the arrowheads and dots an open or closed line carries at its corners. */
  const stampMarkers = (
    rings: Point[][],
    corners: boolean,
    paint: Paint,
    strokeWidth: number,
    matrix: Matrix,
    size: [number, number],
    ancestors: Set<string>,
  ) => {
    const heading = (p: Point, q: Point) => Math.atan2(q[1] - p[1], q[0] - p[0]);
    const all = rings.map((r) => r.filter((p, i) => !i || p[0] !== r[i - 1][0] || p[1] !== r[i - 1][1]));
    const lines = all.filter((r) => r.length > 1);
    if (!lines.length) return;
    const stamp = (spot: MarkerSpot, at: Point, angle: number) => {
      const id = /^url\(\s*["']?#([^)"'\s]+)["']?\s*\)/i.exec(paint.markers[spot])?.[1];
      const target = id ? byId.get(id) : undefined;
      if (!id || target?.tag !== "marker" || ancestors.has(id)) return;
      const ta = resolveNodeAttrs(target, cssRules);
      const orient = (ta.orient ?? "0").trim();
      const back = orient === "auto-start-reverse" && spot === "marker-start" ? Math.PI : 0;
      const turn = orient.startsWith("auto") ? angle + back : (length(orient, 1, 0) * Math.PI) / 180;
      const unit = ta.markerUnits === "userSpaceOnUse" ? 1 : strokeWidth;
      const w = length(ta.markerWidth, size[0], 3);
      const h = length(ta.markerHeight, size[1], 3);
      const vb = numbers(ta.viewBox ?? "");
      const boxed = vb.length === 4 && vb[2] > 0 && vb[3] > 0;
      const fit = boxed
        ? viewBoxMatrix([vb[0], vb[1], vb[2], vb[3]], 0, 0, w, h, ta.preserveAspectRatio).matrix
        : IDENTITY;
      const ref = apply(fit, [length(ta.refX, w, 0), length(ta.refY, h, 0)]);
      const [c, s] = [Math.cos(turn) * unit, Math.sin(turn) * unit];
      const placed = multiply(
        multiply(matrix, [c, s, -s, c, at[0], at[1]]),
        multiply([1, 0, 0, 1, -ref[0], -ref[1]], fit),
      );
      for (const child of target.children)
        walk(child, placed, DEFAULT_PAINT, w, h, new Set([...ancestors, id]), false);
    };
    const first = lines[0];
    const last = lines[lines.length - 1];
    stamp("marker-start", first[0], heading(first[0], first[1]));
    if (/^url/i.test(paint.markers["marker-mid"])) {
      if (!corners) warn("Markers along the middle of a path are not supported and were skipped");
      else
        for (let i = 1; i < first.length - 1; i++) {
          const [p, q, r] = [first[i - 1], first[i], first[i + 1]];
          const [u, v] = [heading(p, q), heading(q, r)];
          stamp("marker-mid", q, Math.atan2(Math.sin(u) + Math.sin(v), Math.cos(u) + Math.cos(v)));
        }
    }
    stamp("marker-end", last[last.length - 1], heading(last[last.length - 2], last[last.length - 1]));
  };

  const draw = (
    node: SvgNode,
    parentMatrix: Matrix,
    parentPaint: Paint,
    vpWidth: number,
    vpHeight: number,
    ancestors: Set<string>,
    isRootSvg: boolean,
  ) => {
    if (shapes.length >= LIMITS.shapes) {
      warn(`Only the first ${LIMITS.shapes} shapes are folded`);
      return;
    }

    const a = resolveNodeAttrs(node, cssRules);
    if (a.display === "none") return;

    // Report unsupported attributes honestly (never silently ignore).
    if (a.filter && a.filter !== "none") {
      warn("Filters are not supported and were skipped");
    }

    // Report unsupported standalone elements.
    if (node.tag === "filter") {
      warn("Filters are not supported and were skipped");
      return;
    }
    if (node.tag === "image") {
      warn("<image> elements are not supported and were skipped");
      return;
    }
    if (node.tag === "text") {
      warn("<text> elements are not converted to outlines and were skipped");
      return;
    }
    if (node.tag === "foreignobject") {
      warn("<foreignObject> elements are not supported and were skipped");
      return;
    }
    if (NON_DRAWABLE_CONTAINERS.has(node.tag)) return;

    const ownOpacity = a.opacity !== undefined ? length(a.opacity, 1, 1) : 1;
    const opacity = Math.max(0, Math.min(1, parentPaint.opacity * ownOpacity));
    const paint: Paint = {
      fill: a.fill ?? parentPaint.fill,
      stroke: a.stroke ?? parentPaint.stroke,
      width: a["stroke-width"] ?? parentPaint.width,
      rule: a["fill-rule"] ?? parentPaint.rule,
      color: a.color ?? parentPaint.color,
      opacity,
      fillOpacity:
        a["fill-opacity"] !== undefined
          ? Math.max(0, Math.min(1, length(a["fill-opacity"], 1, 1)))
          : parentPaint.fillOpacity,
      strokeOpacity:
        a["stroke-opacity"] !== undefined
          ? Math.max(0, Math.min(1, length(a["stroke-opacity"], 1, 1)))
          : parentPaint.strokeOpacity,
      linecap:
        a["stroke-linecap"] === "round" ||
        a["stroke-linecap"] === "square" ||
        a["stroke-linecap"] === "butt"
          ? a["stroke-linecap"]
          : parentPaint.linecap,
      linejoin:
        a["stroke-linejoin"] === "round" ||
        a["stroke-linejoin"] === "bevel" ||
        a["stroke-linejoin"] === "miter"
          ? a["stroke-linejoin"]
          : parentPaint.linejoin,
      miterlimit:
        a["stroke-miterlimit"] !== undefined
          ? Math.max(1, length(a["stroke-miterlimit"], 1, 4))
          : parentPaint.miterlimit,
      dasharray: a["stroke-dasharray"] ?? parentPaint.dasharray,
      clipRule: a["clip-rule"] ?? parentPaint.clipRule,
      markers: {
        "marker-start": a["marker-start"] ?? a.marker ?? parentPaint.markers["marker-start"],
        "marker-mid": a["marker-mid"] ?? a.marker ?? parentPaint.markers["marker-mid"],
        "marker-end": a["marker-end"] ?? a.marker ?? parentPaint.markers["marker-end"],
      },
    };

    let matrix = multiply(parentMatrix, parseTransform(a.transform));
    let curW = vpWidth,
      curH = vpHeight;

    // Handle <svg> viewport & viewBox / preserveAspectRatio.
    if (node.tag === "svg") {
      const vbNums = numbers(a.viewBox ?? "");
      const hasVb = vbNums.length === 4 && vbNums[2] > 0 && vbNums[3] > 0;
      const sx = length(a.x, vpWidth, 0);
      const sy = length(a.y, vpHeight, 0);
      const hasW = a.width !== undefined && !a.width.trim().endsWith("%");
      const hasH = a.height !== undefined && !a.height.trim().endsWith("%");
      const sw = hasW ? length(a.width, vpWidth, 0) : hasVb ? vbNums[2] : vpWidth;
      const sh = hasH ? length(a.height, vpHeight, 0) : hasVb ? vbNums[3] : vpHeight;

      if (hasVb) {
        const vb: [number, number, number, number] = [vbNums[0], vbNums[1], vbNums[2], vbNums[3]];
        if (isRootSvg) rootViewBox = vb;
        const { matrix: vbMat, slice } = viewBoxMatrix(
          vb,
          isRootSvg ? 0 : sx,
          isRootSvg ? 0 : sy,
          sw,
          sh,
          a.preserveAspectRatio,
        );
        matrix = multiply(matrix, vbMat);
        if (isRootSvg && slice && sw > 0 && sh > 0) {
          rootClipBox = [0, 0, sw, sh];
        }
        curW = vb[2];
        curH = vb[3];
      } else if (!isRootSvg && (sx || sy)) {
        matrix = multiply(matrix, [1, 0, 0, 1, sx, sy]);
        if (sw > 0) curW = sw;
        if (sh > 0) curH = sh;
      }

      for (const child of node.children) {
        walk(child, matrix, paint, curW, curH, ancestors, false);
      }
      return;
    }

    // Handle <use href="#id" /> (including <symbol viewBox>).
    if (node.tag === "use") {
      const href = (a.href ?? a["xlink:href"] ?? "").trim();
      const id = href.startsWith("#") ? href.slice(1) : "";
      const target = id ? byId.get(id) : undefined;
      if (!target) {
        warn(`<use> target ${href || "(empty)"} was not found`);
        return;
      }
      if (ancestors.has(id) || ancestors.size >= 16) {
        warn(`Recursive <use> reference #${id} was skipped`);
        return;
      }
      const ux = length(a.x, vpWidth, 0);
      const uy = length(a.y, vpHeight, 0);
      let useMatrix = ux || uy ? multiply(matrix, [1, 0, 0, 1, ux, uy]) : matrix;
      const nextAncestors = new Set(ancestors);
      nextAncestors.add(id);

      if (target.tag === "symbol" || target.tag === "svg") {
        const ta = resolveNodeAttrs(target, cssRules);
        const vbNums = numbers(ta.viewBox ?? "");
        const uw = a.width !== undefined ? length(a.width, vpWidth, 0) : vbNums[2] || vpWidth;
        const uh = a.height !== undefined ? length(a.height, vpHeight, 0) : vbNums[3] || vpHeight;
        let nextW = vpWidth,
          nextH = vpHeight;
        if (vbNums.length === 4 && vbNums[2] > 0 && vbNums[3] > 0) {
          const { matrix: vbMat } = viewBoxMatrix(
            [vbNums[0], vbNums[1], vbNums[2], vbNums[3]],
            0,
            0,
            uw,
            uh,
            ta.preserveAspectRatio,
          );
          useMatrix = multiply(useMatrix, vbMat);
          nextW = vbNums[2];
          nextH = vbNums[3];
        }
        for (const child of target.children) {
          walk(child, useMatrix, paint, nextW, nextH, nextAncestors, false);
        }
      } else {
        walk(target, useMatrix, paint, curW, curH, nextAncestors, false);
      }
      return;
    }

    // Groups and containers (`g`, `a`, `switch`, `#root`).
    if (
      node.tag === "#root" ||
      node.tag === "g" ||
      node.tag === "a" ||
      node.tag === "switch"
    ) {
      for (const child of node.children) {
        walk(
          child,
          matrix,
          paint,
          curW,
          curH,
          ancestors,
          node.tag === "#root" && child.tag === "svg",
        );
      }
      return;
    }

    if (a.visibility === "hidden" || a.visibility === "collapse" || paint.opacity <= 0) {
      return;
    }

    // Local curve flattening tolerance scaled inversely by CTM max scale so
    // curves look equally crisp regardless of element scale transforms.
    const localTol = Math.max(worldTol / Math.max(maxScaleOf(matrix), 1e-6), 1e-5);

    let localRings: Point[][] = [];
    let closedFlags: boolean[] = [];

    switch (node.tag) {
      case "path": {
        const parsed = parsePath(a.d ?? "", localTol);
        if (parsed.error) warn(`Path data stopped early (${parsed.error})`);
        localRings = parsed.rings;
        closedFlags = parsed.closed;
        break;
      }
      case "rect": {
        const x = length(a.x, curW, 0),
          y = length(a.y, curH, 0),
          w = length(a.width, curW, 0),
          h = length(a.height, curH, 0);
        if (w > 0 && h > 0) {
          const hasRx = a.rx !== undefined;
          const hasRy = a.ry !== undefined;
          const rx = hasRx ? length(a.rx, curW, 0) : hasRy ? length(a.ry, curH, 0) : 0;
          const ry = hasRy ? length(a.ry, curH, 0) : hasRx ? length(a.rx, curW, 0) : 0;
          localRings = [flattenRoundedRect(x, y, w, h, rx, ry, localTol)];
          closedFlags = [true];
        }
        break;
      }
      case "circle": {
        const r = length(a.r, Math.hypot(curW, curH) / Math.SQRT2, 0);
        if (r > 0) {
          localRings = [
            flattenEllipse(length(a.cx, curW, 0), length(a.cy, curH, 0), r, r, localTol),
          ];
          closedFlags = [true];
        }
        break;
      }
      case "ellipse": {
        const rx = length(a.rx, curW, 0),
          ry = length(a.ry, curH, 0);
        if (rx > 0 && ry > 0) {
          localRings = [
            flattenEllipse(length(a.cx, curW, 0), length(a.cy, curH, 0), rx, ry, localTol),
          ];
          closedFlags = [true];
        }
        break;
      }
      case "line": {
        localRings = [
          [
            [length(a.x1, curW, 0), length(a.y1, curH, 0)],
            [length(a.x2, curW, 0), length(a.y2, curH, 0)],
          ],
        ];
        closedFlags = [false];
        break;
      }
      case "polyline":
      case "polygon": {
        const n = numbers(a.points ?? "");
        const ring: Point[] = [];
        for (let i = 0; i + 1 < n.length; i += 2) ring.push([n[i], n[i + 1]]);
        if (node.tag === "polygon" && ring.length) ring.push(ring[0]);
        if (ring.length > 1) {
          localRings = [ring];
          closedFlags = [node.tag === "polygon"];
        }
        break;
      }
      default:
        return;
    }

    if (!localRings.length) return;

    // A clip path is bare geometry; a mask only counts paint that is solid enough to matter.
    const solid = (res: ReturnType<typeof resolvePaintValue>, alpha: number) =>
      drawing === "mask" && res && res.alpha * alpha * paint.opacity < MASK_CUTOFF ? null : res;
    const fillRes =
      drawing === "clip"
        ? { hex: "#ffffff", alpha: 1 }
        : node.tag !== "line" && paint.fillOpacity > 0
          ? solid(resolvePaintValue(paint.fill, paint.color), paint.fillOpacity)
          : null;
    const strokeRes =
      drawing !== "clip" && paint.strokeOpacity > 0
        ? solid(resolvePaintValue(paint.stroke, paint.color), paint.strokeOpacity)
        : null;
    const localStrokeWidth = strokeRes ? Math.max(0, length(paint.width, curW, 1)) : 0;
    const fill = Boolean(fillRes);
    const stroke = localStrokeWidth * scaleOf(matrix);
    if (!fill && !(localStrokeWidth > 0)) return;

    // Convert stroked subpaths into exact filled outline polygons in local
    // coordinates (before applying `matrix`), honoring caps, joins, miterlimit,
    // and optional stroke-dasharray.
    let strokeRings: Point[][] | undefined;
    if (localStrokeWidth > 0) {
      const dashPattern =
        paint.dasharray && paint.dasharray !== "none" ? numbers(paint.dasharray) : [];
      const strokeSubpaths: { points: Point[]; closed: boolean }[] = [];
      for (let i = 0; i < localRings.length; i++) {
        const sp = { points: localRings[i], closed: closedFlags[i] ?? false };
        if (dashPattern.length) {
          strokeSubpaths.push(...dashPolyline(sp.points, sp.closed, dashPattern));
        } else {
          strokeSubpaths.push(sp);
        }
      }
      const rawStrokeRings = strokeToRings(
        strokeSubpaths,
        localStrokeWidth,
        paint.linecap,
        paint.linejoin,
        paint.miterlimit,
        localTol,
      );
      strokeRings = rawStrokeRings
        .map((ring) => ring.map((p) => apply(matrix, p)).filter((p) => p.every(Number.isFinite)))
        .filter((r) => r.length >= 3);
    }

    const transformedRings = localRings
      .map((ring) => ring.map((p) => apply(matrix, p)).filter((p) => p.every(Number.isFinite)))
      .filter((r) => r.length >= 2);

    if (!transformedRings.length && !strokeRings?.length) return;

    shapes.push({
      rings: transformedRings,
      closed: closedFlags,
      fill,
      fillColor: fillRes?.hex,
      evenodd: (drawing === "clip" ? paint.clipRule : paint.rule) === "evenodd",
      stroke,
      strokeColor: strokeRes?.hex,
      strokeRings,
      linecap: paint.linecap,
      linejoin: paint.linejoin,
      miterlimit: paint.miterlimit,
    });

    if (drawing !== "clip" && ["path", "line", "polyline", "polygon"].includes(node.tag))
      stampMarkers(
        localRings,
        node.tag !== "path",
        paint,
        length(paint.width, curW, 1),
        matrix,
        [curW, curH],
        ancestors,
      );
  };

  walk(tree, IDENTITY, DEFAULT_PAINT, refSize, refSize, new Set(), false);

  return {
    shapes,
    warnings: [...warnSet],
    viewBox: rootViewBox,
    clipBox: rootClipBox,
  };
}

/** Keep the raw point count under a responsive cap before boolean clipping. */
function capPoints(shapes: SvgShape[], warnings: string[]): SvgShape[] {
  const total = shapes.reduce(
    (n, s) => n + s.rings.reduce((m, r) => m + r.length, 0),
    0,
  );
  if (total <= LIMITS.points) return shapes;
  const target = 4_000;
  const step = Math.ceil(total / target);
  warnings.push(`Simplified ${total} points to about ${Math.ceil(total / step)}`);
  return shapes.map((s) => ({
    ...s,
    rings: s.rings.map((r) => r.filter((_, i) => i % step === 0 || i === r.length - 1)),
    strokeRings: s.strokeRings?.map((r) =>
      r.filter((_, i) => i % step === 0 || i === r.length - 1),
    ),
  }));
}

/**
 * Cover the shapes, fitted into a `size` box with a margin, as an alpha mask
 * (255 inside, 0 outside). Uses exact vector stroke outlines when present.
 */
export function rasterize(
  shapes: SvgShape[],
  size: number = LIMITS.raster,
  bounds?: [number, number, number, number],
) {
  const all: [number, number, number][] = [];
  for (const s of shapes) {
    if (s.fill || (!s.strokeRings && s.stroke > 0)) {
      const pad = !s.strokeRings && s.stroke > 0 ? s.stroke / 2 : 0;
      for (const ring of s.rings) {
        for (const [x, y] of ring) all.push([x, y, pad]);
      }
    }
    if (s.strokeRings) {
      for (const ring of s.strokeRings) {
        for (const [x, y] of ring) all.push([x, y, 0]);
      }
    }
  }
  const alpha = new Uint8Array(size * size);
  if (!all.length && !bounds) return { alpha, size, scale: 0, bbox: [0, 0, 0, 0] as [number, number, number, number] };

  const x0 = bounds ? bounds[0] : Math.min(...all.map(([x, , r]) => x - r)),
    x1 = bounds ? bounds[2] : Math.max(...all.map(([x, , r]) => x + r)),
    y0 = bounds ? bounds[1] : Math.min(...all.map(([, y, r]) => y - r)),
    y1 = bounds ? bounds[3] : Math.max(...all.map(([, y, r]) => y + r));
  const margin = 4;
  const scale = (size - 2 * margin) / Math.max(x1 - x0, y1 - y0, 1e-9);
  const ox = margin + (size - 2 * margin - (x1 - x0) * scale) / 2,
    oy = margin + (size - 2 * margin - (y1 - y0) * scale) / 2;
  const to = ([x, y]: Point): Point => [ox + (x - x0) * scale, oy + (y - y0) * scale];

  const fillRings = (rings: Point[][], evenodd: boolean) => {
    for (let py = 0; py < size; py++) {
      const y = py + 0.5;
      const hits: [number, number][] = [];
      for (const ring of rings) {
        const n = ring.length;
        for (let i = 0; i < n; i++) {
          const a = ring[i],
            b = ring[(i + 1) % n];
          if (a[1] <= y !== b[1] <= y) {
            const x = a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
            hits.push([x, b[1] > a[1] ? 1 : -1]);
          }
        }
      }
      hits.sort((p, q) => p[0] - q[0]);
      let winding = 0;
      for (let i = 0; i < hits.length - 1; i++) {
        winding += evenodd ? 1 : hits[i][1];
        const inside = evenodd ? winding % 2 === 1 : winding !== 0;
        if (!inside) continue;
        const from = Math.max(0, Math.ceil(hits[i][0] - 0.5)),
          toPx = Math.min(size - 1, Math.floor(hits[i + 1][0] - 0.5));
        if (toPx >= from) alpha.fill(255, py * size + from, py * size + toPx + 1);
      }
    }
  };

  for (const shape of shapes) {
    if (shape.fill) {
      fillRings(shape.rings.map((r) => r.map(to)), shape.evenodd);
    }
    if (shape.strokeRings?.length) {
      fillRings(shape.strokeRings.map((r) => r.map(to)), false);
    } else if (shape.stroke > 0) {
      const half = (shape.stroke * scale) / 2;
      for (const ring of shape.rings.map((r) => r.map(to))) {
        for (let i = 0; i + 1 < ring.length; i++) capsule(alpha, size, ring[i], ring[i + 1], half);
      }
    }
  }
  return { alpha, size, scale, bbox: [x0, y0, x1, y1] as [number, number, number, number] };
}

/**
 * Rasterize the unfolded panel union of a `StripGlyph` into a `size x size`
 * coverage mask (255 inside, 0 outside), fitted with the same margin as
 * `rasterize()`. Useful for golden silhouette IoU verification.
 */
export function rasterizeGlyph(glyph: StripGlyph, size: number = LIMITS.raster) {
  const polys = glyph.strips.flatMap((s) => s.panels);
  const shapes: SvgShape[] = polys.map((poly) => ({
    rings: [poly],
    fill: true,
    evenodd: false,
    stroke: 0,
  }));
  return rasterize(shapes, size);
}

function capsule(alpha: Uint8Array, size: number, a: Point, b: Point, r: number) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len2 = dx * dx + dy * dy || 1e-9;
  const xa = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r)),
    xb = Math.min(size - 1, Math.ceil(Math.max(a[0], b[0]) + r)),
    ya = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r)),
    yb = Math.min(size - 1, Math.ceil(Math.max(a[1], b[1]) + r));
  for (let y = ya; y <= yb; y++)
    for (let x = xa; x <= xb; x++) {
      const px = x + 0.5 - a[0],
        py = y + 0.5 - a[1];
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
      if (Math.hypot(px - t * dx, py - t * dy) <= r) alpha[y * size + x] = 255;
    }
}

/** A square of one strip folded at its corners: what an unfoldable input becomes. */
function square(): StripGlyph {
  const s = EM - STRIP / 2,
    o = STRIP / 2;
  const strip = stripFromRoute(
    [
      [o, o],
      [s, o],
      [s, s],
      [o, s],
      [o, o + STRIP],
    ],
    STRIP,
  );
  return { strips: [strip], width: EM, height: EM };
}

/** Shapes as painter's-order layers: each fill, then its stroke on top. */
export function paintLayers(shapes: SvgShape[]): PaintLayer[] {
  const layers: PaintLayer[] = [];
  for (const s of shapes) {
    if (s.fill && s.rings.length)
      layers.push({ rings: s.rings, evenodd: s.evenodd, color: s.fillColor });
    if (s.strokeRings?.length)
      layers.push({ rings: s.strokeRings, evenodd: false, color: s.strokeColor });
  }
  return layers;
}

/**
 * Turn SVG markup into a hinged origami panel-tree glyph EM units tall, with a
 * report of what was read, simplified or ignored. Never throws.
 */
export function foldSvg(
  markup: string,
  options: SvgOptions = {},
): { glyph: StripGlyph; report: SvgReport } {
  const report: SvgReport = {
    shapes: 0,
    points: 0,
    holes: 0,
    strips: 0,
    panels: 0,
    warnings: [],
  };
  const fallback = (reason: string) => {
    const glyph = square();
    return {
      glyph,
      report: {
        ...report,
        strips: glyph.strips.length,
        panels: glyph.strips.reduce((n, s) => n + s.panels.length, 0),
        fallback: reason,
      },
    };
  };
  try {
    const parsed = parseSvg(markup, options);
    report.warnings.push(...parsed.warnings);
    const shapes = capPoints(parsed.shapes, report.warnings);
    report.shapes = shapes.length;
    if (!shapes.length) return fallback("No filled or stroked shapes");

    const layers = paintLayers(shapes);
    if (!layers.length) return fallback("Shapes cover no area");

    const maxPanels = options.maxPanels ?? DEFAULT_FIDELITY.maxPanels;
    const mesh = buildMesh(layers, { maxPanels }, parsed.clipBox);
    if (!mesh.strips.length) return fallback("Shapes cover no area");

    if (mesh.simplified && mesh.originalPanels) {
      report.simplified = true;
      report.warnings.push(
        `Simplified from ${mesh.originalPanels} to ${mesh.panels} panels to stay within the ${maxPanels}-panel budget`,
      );
    }

    // Uniformly scale all panel coordinates so the drawing stands EM units tall
    // (preserving exact 1:1 aspect ratio, capping extreme aspect ratios safely),
    // sitting on the baseline (y = EM) with left edge at x = 0.
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const strip of mesh.strips) {
      for (const poly of strip.panels) {
        for (const [x, y] of poly) {
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
        }
      }
    }
    const bw = Math.max(x1 - x0, 1e-6);
    const bh = Math.max(y1 - y0, 1e-6);
    // Keep normal shapes EM tall; very wide/flat shapes cap width at 4 * EM.
    const k = Math.min(EM / bh, (EM * 4) / bw);
    const shift = ([x, y]: Point): Point => [(x - x0) * k, (y - y1) * k + EM];

    const glyph: StripGlyph = {
      strips: mesh.strips.map((s) => ({
        panels: s.panels.map((poly) => poly.map(shift)),
        creases: s.creases.map(([a, b]) => [shift(a), shift(b)]),
        ...(s.parents ? { parents: s.parents } : {}),
        ...(s.colors ? { colors: s.colors } : {}),
      })),
      width: bw * k,
      height: EM,
      ...(options.preserveColors ? { preserveColors: true } : {}),
    };

    report.points = mesh.points;
    report.holes = mesh.holes;
    report.strips = glyph.strips.length;
    report.panels = mesh.panels;
    return { glyph, report };
  } catch (error) {
    return fallback(`Could not read the SVG (${(error as Error).message})`);
  }
}

/** What an agent needs to drive Origami SVG without reading the source. */
export const svgDescriptor = {
  name: "Origami SVG",
  input: "SVG markup as a string. One <svg> document or a bare fragment.",
  reads: [
    "path (M L H V C S Q T A Z, absolute and relative, adaptive flattening)",
    "rect (including rx/ry), circle, ellipse, line, polyline, polygon",
    "nested group transforms, <use>, <symbol>, <defs>, <style> class rules",
    "viewBox and preserveAspectRatio (meet, slice, none)",
    "fill-rule (nonzero, evenodd), subpath holes, multi-shape occlusion",
    "strokes converted to filled outlines (width, linecap, linejoin, miterlimit, dasharray)",
    "clip paths, masks (as a hard edge) and line markers",
    "SVG fill and stroke colours (hex, rgb, hsl, named; gradients flattened to average colour)",
  ],
  reportsUnsupported: ["filter", "image", "text", "foreignObject", "gradients", "patterns", "soft masks"],
  fidelity: DEFAULT_FIDELITY,
  limits: LIMITS,
  output:
    "One glyph of hinged convex panel trees. Progress 0 folds every component flat along its creases; progress 1 unfolds to the exact SVG silhouette.",
  failure:
    "Never throws. Bad path data keeps what was read; complex shapes simplify to stay within the panel budget and report it; unsupported features are reported in plain text; empty input becomes a plain folded square.",
  scene: "Uses the origami text scene (springs, shading, crease lines, angle, start shapes); mode is always strip.",
} as const;
