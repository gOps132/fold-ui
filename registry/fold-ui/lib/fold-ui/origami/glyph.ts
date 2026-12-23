/**
 * Letters and emoji as paper shapes.
 *
 * A string is drawn once in black and once in white with any font the browser
 * has. What changes between the two is ink, which takes the paper's colour;
 * what stays is a colour the font brings itself, as emoji do. The outline and
 * each flat colour are then traced to polygons the folding engine can use.
 */
import { FillRule, areaD, intersectD, type PathD, type PathsD } from "clipper2-ts";
import type { Point } from "./geometry";
import { EM } from "./layout";
import type { PaintLayer } from "./mesh";

/** A font to draw with, as in CSS. `family` takes a list or a `var(--name)`. */
export type FontSpec = {
  family: string;
  weight?: number | string;
  style?: "normal" | "italic" | "oblique";
};

/** A drawn string in layout units: capitals are EM tall and stand on y = EM. */
export type Drawing = {
  /** Bottom to top. A layer without a colour takes the colour of the paper. */
  layers: PaintLayer[];
  /** How far the next letter starts from this one. */
  width: number;
  /** Whether the font brought its own colours. */
  coloured: boolean;
};

export type DrawText = (text: string, font?: FontSpec) => Drawing | undefined;

/** RGBA pixels, as `getImageData` returns them. */
export type Pixels = { width: number; height: number; data: ArrayLike<number> };

/** Weight and family used when no font is asked for, as `OrigamiText` does. */
const PLAIN: FontSpec = { family: "Arial, sans-serif", weight: 900 };
const FONT_PX = 240;
const MAX_WIDTH = 2000;
const PAD = 6;
/** How far a traced outline may stray from the drawn one, in pixels. */
const TOLERANCE = 0.45;
/** Outlines smaller than this many pixels are specks. */
const SPECK = 14;
const MAX_COLOURS = 7;
/** Colours closer than this (in RGB units) are one colour. */
const SAME_COLOUR = 34;
/** Share of the drawing a colour needs before it counts. */
const MIN_SHARE = 0.004;
/** Pixels a colour reaches under those above it, so no gap can open. */
const TUCK = 3;

// ---- Outlines ---------------------------------------------------------------

