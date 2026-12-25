/**
 * How folded paper looks, shared by both canvas renderers: light on a turned face, washi fibres
 * that stay fixed to the sheet, the soft shadow a layer drops on the one below, and the lit and
 * shaded rims of a pressed fold.
 */
import { random, type Scene } from "./engine";
import type { Point, Pose } from "./geometry";

type Context = CanvasRenderingContext2D;
/** Panel coordinates -> canvas user space: [a, b, c, d, e, f] as in `ctx.transform`. */
export type Affine = [number, number, number, number, number, number];

/** Unit vector on screen pointing at the light. It hangs above the sheet: 90 is straight up. */
export function lightFrom(s: Scene): Point {
  const a = (s.light * Math.PI) / 180;
  return [-Math.cos(a), -Math.sin(a)];
}

/**
 * Brightness offset for a face with this pose. Light falls from the scene's light direction and
 * from in front, so a face darkens as it turns away.
 */
export function faceLight(s: Scene, [, , n]: Pose): number {
  const facing = n[2] < 0 ? -1 : 1;
  const [x, y, z] = [n[0] * facing, n[1] * facing, Math.abs(n[2])];
  const [lx, ly] = lightFrom(s);
  const lit = (x * lx + y * ly) * 0.55 - (1 - z) * 0.9;
  const amount = (lit + 0.14 * z) * s.shading - (1 - s.ambient) * 0.6 - s.shadow * (1 - z);
  // Light bounces between folds, so steep paper keeps its own colour instead of going black.
  return amount < 0 ? amount / (1 - amount * 1.6) : amount;
}

/**
 * 0 for a face seen edge on, 1 once it is turned a little to the viewer. Shadow, rims and seams are
 * scaled by it, so they grow in as a face turns instead of switching on.
 */
export const turnedToViewer = ([, , n]: Pose) =>
  Math.min(1, Math.max(0, (Math.abs(n[2]) - 0.05) / 0.2));

const TILE = 256;

