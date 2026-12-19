/**
 * Origami SVG: fold any SVG into strips of paper. Pure and synchronous (no
 * DOM), so it runs in a worker, on the server and in tests.
 *
 * - `parseSvg(markup)`: paths (M L H V C S Q T A Z, absolute and relative),
 *   rect, circle, ellipse, line, polyline and polygon, with nested `transform`
 *   and inherited fill, stroke, stroke-width and fill-rule. Curves and arcs are
 *   flattened to polylines.
 * - `rasterize(shapes, size)`: a coverage mask. Fills honour nonzero and
 *   evenodd, so compound paths keep their holes; strokes are drawn at their
 *   width.
 * - `foldSvg(markup)`: the mask's skeleton routed into strips, ready for the
 *   renderer, plus a report. Malformed or oversized input is simplified, and
 *   input with nothing to fold falls back to a plain square; it never throws.
 */
import type { Point } from "./geometry";
import { EM, STRIP } from "./layout";
import { analyze } from "./skeleton";
import { stripFromRoute, type StripGlyph } from "./strip";

type Matrix = [number, number, number, number, number, number];
export type SvgShape = {
  /** Closed or open polylines, already transformed. */
  rings: Point[][];
  fill: boolean;
  evenodd: boolean;
  /** Stroke width in user units, 0 for none. */
  stroke: number;
};
export type SvgReport = {
  shapes: number;
  points: number;
  /** Rings wound against their parent: holes in compound paths. */
  holes: number;
  strips: number;
  /** Why the plain square was used instead, if it was. */
  fallback?: string;
  warnings: string[];
};

/** Limits that keep a pasted file from stalling a frame. */
export const LIMITS = {
  markup: 400_000,
  shapes: 2000,
  points: 40_000,
  /** Raster box the shape is fitted into before tracing. */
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
const scaleOf = ([a, b, c, d]: Matrix) => Math.sqrt(Math.abs(a * d - b * c));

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
      case "scale":
        next = [n[0] ?? 1, 0, 0, n[1] ?? n[0] ?? 1, 0, 0];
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
    skipToCommand() {
      while (i < d.length && !/[a-zA-Z]/.test(d[i])) i++;
    },
  };
}