/** Closed outlines of where `field` is over `level`, interpolated between pixels. */
export function contours(
  field: ArrayLike<number>,
  width: number,
  height: number,
  level: number,
): Point[][] {
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? 0 : field[y * width + x];
  const W = width + 2;
  const next = new Map<number, number>();
  const points = new Map<number, Point>();
  const values = [0, 0, 0, 0];
  for (let y = -1; y < height; y++) {
    for (let x = -1; x < width; x++) {
      values[0] = at(x, y);
      values[1] = at(x + 1, y);
      values[2] = at(x + 1, y + 1);
      values[3] = at(x, y + 1);
      let mask = 0;
      for (let k = 0; k < 4; k++) if (values[k] > level) mask |= 1 << k;
      if (mask === 0 || mask === 15) continue;
      // Edges in the order top, right, bottom, left; ids are shared by neighbours.
      const cell = (y + 1) * W + x + 1;
      const ids = [cell * 2, (cell + 1) * 2 + 1, (cell + W) * 2, cell * 2 + 1];
      const cross = (k: number) => {
        const a = values[k],
          b = values[(k + 1) % 4];
        const t = (level - a) / (b - a);
        if (k === 0) return [x + t, y] as Point;
        if (k === 1) return [x + 1, y + t] as Point;
        if (k === 2) return [x + 1 - t, y + 1] as Point;
        return [x, y + 1 - t] as Point;
      };
      const inside = (k: number) => (mask >> (k % 4)) & 1;
      const joined =
        (mask === 5 || mask === 10) &&
        values[0] + values[1] + values[2] + values[3] > level * 4;
      for (let k = 0; k < 4; k++) {
        if (inside(k) || !inside(k + 1)) continue;
        // Entering on edge k: leave by the next way out, or by the one before
        // when the two corners of a saddle belong together.
        const step = joined ? 3 : 1;
        let out = (k + step) % 4;
        while (!(inside(out) && !inside(out + 1))) out = (out + step) % 4;
        points.set(ids[k], cross(k));
        next.set(ids[k], ids[out]);
      }
    }
  }
  const rings: Point[][] = [];
  for (const start of points.keys()) {
    if (!next.has(start)) continue;
    const ring: Point[] = [];
    let id = start;
    while (next.has(id)) {
      ring.push(points.get(id)!);
      const to = next.get(id)!;
      next.delete(id);
      id = to;
    }
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}

/** Drop the points of a closed ring that lie within `tolerance` of a line. */
export function simplifyClosed(ring: Point[], tolerance: number): Point[] {
  const n = ring.length;
  if (n < 5) return ring;
  let far = 0,
    best = -1;
  for (let i = 1; i < n; i++) {
    const d = (ring[i][0] - ring[0][0]) ** 2 + (ring[i][1] - ring[0][1]) ** 2;
    if (d > best) {
      best = d;
      far = i;
    }
  }
  const keep = new Uint8Array(n);
  keep[0] = keep[far] = 1;
  const stack: [number, number][] = [
    [0, far],
    [far, n],
  ];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    const [ax, ay] = ring[i],
      [bx, by] = ring[j % n];
    const dx = bx - ax,
      dy = by - ay,
      len = dx * dx + dy * dy;
    let worst = tolerance * tolerance,
      at = -1;
    for (let k = i + 1; k < j; k++) {
      const px = ring[k][0] - ax,
        py = ring[k][1] - ay;
      const t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > worst) {
        worst = d;
        at = k;
      }
    }
    if (at < 0) continue;
    keep[at] = 1;
    stack.push([i, at], [at, j]);
  }
  return ring.filter((_, i) => keep[i]);
}

const ringArea = (ring: Point[]) => {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i],
      [bx, by] = ring[(i + 1) % ring.length];
    sum += ax * by - bx * ay;
  }
  return Math.abs(sum) / 2;
};

const outlines = (field: ArrayLike<number>, width: number, height: number, level: number) =>
  contours(field, width, height, level)
    .filter((ring) => ringArea(ring) >= SPECK)
    .map((ring) => simplifyClosed(ring, TOLERANCE))
    .filter((ring) => ring.length >= 3);

// ---- Colours ----------------------------------------------------------------

