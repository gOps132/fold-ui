/**
 * Printed paper for the origami engine: a handful of woven and dyed cloths
 * drawn once into small tiles and repeated across the unfolded sheet.
 *
 * Colour comes in as hex strings. Everything here that decides colour is
 * plain arithmetic, so a palette can be checked without a canvas.
 */

export const TEXTILES = [
  "shippo",
  "sashiko",
  "kasuri",
  "yagasuri",
  "waves",
  "flower",
  "tie",
] as const;
export type Textile = (typeof TEXTILES)[number];
export const isTextile = (value: unknown): value is Textile =>
  (TEXTILES as readonly unknown[]).includes(value);

/** A cloth tile is this many layout units square (one strip is 20). */
export const CELL = 16;
/** Pixels per layout unit the tile is rasterised at. */
export const RES = 8;

const channels = (hex: string) =>
  [16, 8, 0].map((shift) => (parseInt(hex.slice(1), 16) >> shift) & 255);
const toHex = (c: number[]) =>
  "#" + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");
const mix = (a: string, b: string, f: number) => {
  const [p, q] = [channels(a), channels(b)];
  return toHex(p.map((v, i) => v + (q[i] - v) * f));
};
const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast ratio of two hex colours. */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Enough contrast for the cloth to stay readable once folds shade it. */
const LEGIBLE = 5;
/** Darker or lighter than the ground, whichever the ground leaves room for. */
const away = (ground: string) => (luminance(ground) > 0.3 ? "#000000" : "#ffffff");

/**
 * The paper colour to print, kept at AA against the ground behind the word:
 * if the dye is too close to the ground it is deepened (or lightened on a
 * dark ground) just far enough, and otherwise left alone.
 */
export function legible(base: string, ground: string) {
  if (contrast(base, ground) >= LEGIBLE) return base;
  const target = away(ground);
  for (let f = 0.02; f < 1; f += 0.02) {
    const shifted = mix(base, target, f);
    if (contrast(shifted, ground) >= LEGIBLE) return shifted;
  }
  return target;
}

/**
 * The pattern colour printed on `base`: a quieter tone of it, so the cloth
 * shows without costing the letters their contrast against `ground`.
 * Pass the already-`legible` colour.
 */
export function patternInk(base: string, ground: string) {
  for (let f = 0.34; f >= 0.1; f -= 0.02) {
    const ink = mix(base, ground, f);
    if (contrast(ink, ground) >= LEGIBLE - 0.2 && contrast(ink, base) >= 1.12) return ink;
  }
  // No room to quiet it toward the ground (the dye is already near the
  // limit): push it the other way instead.
  return mix(base, away(ground), 0.3);
}

/** A cloth printed on the paper: its pattern colour on each face's own dye. */
export type Printed = {
  kind: Textile;
  face: { base: string; ink: string };
  back: { base: string; ink: string };
};

/**
 * Print `kind` on both faces for a word that sits on `ground`. Dyes too close
 * to the ground are deepened first, so `face.base` and `back.base` are the
 * colours to draw (and to put in the scene) rather than the ones passed in.
 */
export function printed(kind: Textile, face: string, back: string, ground: string): Printed {
  const dye = (colour: string) => {
    const base = legible(colour, ground);
    return { base, ink: patternInk(base, ground) };
  };
  return { kind, face: dye(face), back: dye(back) };
}

type Context = CanvasRenderingContext2D;
type Draw = (ctx: Context, ink: string, base: string) => void;
const TAU = Math.PI * 2;
const ring = (ctx: Context, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
};
const dot = (ctx: Context, x: number, y: number, r: number) => {
  ring(ctx, x, y, r);
  ctx.fill();
};