/** One repeating square of washi: long kozo fibres, light and dark, over a fine tooth. */
function washi(s: Scene): HTMLCanvasElement | null {
  if (s.grain <= 0 || typeof document === "undefined") return null;
  const el = document.createElement("canvas");
  el.width = el.height = TILE;
  const ctx = el.getContext("2d");
  if (!ctx) return null;
  const next = random(s.seed);
  const tone = (alpha: number) =>
    next() < 0.6 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 0.8})`;
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = tone(s.grain * (0.4 + next() * 0.8));
    ctx.fillRect(next() * TILE, next() * TILE, 1, 1);
  }
  ctx.lineCap = "round";
  for (let i = 0; i < 90; i++) {
    const [x, y, a] = [next() * TILE, next() * TILE, next() * Math.PI * 2];
    const reach = 14 + next() * 46;
    const bend = a + (next() - 0.5) * 1.6;
    ctx.strokeStyle = tone(s.grain * (1 + next() * 1.6));
    ctx.lineWidth = 0.5 + next() * 0.8;
    // Repeat across the edges so the tile has no seam.
    for (const dx of [-TILE, 0, TILE])
      for (const dy of [-TILE, 0, TILE]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.quadraticCurveTo(
          x + dx + Math.cos(a) * reach * 0.5,
          y + dy + Math.sin(a) * reach * 0.5,
          x + dx + Math.cos(bend) * reach,
          y + dy + Math.sin(bend) * reach,
        );
        ctx.stroke();
      }
  }
  return el;
}

/** 1 for a roomy face, falling to 0 for a pleat too thin to carry a shadow or a rim of its own. */
export function room(shape: Point[], unit: number): number {
  let [twice, longest] = [0, 0];
  for (let i = 0; i < shape.length; i++) {
    const [a, b] = [shape[i], shape[(i + 1) % shape.length]];
    twice += a[0] * b[1] - b[0] * a[1];
    longest = Math.max(longest, Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return Math.min(1, Math.abs(twice) / 2 / Math.max(longest, 1e-9) / (unit * 14));
}

export type Material = ReturnType<typeof createMaterial>;

/** The material of a scene that stays the same. */
export const createMaterial = (ctx: Context, s: Scene) => materialsFor(ctx, s)(s);

/**
 * Materials for scenes that differ only in style. The paper is made once, at the strongest `grain`
 * any of them has. `unit` below is the size of about one screen pixel in the canvas's current user
 * space.
 */
export function materialsFor(ctx: Context, base: Scene, grain = base.grain) {
  const tile = washi({ ...base, grain });
  const pattern = tile && ctx.createPattern(tile, "repeat");
  return (s: Scene) => material(ctx, s, pattern, grain > 0 ? s.grain / grain : 0);
}

function material(ctx: Context, s: Scene, pattern: CanvasPattern | null, fibre: number) {
  const [lx, ly] = lightFrom(s);
  let matrix: DOMMatrix | undefined;

  const trace = (shape: Point[], dx = 0, dy = 0) => {
    ctx.beginPath();
    ctx.moveTo(shape[0][0] + dx, shape[0][1] + dy);
    for (let i = 1; i < shape.length; i++) ctx.lineTo(shape[i][0] + dx, shape[i][1] + dy);
    ctx.closePath();
  };

  return {
    /** Before a face is painted: the shadow it drops on whatever lies below. `lift` is 0 to 1. */
    shadow(shape: Point[], unit: number, lift: number, size = room(shape, unit)) {
      const strength = s.shadow * lift * Math.min(1, size * 2);
      if (strength < 0.01) return;
      const spread = unit * (0.35 + 0.65 * size);
      trace(shape, -lx * spread * 1.6, -ly * spread * 1.6);
      ctx.lineJoin = "round";
      for (const [width, alpha] of [[7, 0.22], [3, 0.4]]) {
        ctx.lineWidth = width * spread;
        ctx.strokeStyle = `rgba(12,8,4,${(alpha * strength).toFixed(3)})`;
        ctx.stroke();
      }
    },

    /** How far across the table the shadow of paper at height `z` falls. Pressed paper has some thickness. */
    castBy: (z: number): Point => [-lx * (z + 0.8) * 0.5, -ly * (z + 0.8) * 0.5],

    /**
     * After every face: the shadow of all of them on the table, under what is painted already. A
     * dark core where paper meets the table, and a soft edge that widens as the paper rises.
     * `scale` is canvas pixels per unit, `across` the same sideways.
     */
    cast(shapes: Point[][], height: number, scale: number, across: number) {
      // Only the blurred shadow should show, so the shape that casts it is drawn off the canvas.
      const away = ctx.canvas.width * 4;
      ctx.save();
      ctx.globalCompositeOperation = "destination-over";
      ctx.shadowOffsetX = away;
      ctx.beginPath();
      for (const shape of shapes) {
        // All one way round, so that overlapping faces add up to one shadow.
        const twice = shape.reduce((sum, [x, y], i) => {
          const [u, v] = shape[(i + 1) % shape.length];
          return sum + x * v - u * y;
        }, 0);
        (twice < 0 ? [...shape].reverse() : shape).forEach(([x, y], i) =>
          i ? ctx.lineTo(x - away / across, y) : ctx.moveTo(x - away / across, y),
        );
        ctx.closePath();
      }
      ctx.fillStyle = "#000";
      const strength = 0.7 + 0.3 * s.shadow;
      for (const [soft, alpha] of [[1.2, 0.3], [3 + height * 0.4, 0.26]]) {
        ctx.shadowBlur = soft * scale;
        ctx.shadowColor = `rgba(12,8,4,${(alpha * strength).toFixed(3)})`;
        ctx.fill();
      }
      ctx.restore();
    },

    /** Washi over a painted face. `to` carries the sheet's own coordinates to the canvas. */
    fibres(shape: Point[], to: Affine, unit: number) {
      if (!pattern || fibre <= 0) return;
      // The fibres belong to the paper, so they grow as the camera nears. Two octaves cross-fade
      // to keep them about as fine on screen at any distance.
      const octave = Math.log2(unit);
      const base = Math.floor(octave);
      const blend = octave - base;
      const alpha = ctx.globalAlpha;
      const turned = (matrix ??= new DOMMatrix());
      trace(shape);
      for (const [level, share] of [[base, 1 - blend], [base + 1, blend]]) {
        if (share < 0.04) continue;
        const k = 2 ** level;
        turned.a = to[0] * k;
        turned.b = to[1] * k;
        turned.c = to[2] * k;
        turned.d = to[3] * k;
        turned.e = to[4];
        turned.f = to[5];
        pattern.setTransform(turned);
        ctx.globalAlpha = alpha * share * fibre;
        ctx.fillStyle = pattern;
        ctx.fill();
      }
      ctx.globalAlpha = alpha;
    },

    /** A pressed face is never quite flat: it catches the light at one end and loses it at the other. */
    relief(shape: Point[], strength: number) {
      const amount = s.shading * strength;
      if (amount < 0.02) return;
      let [near, far] = [Infinity, -Infinity];
      for (const [x, y] of shape) {
        const d = x * lx + y * ly;
        near = Math.min(near, d);
        far = Math.max(far, d);
      }
      if (far - near < 1e-6) return;
      const g = ctx.createLinearGradient(lx * far, ly * far, lx * near, ly * near);
      g.addColorStop(0, `rgba(255,246,228,${(0.2 * amount).toFixed(3)})`);
      g.addColorStop(0.45, "rgba(255,246,228,0)");
      g.addColorStop(0.55, "rgba(12,8,4,0)");
      g.addColorStop(1, `rgba(12,8,4,${(0.26 * amount).toFixed(3)})`);
      trace(shape);
      ctx.fillStyle = g;
      ctx.fill();
    },

    /** The rims of a face: edges towards the light catch it, the others fall into shade. True if it has any. */
    rims(shape: Point[], unit: number, strength: number, size = room(shape, unit)): boolean {
      const amount = Math.min(1, s.thickness * 3) * strength * Math.min(1, 0.15 + size * 2);
      if (amount < 0.02) return false;
      let turn = 0;
      for (let i = 0; i < shape.length; i++) {
        const [a, b] = [shape[i], shape[(i + 1) % shape.length]];
        turn += a[0] * b[1] - b[0] * a[1];
      }
      const out = turn > 0 ? 1 : -1;
      ctx.lineWidth = unit * 1.1;
      ctx.lineCap = "butt";
      for (const lit of [true, false]) {
        ctx.beginPath();
        for (let i = 0; i < shape.length; i++) {
          const [a, b] = [shape[i], shape[(i + 1) % shape.length]];
          const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
          const long = Math.hypot(dx, dy);
          if (long < unit) continue;
          const [nx, ny] = [(out * dy) / long, (-out * dx) / long];
          if (nx * lx + ny * ly > 0 !== lit) continue;
          // Half a line inside the face, so it never widens the outline.
          const [ox, oy] = [-nx * unit * 0.55, -ny * unit * 0.55];
          ctx.moveTo(a[0] + ox, a[1] + oy);
          ctx.lineTo(b[0] + ox, b[1] + oy);
        }
        ctx.strokeStyle = lit
          ? `rgba(255,250,240,${(0.5 * amount).toFixed(3)})`
          : `rgba(12,8,4,${(0.4 * amount).toFixed(3)})`;
        ctx.stroke();
      }
      return true;
    },

    /** After every face: light falls off across the whole figure. Paints only where paper is. */
    falloff(x: number, y: number, radius: number) {
      if (s.shading <= 0) return;
      const g = ctx.createLinearGradient(
        x + lx * radius, y + ly * radius, x - lx * radius, y - ly * radius,
      );
      g.addColorStop(0, `rgba(255,248,232,${(0.14 * s.shading).toFixed(3)})`);
      g.addColorStop(0.5, "rgba(255,248,232,0)");
      g.addColorStop(0.5, "rgba(12,8,4,0)");
      g.addColorStop(1, `rgba(12,8,4,${(0.2 * s.shading).toFixed(3)})`);
      ctx.save();
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = g;
      ctx.fillRect(x - radius * 2, y - radius * 2, radius * 4, radius * 4);
      ctx.restore();
    },
  };
}