type Rgb = [number, number, number];
const distance = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hex = (c: Rgb) =>
  `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;

/** The few flat colours a drawing is made of, the same on every run. */
function palette(samples: Rgb[]): Rgb[] {
  if (!samples.length) return [];
  const mean = (list: Rgb[]): Rgb => {
    const sum: Rgb = [0, 0, 0];
    for (const c of list) for (let k = 0; k < 3; k++) sum[k] += c[k];
    return [sum[0] / list.length, sum[1] / list.length, sum[2] / list.length];
  };
  // Start from the most common colour, then add whatever is least covered. A
  // single odd pixel must not win, so rare colours are left out of the start.
  const bins = new Map<number, Rgb[]>();
  for (const c of samples) {
    const key = (c[0] >> 5) * 64 + (c[1] >> 5) * 8 + (c[2] >> 5);
    const bin = bins.get(key);
    if (bin) bin.push(c);
    else bins.set(key, [c]);
  }
  const common = [...bins.values()]
    .filter((bin) => bin.length >= samples.length * MIN_SHARE)
    .sort((a, b) => b.length - a.length)
    .map(mean);
  if (!common.length) return [mean(samples)];
  const centres: Rgb[] = [common[0]];
  while (centres.length < MAX_COLOURS) {
    let pick: Rgb | undefined,
      gap = SAME_COLOUR;
    for (const c of common) {
      const d = Math.min(...centres.map((o) => distance(c, o)));
      if (d > gap) {
        gap = d;
        pick = c;
      }
    }
    if (!pick) break;
    centres.push(pick);
  }
  for (let round = 0; round < 8; round++) {
    const groups: Rgb[][] = centres.map(() => []);
    for (const c of samples) groups[nearest(c, centres)].push(c);
    groups.forEach((g, i) => {
      if (g.length) centres[i] = mean(g);
    });
  }
  // Shading can pull two centres together; keep one of them.
  const kept: Rgb[] = [];
  for (const c of centres) if (kept.every((o) => distance(o, c) > SAME_COLOUR)) kept.push(c);
  return kept;
}

function nearest(c: ArrayLike<number>, centres: Rgb[]) {
  let best = 0,
    d = Infinity;
  for (let i = 0; i < centres.length; i++) {
    const e = distance(c, centres[i]);
    if (e < d) {
      d = e;
      best = i;
    }
  }
  return best;
}

/** Mean over a 3 by 3 square, twice: enough to smooth a pixel staircase. */
function soften(field: Float32Array, width: number, height: number): Float32Array {
  let from = field;
  for (let pass = 0; pass < 2; pass++) {
    const across = new Float32Array(from.length),
      to = new Float32Array(from.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        across[i] = (from[x ? i - 1 : i] + from[i] + from[x < width - 1 ? i + 1 : i]) / 3;
      }
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        to[i] =
          (across[y ? i - width : i] + across[i] + across[y < height - 1 ? i + width : i]) / 3;
      }
    from = to;
  }
  return from;
}

const NONE = 255;

/** Spread labels into unlabelled pixels, one pixel a round. */
function spread(
  labels: Uint8Array,
  width: number,
  height: number,
  rounds: number,
  may: (i: number) => boolean = () => true,
) {
  let from = labels;
  for (let r = 0; r < rounds; r++) {
    const to = from.slice();
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (from[i] !== NONE || !may(i)) continue;
        if (x && from[i - 1] !== NONE) to[i] = from[i - 1];
        else if (x < width - 1 && from[i + 1] !== NONE) to[i] = from[i + 1];
        else if (y && from[i - width] !== NONE) to[i] = from[i - width];
        else if (y < height - 1 && from[i + width] !== NONE) to[i] = from[i + width];
      }
    from = to;
  }
  return from;
}

/**
 * Trace a drawing to painted layers, in pixels. `onDark` is the same drawing
 * made with white ink; without it every pixel's own colour is kept.
 */
export function tracePixels(
  drawn: Pixels,
  onDark?: Pixels,
): { layers: PaintLayer[]; coloured: boolean } {
  const { width, height, data } = drawn;
  const count = width * height;
  const alpha = new Uint8Array(count);
  for (let i = 0; i < count; i++) alpha[i] = data[i * 4 + 3];
  const silhouette = outlines(alpha, width, height, 127.5);
  if (!silhouette.length) return { layers: [], coloured: false };

  const rgb = (i: number): Rgb => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
  const isInk = (i: number) =>
    onDark !== undefined &&
    Math.abs(onDark.data[i * 4] - data[i * 4]) +
      Math.abs(onDark.data[i * 4 + 1] - data[i * 4 + 1]) +
      Math.abs(onDark.data[i * 4 + 2] - data[i * 4 + 2]) >
      380;

  // Only pixels like their neighbours say what the colours are: the rest are
  // the blend between two of them.
  const samples: Rgb[] = [];
  let solid = 0,
    ink = 0;
  const own = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    if (alpha[i] < 128) continue;
    solid++;
    if (isInk(i)) ink++;
    else own[i] = 1;
  }
  if (solid - ink < solid * 0.02)
    return { layers: [{ rings: silhouette, evenodd: true }], coloured: false };
  const stride = Math.max(1, Math.floor(solid / 12000));
  let seen = 0;
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (!own[i] || alpha[i] < 250 || seen++ % stride) continue;
      const c = rgb(i);
      const flat = [i - 1, i + 1, i - width, i + width].every(
        (j) => own[j] && distance(rgb(j), c) < 20,
      );
      if (flat) samples.push(c);
    }
  if (!samples.length)
    for (let i = 0; i < count; i++) if (own[i]) samples.push(rgb(i));
  const colours = palette(samples);
  const INK = colours.length;

  // Label each pixel, then let its surroundings outvote thin blends.
  let labels: Uint8Array = new Uint8Array(count).fill(NONE);
  for (let i = 0; i < count; i++) {
    if (alpha[i] >= 128) labels[i] = own[i] ? nearest(rgb(i), colours) : INK;
  }
  labels = spread(labels, width, height, TUCK + 2);
  const votes = Array.from({ length: INK + 1 }, (_, k) => {
    const is = new Float32Array(count);
    for (let i = 0; i < count; i++) is[i] = labels[i] === k ? 1 : 0;
    return soften(is, width, height);
  });
  const share = new Array<number>(INK + 1).fill(0);
  for (let i = 0; i < count; i++) {
    if (labels[i] === NONE) continue;
    let best = labels[i];
    for (let k = 0; k <= INK; k++) if (votes[k][i] > votes[best][i]) best = k;
    labels[i] = best;
    if (alpha[i] >= 128) share[best]++;
  }
  const order = share
    .map((n, k) => ({ n, k }))
    .filter(({ n }) => n >= Math.max(SPECK, solid * MIN_SHARE))
    .sort((a, b) => b.n - a.n || a.k - b.k)
    .map(({ k }) => k);
  if (!order.length) order.push(0);
  const rank = new Uint8Array(INK + 1).fill(NONE);
  order.forEach((k, i) => (rank[k] = i));
  const ranks = new Uint8Array(count).fill(NONE);
  for (let i = 0; i < count; i++) if (labels[i] !== NONE) ranks[i] = rank[labels[i]];
  // Colours too rare to keep give their place to a neighbour.
  const filled = spread(ranks, width, height, 12, (i) => labels[i] !== NONE);

  const paint = (k: number) => (k === INK ? undefined : hex(colours[k]));
  const layers: PaintLayer[] = [{ rings: silhouette, evenodd: true, color: paint(order[0]) }];
  const toPath = (ring: Point[]): PathD => ring.map(([x, y]) => ({ x, y }));
  const base: PathsD = silhouette.map(toPath);
  for (let r = 1; r < order.length; r++) {
    // This colour, plus a margin under the colours painted after it.
    const own = new Uint8Array(count).fill(NONE);
    for (let i = 0; i < count; i++) if (filled[i] === r) own[i] = r;
    const tucked = spread(own, width, height, TUCK, (i) => filled[i] !== NONE && filled[i] > r);
    const field = new Float32Array(count);
    for (let i = 0; i < count; i++) field[i] = tucked[i] === r ? 1 : 0;
    const rings = outlines(soften(field, width, height), width, height, 0.5);
    if (!rings.length) continue;
    const clipped = intersectD(rings.map(toPath), base, FillRule.EvenOdd, 3).filter(
      (path) => Math.abs(areaD(path)) >= SPECK / 2,
    );
    if (clipped.length)
      layers.push({
        rings: clipped.map((path) => path.map(({ x, y }): Point => [x, y])),
        evenodd: true,
        color: paint(order[r]),
      });
  }
  return { layers, coloured: true };
}

// ---- Browser ----------------------------------------------------------------

const drawings = new Map<string, Drawing>();
const MAX_DRAWINGS = 200;

/** `var(--font-name)` as the page defines it; canvas does not read variables. */
function resolveFamily(family: string): string {
  if (!family.includes("var(")) return family;
  const probe = document.createElement("span");
  probe.style.fontFamily = family;
  probe.style.display = "none";
  document.body.append(probe);
  const found = getComputedStyle(probe).fontFamily;
  probe.remove();
  return found || PLAIN.family;
}

const shorthand = (font: FontSpec, px: number, family: string) =>
  `${font.style ?? "normal"} ${font.weight ?? 400} ${px}px ${family}`;

/** The CSS `font` value that canvas accepts for this font, quoting if needed. */
export function cssFont(ctx: CanvasRenderingContext2D, font: FontSpec, px: number): string {
  const family = resolveFamily(font.family);
  const quoted = `"${family.replace(/["\\]/g, "")}"`;
  for (const css of [shorthand(font, px, family), shorthand(font, px, quoted)]) {
    // Canvas ignores a value it cannot read, so see whether this one took.
    ctx.font = "1px monospace";
    ctx.font = css;
    if (ctx.font !== "1px monospace") return css;
  }
  return shorthand(PLAIN, px, PLAIN.family);
}