const DRAW: Record<Textile, Draw> = {
  // Interlocking circles.
  shippo(ctx, ink) {
    for (const [x, y] of [[0, 0], [8, 8], [16, 0], [0, 16], [16, 16]]) {
      ring(ctx, x, y, 8);
      ctx.stroke();
    }
    ctx.fillStyle = ink;
    dot(ctx, 8, 8, 1);
  },
  // Running stitches in a grid.
  sashiko(ctx) {
    ctx.beginPath();
    for (const [a, b] of [[1, 6], [10, 15]]) {
      ctx.moveTo(a, 8);
      ctx.lineTo(b, 8);
      ctx.moveTo(8, a);
      ctx.lineTo(8, b);
    }
    ctx.stroke();
  },
  // Splashed ikat crosses.
  kasuri(ctx, ink) {
    ctx.beginPath();
    for (const [x, y] of [[4, 4], [12, 12]]) {
      ctx.moveTo(x - 2.5, y);
      ctx.lineTo(x + 2.5, y);
      ctx.moveTo(x, y - 2.5);
      ctx.lineTo(x, y + 2.5);
    }
    ctx.stroke();
    ctx.fillStyle = ink;
    dot(ctx, 12, 4, 0.9);
    dot(ctx, 4, 12, 0.9);
  },
  // Arrow feathers.
  yagasuri(ctx) {
    ctx.beginPath();
    for (const y of [0, 8]) {
      ctx.moveTo(0, y);
      ctx.lineTo(8, y + 6);
      ctx.lineTo(16, y);
    }
    ctx.moveTo(8, 0);
    ctx.lineTo(8, 16);
    ctx.stroke();
  },
  // Seigaiha: scales of overlapping waves.
  waves(ctx, _ink, base) {
    for (const [x, y] of [[0, 8], [16, 8], [8, 0], [8, 16]]) {
      ring(ctx, x, y, 8);
      ctx.fillStyle = base;
      ctx.fill();
      for (const r of [7.5, 5, 2.5]) {
        ring(ctx, x, y, r);
        ctx.stroke();
      }
    }
  },
  // Meisen flower: five petals round a centre.
  flower(ctx, ink, base) {
    ctx.fillStyle = ink;
    for (let k = 0; k < 5; k++) {
      const a = (k * TAU) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(8 + Math.cos(a) * 3.4, 8 + Math.sin(a) * 3.4, 3, 1.8, a, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = base;
    dot(ctx, 8, 8, 1.3);
    ctx.fillStyle = ink;
    for (const [x, y] of [[0, 0], [16, 0], [0, 16], [16, 16]]) dot(ctx, x, y, 1.1);
  },
  // Shibori tie-resist: rings of dots.
  tie(ctx, ink) {
    ctx.fillStyle = ink;
    for (const [cx, cy] of [[8, 8], [0, 0], [16, 0], [0, 16], [16, 16]]) {
      dot(ctx, cx, cy, 0.9);
      for (let k = 0; k < 8; k++) {
        const a = (k * TAU) / 8;
        dot(ctx, cx + Math.cos(a) * 5, cy + Math.sin(a) * 5, 0.8);
      }
    }
  },
};

const tiles = new Map<string, HTMLCanvasElement>();
/** One seamless tile of `kind`, printed in `ink` on `base`. Built once per colour pair. */
export function tile(kind: Textile, base: string, ink: string) {
  const key = `${kind}|${base}|${ink}`;
  let canvas = tiles.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = canvas.height = CELL * RES;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(RES, RES);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.1;
    ctx.lineCap = "butt";
    // Clip to the cell: shapes that run over an edge are drawn again by the
    // neighbouring cell, so the repeat has no seam.
    ctx.beginPath();
    ctx.rect(0, 0, CELL, CELL);
    ctx.clip();
    DRAW[kind](ctx, ink, base);
    tiles.set(key, canvas);
  }
  return canvas;
}

const patterns = new Map<string, CanvasPattern>();
/** The cloth as a repeating fill in layout units; made once per colour pair. */
export function cloth(ctx: Context, kind: Textile, base: string, ink: string) {
  const key = `${kind}|${base}|${ink}`;
  let pattern = patterns.get(key);
  if (!pattern) {
    pattern = ctx.createPattern(tile(kind, base, ink), "repeat")!;
    pattern.setTransform(new DOMMatrix().scale(1 / RES));
    patterns.set(key, pattern);
  }
  return pattern;
}