const CURVE_STEPS = 12;
function cubic(out: Point[], p0: Point, p1: Point, p2: Point, p3: Point) {
  for (let k = 1; k <= CURVE_STEPS; k++) {
    const t = k / CURVE_STEPS,
      u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
}
function quad(out: Point[], p0: Point, p1: Point, p2: Point) {
  for (let k = 1; k <= CURVE_STEPS; k++) {
    const t = k / CURVE_STEPS,
      u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
}
// SVG arc implementation notes, F.6.5: endpoint to center parameterization.
function arc(
  out: Point[],
  [x1, y1]: Point,
  rx: number,
  ry: number,
  phi: number,
  large: boolean,
  sweep: boolean,
  [x2, y2]: Point,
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
  const steps = Math.max(2, Math.ceil(Math.abs(delta) / (Math.PI / 12)));
  for (let k2 = 1; k2 <= steps; k2++) {
    const a = start + (delta * k2) / steps;
    const ex = rx * Math.cos(a),
      ey = ry * Math.sin(a);
    out.push([cx + cos * ex - sin * ey, cy + sin * ex + cos * ey]);
  }
}

/**
 * Flatten path data into subpaths. A malformed command ends parsing there and
 * keeps everything read so far, as browsers do.
 */
export function parsePath(d: string): { rings: Point[][]; error?: string } {
  const rings: Point[][] = [];
  const r = reader(d);
  let ring: Point[] = [];
  let at: Point = [0, 0],
    start: Point = [0, 0];
  let control: Point | undefined,
    last = "";
  const close = () => {
    if (ring.length > 1) rings.push(ring);
    ring = [];
  };
  try {
    for (let cmd = r.command(); cmd; cmd = r.command()) {
      const rel = cmd === cmd.toLowerCase();
      const C = cmd.toUpperCase();
      const pt = (): Point => {
        const x = r.number(),
          y = r.number();
        return rel ? [at[0] + x, at[1] + y] : [x, y];
      };
      if (C === "Z") {
        if (ring.length) ring.push(start);
        close();
        at = start;
        ring = [start];
        last = C;
        control = undefined;
        continue;
      }
      let first = true;
      do {
        switch (C) {
          case "M":
            if (first) {
              close();
              at = start = pt();
              ring = [at];
            } else ring.push((at = pt()));
            break;
          case "L":
            ring.push((at = pt()));
            break;
          case "H": {
            const x = r.number();
            ring.push((at = [rel ? at[0] + x : x, at[1]]));
            break;
          }
          case "V": {
            const y = r.number();
            ring.push((at = [at[0], rel ? at[1] + y : y]));
            break;
          }
          case "C": {
            const p1 = pt(),
              p2 = pt(),
              p3 = pt();
            cubic(ring, at, p1, p2, p3);
            control = p2;
            at = p3;
            break;
          }
          case "S": {
            const p1: Point =
              control && (last === "C" || last === "S")
                ? [2 * at[0] - control[0], 2 * at[1] - control[1]]
                : at;
            const p2 = pt(),
              p3 = pt();
            cubic(ring, at, p1, p2, p3);
            control = p2;
            at = p3;
            break;
          }
          case "Q": {
            const p1 = pt(),
              p2 = pt();
            quad(ring, at, p1, p2);
            control = p1;
            at = p2;
            break;
          }
          case "T": {
            const p1: Point =
              control && (last === "Q" || last === "T")
                ? [2 * at[0] - control[0], 2 * at[1] - control[1]]
                : at;
            const p2 = pt();
            quad(ring, at, p1, p2);
            control = p1;
            at = p2;
            break;
          }
          case "A": {
            const rx = r.number(),
              ry = r.number(),
              phi = r.number(),
              large = r.flag(),
              sweep = r.flag();
            const end = pt();
            arc(ring, at, rx, ry, phi, large, sweep, end);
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
    close();
    return { rings };
  } catch (error) {
    close();
    return { rings, error: (error as Error).message };
  }
}

const ATTR = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
function attributes(source: string) {
  const out: Record<string, string> = {};
  for (const [, key, a, b] of source.matchAll(ATTR)) out[key] = a ?? b ?? "";
  // Inline style wins over presentation attributes.
  for (const rule of (out.style ?? "").split(";")) {
    const [key, value] = rule.split(":").map((s) => s?.trim());
    if (key && value) out[key] = value;
  }
  return out;
}
const length = (v: string | undefined, fallback = 0) => {
  const n = parseFloat(v ?? "");
  return Number.isFinite(n) ? n : fallback;
};
const ellipse = (cx: number, cy: number, rx: number, ry: number): Point[] => {
  const steps = 48;
  return Array.from({ length: steps + 1 }, (_, k): Point => {
    const a = (k / steps) * 2 * Math.PI;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
};
const SKIP = new Set(["defs", "clipPath", "mask", "symbol", "marker", "pattern", "linearGradient", "radialGradient", "filter", "style", "title", "desc", "metadata", "text"]);

type Paint = { fill: string; stroke: string; width: string; rule: string };

/** Read every drawable element, with transforms and paint inherited. */
export function parseSvg(markup: string): { shapes: SvgShape[]; warnings: string[] } {
  const warnings: string[] = [];
  const shapes: SvgShape[] = [];
  const source = String(markup ?? "")
    .slice(0, LIMITS.markup)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
  if (String(markup ?? "").length > LIMITS.markup)
    warnings.push(`Markup cut at ${LIMITS.markup} characters`);
  const stack: { matrix: Matrix; paint: Paint; skip: boolean; tag: string }[] = [
    { matrix: IDENTITY, paint: { fill: "#000", stroke: "none", width: "1", rule: "nonzero" }, skip: false, tag: "" },
  ];
  for (const [, closing, tag, rest, selfClosing] of source.matchAll(
    /<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g,
  )) {
    if (closing) {
      if (stack.length > 1 && stack.at(-1)!.tag === tag) stack.pop();
      continue;
    }
    const parent = stack.at(-1)!;
    const a = attributes(rest);
    const name = tag.replace(/^svg:/, "");
    const matrix = multiply(parent.matrix, parseTransform(a.transform));
    const paint: Paint = {
      fill: a.fill ?? parent.paint.fill,
      stroke: a.stroke ?? parent.paint.stroke,
      width: a["stroke-width"] ?? parent.paint.width,
      rule: a["fill-rule"] ?? parent.paint.rule,
    };
    const skip = parent.skip || SKIP.has(name) || a.display === "none";
    if (!selfClosing) stack.push({ matrix, paint, skip, tag });
    if (skip) continue;
    let rings: Point[][] = [];
    switch (name) {
      case "path": {
        const parsed = parsePath(a.d ?? "");
        if (parsed.error) warnings.push(`Path data stopped early (${parsed.error})`);
        rings = parsed.rings;
        break;
      }
      case "rect": {
        const x = length(a.x),
          y = length(a.y),
          w = length(a.width),
          h = length(a.height);
        if (w > 0 && h > 0)
          rings = [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]];
        break;
      }
      case "circle": {
        const r = length(a.r);
        if (r > 0) rings = [ellipse(length(a.cx), length(a.cy), r, r)];
        break;
      }
      case "ellipse": {
        const rx = length(a.rx),
          ry = length(a.ry);
        if (rx > 0 && ry > 0) rings = [ellipse(length(a.cx), length(a.cy), rx, ry)];
        break;
      }
      case "line":
        rings = [[[length(a.x1), length(a.y1)], [length(a.x2), length(a.y2)]]];
        break;
      case "polyline":
      case "polygon": {
        const n = numbers(a.points ?? "");
        const ring: Point[] = [];
        for (let i = 0; i + 1 < n.length; i += 2) ring.push([n[i], n[i + 1]]);
        if (name === "polygon" && ring.length) ring.push(ring[0]);
        if (ring.length > 1) rings = [ring];
        break;
      }
      case "use":
      case "image":
        warnings.push(`<${name}> is not folded`);
        continue;
      default:
        continue;
    }
    if (!rings.length) continue;
    if (shapes.length >= LIMITS.shapes) {
      warnings.push(`Only the first ${LIMITS.shapes} shapes are folded`);
      break;
    }
    const fill = paint.fill !== "none" && name !== "line" && name !== "polyline";
    const stroke =
      paint.stroke !== "none" ? Math.max(0, length(paint.width, 1)) * scaleOf(matrix) : 0;
    if (!fill && !stroke) continue;
    shapes.push({
      rings: rings.map((ring) =>
        ring.map((p) => apply(matrix, p)).filter((p) => p.every(Number.isFinite)),
      ),
      fill,
      evenodd: paint.rule === "evenodd",
      stroke,
    });
  }
  return { shapes, warnings };
}

const signedArea = (ring: Point[]) =>
  ring.reduce((sum, [x, y], i) => {
    const [u, v] = ring[(i + 1) % ring.length];
    return sum + x * v - u * y;
  }, 0) / 2;

/** Keep the point count under the limit by dropping evenly. */
function simplify(shapes: SvgShape[], warnings: string[]) {
  const total = shapes.reduce((n, s) => n + s.rings.reduce((m, r) => m + r.length, 0), 0);
  if (total <= LIMITS.points) return shapes;
  const step = Math.ceil(total / LIMITS.points);
  warnings.push(`Simplified ${total} points to about ${Math.ceil(total / step)}`);
  return shapes.map((s) => ({
    ...s,
    rings: s.rings.map((r) => r.filter((_, i) => i % step === 0 || i === r.length - 1)),
  }));
}

/**
 * Cover the shapes, fitted into a `size` box with a margin, as an alpha mask
 * (255 inside, 0 outside). Returns the scale used.
 */
export function rasterize(shapes: SvgShape[], size: number = LIMITS.raster) {
  const all = shapes.flatMap((s) =>
    s.rings.flat().map(([x, y]) => [x, y, s.stroke / 2] as const),
  );
  const alpha = new Uint8Array(size * size);
  if (!all.length) return { alpha, size, scale: 0 };
  const x0 = Math.min(...all.map(([x, , r]) => x - r)),
    x1 = Math.max(...all.map(([x, , r]) => x + r)),
    y0 = Math.min(...all.map(([, y, r]) => y - r)),
    y1 = Math.max(...all.map(([, y, r]) => y + r));
  const margin = 4;
  const scale = (size - 2 * margin) / Math.max(x1 - x0, y1 - y0, 1e-9);
  const ox = margin + (size - 2 * margin - (x1 - x0) * scale) / 2,
    oy = margin + (size - 2 * margin - (y1 - y0) * scale) / 2;
  const to = ([x, y]: Point): Point => [ox + (x - x0) * scale, oy + (y - y0) * scale];
  for (const shape of shapes) {
    const rings = shape.rings.map((r) => r.map(to));
    if (shape.fill) {
      // Scanline at pixel centers; winding decides inside for nonzero.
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
          winding += shape.evenodd ? 1 : hits[i][1];
          const inside = shape.evenodd ? winding % 2 === 1 : winding !== 0;
          if (!inside) continue;
          const from = Math.max(0, Math.ceil(hits[i][0] - 0.5)),
            to = Math.min(size - 1, Math.floor(hits[i + 1][0] - 0.5));
          if (to >= from) alpha.fill(255, py * size + from, py * size + to + 1);
        }
      }
    }
    const half = (shape.stroke * scale) / 2;
    if (half > 0)
      for (const ring of rings)
        for (let i = 0; i + 1 < ring.length; i++) capsule(alpha, size, ring[i], ring[i + 1], half);
  }
  return { alpha, size, scale };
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

/**
 * Turn SVG markup into a folded-strip glyph EM units tall, with a report of
 * what was read, simplified or ignored. Never throws.
 */
export function foldSvg(markup: string): { glyph: StripGlyph; report: SvgReport } {
  const report: SvgReport = { shapes: 0, points: 0, holes: 0, strips: 0, warnings: [] };
  const fallback = (reason: string) => {
    const glyph = square();
    return { glyph, report: { ...report, strips: glyph.strips.length, fallback: reason } };
  };
  try {
    const parsed = parseSvg(markup);
    report.warnings.push(...parsed.warnings);
    const shapes = simplify(parsed.shapes, report.warnings);
    report.shapes = shapes.length;
    report.points = shapes.reduce((n, s) => n + s.rings.reduce((m, r) => m + r.length, 0), 0);
    for (const s of shapes) {
      const outer = Math.sign(signedArea(s.rings[0] ?? []));
      report.holes += s.rings.slice(1).filter((r) => s.fill && Math.sign(signedArea(r)) === -outer).length;
    }
    if (!shapes.length) return fallback("No filled or stroked shapes");
    const { alpha, size } = rasterize(shapes);
    if (!alpha.some(Boolean)) return fallback("Shapes cover no area");
    const analysis = analyze(alpha, size, size);
    // The shape's height maps to EM; the strip keeps its designed width, so
    // thin outlines get bolder rather than the strip getting thinner.
    const base = EM / size;
    const k = Math.min(base * 1.5, Math.max(base * 0.6, analysis.stroke ? STRIP / analysis.stroke : base));
    const strips = analysis
      .route(STRIP / k)
      .map((route) => stripFromRoute(route.map(([x, y]): Point => [x * k, y * k]), STRIP))
      .filter((s) => s.panels.length);
    if (!strips.length) return fallback("Nothing wide enough to fold");
    const xs = strips.flatMap((s) => s.panels.flat().map((p) => p[0])),
      ys = strips.flatMap((s) => s.panels.flat().map((p) => p[1]));
    const x0 = Math.min(...xs),
      y1 = Math.max(...ys);
    // Sit the shape on the baseline (y = EM), left edge at 0.
    const shift = ([x, y]: Point): Point => [x - x0, y - y1 + EM];
    const glyph: StripGlyph = {
      strips: strips.map((s) => ({
        panels: s.panels.map((poly) => poly.map(shift)),
        creases: s.creases.map(([a, b]) => [shift(a), shift(b)]),
      })),
      width: Math.max(...xs) - x0,
      height: EM,
    };
    report.strips = glyph.strips.length;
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
    "path (M L H V C S Q T A Z, absolute and relative)",
    "rect, circle, ellipse, line, polyline, polygon",
    "transform on any element, nested",
    "fill, stroke, stroke-width, fill-rule (nonzero, evenodd), inherited",
  ],
  ignores: ["text", "use", "image", "defs and their contents", "gradients, filters, masks"],
  limits: LIMITS,
  output:
    "One glyph of folded strips. Progress 0 lays every strip flat and straight on the baseline; progress 1 is the folded shape.",
  failure:
    "Never throws. Bad path data keeps what was read; oversized input is simplified; input with nothing to fold becomes a plain folded square, and report.fallback says why.",
  scene: "Uses the origami text scene (springs, shading, crease lines, angle); mode is always strip.",
} as const;