/**
 * Draw a string with a font the page can use and trace it. Kerning, ligatures
 * and joined scripts come out as the browser sets them. Returns nothing on a
 * server or when the string has no ink.
 */
export function drawText(text: string, font: FontSpec = PLAIN): Drawing | undefined {
  if (typeof document === "undefined" || !text.trim()) return undefined;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return undefined;
  let css = cssFont(ctx, font, FONT_PX);
  const key = `${css}\u0000${text}`;
  const known = drawings.get(key);
  if (known) return known;

  ctx.font = css;
  let px = FONT_PX;
  const wide = ctx.measureText(text).width;
  if (wide > MAX_WIDTH) {
    px = Math.max(24, Math.floor((FONT_PX * MAX_WIDTH) / wide));
    css = cssFont(ctx, font, px);
    ctx.font = css;
  }
  const size = ctx.measureText(text);
  const cap = ctx.measureText("H").actualBoundingBoxAscent || px * 0.72;
  const left = Math.ceil(Math.max(0, size.actualBoundingBoxLeft)) + PAD;
  const top = Math.ceil(Math.max(0, size.actualBoundingBoxAscent)) + PAD;
  canvas.width = Math.min(
    4096,
    left + Math.ceil(Math.max(size.width, size.actualBoundingBoxRight, 1)) + PAD,
  );
  canvas.height = Math.min(
    4096,
    top + Math.ceil(Math.max(0, size.actualBoundingBoxDescent)) + PAD,
  );
  const shot = (ink: string): Pixels => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = css;
    ctx.fillStyle = ink;
    ctx.fillText(text, left, top);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  };
  const { layers, coloured } = tracePixels(shot("#000"), shot("#fff"));
  if (!layers.length) return undefined;
  const k = EM / cap;
  // Pixel centres sit half a pixel in.
  const place = ([x, y]: Point): Point => [(x + 0.5 - left) * k, (y + 0.5 - top) * k + EM];
  const drawing: Drawing = {
    layers: layers.map((layer) => ({ ...layer, rings: layer.rings.map((r) => r.map(place)) })),
    width: size.width * k,
    coloured,
  };
  // A font still loading draws as its fallback; do not remember that.
  if (loaded(css, text)) {
    if (drawings.size >= MAX_DRAWINGS) drawings.delete(drawings.keys().next().value!);
    drawings.set(key, drawing);
  }
  return drawing;
}

function loaded(css: string, text: string): boolean {
  try {
    return document.fonts?.check(css, text) ?? true;
  } catch {
    return true;
  }
}

const probeFont = (font: FontSpec) => shorthand(font, 48, resolveFamily(font.family));

/** Whether text in this font can be drawn now. True where nothing can be drawn. */
export function fontReady(font: FontSpec | undefined, text: string): boolean {
  if (!font || typeof document === "undefined") return true;
  return loaded(probeFont(font), text);
}

/** Load a web font the page declares, for the characters of `text`. Never rejects. */
export async function loadFont(font: FontSpec, text: string): Promise<void> {
  if (typeof document === "undefined") return;
  try {
    await document.fonts?.load(probeFont(font), text);
  } catch {
    // The browser keeps drawing with its fallback.
  }
}

/** Tells one text in one font from another. */
export const drawingKey = (text: string, font?: FontSpec) => JSON.stringify([text, font]);
