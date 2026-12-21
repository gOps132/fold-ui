import { random, route, type Fade, type Scene } from "./engine";
import { flat, hinge, map, type Pose, type Joint, type Point } from "./geometry";
import {
  EM,
  GAP,
  RASTER,
  advance,
  area,
  pieces,
  place,
  plan,
  planWord,
  sheetPoint,
  textureTransform,
  traceMask,
  type Layout,
} from "./layout";
import { designed, type StripGlyph } from "./strip";
import { cloth, type Printed } from "./textile";
export type { Printed } from "./textile";
type Context = CanvasRenderingContext2D;
type Glyph = {
  /** Width of the glyph's strips laid flat: its share of the unfolded sheet. */
  open: number;
  /** Advance at progress `t`; strips laid out flat are wider than folded. */
  width: (t: number | number[]) => number;
  top: number;
  bottom: number;
  draw: (ctx: Context, t: number | number[]) => void;
};
/** Camera distance in layout units (EM = 100). Smaller is more dramatic. */
const FOCAL = 520;
type Lens = (point: [number, number, number]) => Point;
/** Perspective about a glyph's centre, so it stays put while panels turn. */
const lens =
  (cx: number, cy: number, focal = FOCAL): Lens =>
  ([x, y, z]) => {
    const k = focal / (focal - Math.min(z, focal * 0.8));
    return [cx + (x - cx) * k, cy + (y - cy) * k];
  };
/**
 * Set the canvas transform so the cell at (x, y, w, h) on a posed panel lands
 * where perspective puts three of its corners. Exact at those corners and
 * close everywhere on a cell this small.
 */
function apply(ctx: Context, pose: Pose, view: Lens, x = 0, y = 0, w = 1, h = 1) {
  const [ox, oy] = view(map(pose, [x, y]));
  const [ux, uy] = view(map(pose, [x + w, y]));
  const [vx, vy] = view(map(pose, [x, y + h]));
  const a = (ux - ox) / w,
    b = (uy - oy) / w,
    c = (vx - ox) / h,
    d = (vy - oy) / h;
  ctx.transform(a, b, c, d, ox - a * x - c * y, oy - b * x - d * y);
}
/**
 * Brightness offset for a face with this pose. Light falls from the scene's
 * light direction and from in front, so a face turned away darkens with its
 * angle; a flat face gets exactly what it always did.
 */
function light(s: Scene, [, , n]: Pose) {
  const a = (s.light * Math.PI) / 180;
  const facing = n[2] < 0 ? -1 : 1;
  const [x, y, z] = [n[0] * facing, n[1] * facing, Math.abs(n[2])];
  const lit = (x * Math.cos(a) + y * Math.sin(a)) * 0.55 - (1 - z) * 0.9;
  return (
    (lit + 0.14 * z) * s.shading -
    (1 - s.ambient) * 0.6 -
    s.shadow * (1 - z)
  );
}
function line(ctx: Context, [a, b]: Joint, w: number, color: string) {
  if (!w) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.stroke();
}
const layouts = new Map<string, Layout>();
const shapes = new Map<string, Layout>();
let nextShape = 0xe000;

/**
 * Register a folded shape (from `foldSvg`) and get back a one-character key
 * in the Private Use Area. Put the key in `scene.text`, alone or among
 * letters, and the renderer folds the shape in its place.
 */
export function defineShape(glyph: StripGlyph): string {
  const key = String.fromCodePoint(nextShape);
  nextShape = nextShape === 0xf8ff ? 0xe000 : nextShape + 1;
  shapes.set(key, plan(glyph));
  return key;
}

function traced(char: string): StripGlyph {
  const ctx = surface(RASTER.width, RASTER.height);
  ctx.font = RASTER.font;
  const room = RASTER.width - 20;
  ctx.fillText(char, 10, RASTER.baseline, room);
  const pixels = ctx.getImageData(0, 0, RASTER.width, RASTER.height).data;
  const alpha = new Uint8Array(RASTER.width * RASTER.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[i * 4 + 3];
  return traceMask(alpha, Math.min(ctx.measureText(char).width, room));
}
/** One letter, or the strips of a whole word run as one piece of paper. */
function layout(chars: string[]) {
  const key = chars.join("\u0000");
  let l = shapes.get(key) ?? layouts.get(key);
  if (!l) {
    const glyphs = chars.map((c) => designed(c, EM) ?? traced(c));
    l = chars.length > 1 ? planWord(glyphs) : plan(glyphs[0]);
    layouts.set(key, l);
  }
  return l;
}

function mixHex(aHex: string, bHex: string, ratio: number): number {
  const a = parseInt(aHex.slice(1), 16);
  const b = parseInt(bHex.slice(1), 16);
  const mix = (shift: number) =>
    Math.round(((a >> shift) & 255) * (1 - ratio) + ((b >> shift) & 255) * ratio);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

function folded(chars: string[], s: Scene, printed: Printed | null, origin: number): Glyph {
  const l = layout(chars);
  const preserveColors = Boolean(l.glyph.preserveColors);
  const seed = random(s.seed);
  const texture = surface(240, 240);
  texture.fillStyle = `rgba(255,255,255,${s.grain})`;
  for (let i = 0; i < 1600; i++)
    texture.fillRect(seed() * 240, seed() * 240, 1, 1);
  const ys = l.glyph.strips.flatMap((st) => st.panels.flat().map((p) => p[1]));
  function panel(ctx: Context, piece: Placed, view: Lens, seamWidth: number) {
    const { poly, pose, odd, matrix } = piece;
    const at = (pt: Point) => {
      const [x, y, z] = map(pose, pt);
      return view([...place(matrix, [x, y]), z]);
    };
    const shape = poly.map(at);
    ctx.beginPath();
    shape.forEach((pt, i) => (i ? ctx.lineTo(...pt) : ctx.moveTo(...pt)));
    ctx.closePath();
    const back = pose[2][2] < 0 !== odd;
    const n =
      preserveColors && piece.color
        ? back
          ? mixHex(piece.color, "#e6ddd0", 0.55)
          : parseInt(piece.color.slice(1), 16)
        : parseInt((back ? s.back : s.paper).slice(1), 16);
    const amount = light(s, pose);
    // One cloth runs through the whole word in unfolded-sheet space, so it
    // is continuous across creases and turns with each panel. Loose panels
    // have no shared sheet and stay plain.
    const sheetMap = printed && !piece.tree && s.connection !== "loose" ? textureTransform(l, piece, [shape[0], shape[1], shape[3]], origin) : null;
    if (printed && sheetMap) {
      const dye = back ? printed.back : printed.face;
      const sheet = poly.map((pt): Point => {
        const [x, y] = sheetPoint(l, piece.strip, piece.panel, pt);
        return [x + origin, y];
      });
      const x0 = Math.min(...sheet.map((q) => q[0])),
        y0 = Math.min(...sheet.map((q) => q[1]));
      ctx.save();
      ctx.clip();
      ctx.transform(...sheetMap);
      ctx.fillStyle = cloth(ctx, printed.kind, dye.base, dye.ink);
      ctx.fillRect(
        x0 - 1,
        y0 - 1,
        Math.max(...sheet.map((q) => q[0])) - x0 + 2,
        Math.max(...sheet.map((q) => q[1])) - y0 + 2,
      );
      ctx.restore();
      // Shade over the print, in the same amounts the plain paper takes.
      const d = parseInt(dye.base.slice(1), 16);
      const mean = ((d >> 16) & 255) / 3 + ((d >> 8) & 255) / 3 + (d & 255) / 3;
      const shade = amount > 0 ? [255, amount * 135 / (255 - mean)] : [0, (-amount * 135) / Math.max(1, mean)];
      ctx.fillStyle = `rgba(${shade[0]},${shade[0]},${shade[0]},${Math.min(1, shade[1])})`;
      ctx.fill();
    } else {
      const fill = `rgb(${[16, 8, 0].map((shift) => ((n >> shift) & 255) + amount * 135).join(",")})`;
      ctx.fillStyle = fill;
      ctx.fill();
      if (piece.tree && seamWidth > 0) {
        ctx.strokeStyle = fill;
        ctx.lineWidth = seamWidth;
        ctx.lineJoin = "round";
        ctx.stroke();
      }
    }
    ctx.save();
    ctx.clip();
    if (piece.tree) {
      if (s.lines && piece.crease) {
        line(
          ctx,
          [at(piece.crease[0]), at(piece.crease[1])],
          s.lineWidth * 1.4,
          "#ffffff70",
        );
      }
      if (s.thickness) {
        line(ctx, [shape.at(-1)!, shape[0]], s.thickness * 1.6, "#ffffff90");
      }
      if (s.overlay) {
        if (piece.crease) {
          line(
            ctx,
            [at(piece.crease[0]), at(piece.crease[1])],
            s.lineWidth * 1.2,
            "#ffffff80",
          );
        }
        line(
          ctx,
          [shape[0], shape[Math.floor(shape.length / 2)]],
          s.lineWidth,
          "#ffffff60",
        );
      }
    } else {
      if (s.lines && shape.length >= 4) {
        line(ctx, [shape[0], shape[1]], s.lineWidth * 2, "#ffffff90");
        line(ctx, [shape[2], shape[3]], s.lineWidth * 2, "#ffffff90");
      }
      line(ctx, [shape.at(-1)!, shape[0]], s.thickness * 2, "#ffffffaa");
      if (s.overlay && shape.length >= 3) {
        line(ctx, [shape[0], shape[2]], s.lineWidth, "#ffffff80");
      }
    }
    if (s.grain) {
      const [x, y] = shape[0];
      ctx.drawImage(texture.canvas, x - 15, y - 15, 120, 120);
    }
    ctx.restore();
  }
  return {
    open: l.open,
    width: (t) => advance(l, t, s),
    top: Math.min(0, ...ys),
    bottom: Math.max(EM, ...ys),
    draw(ctx, t) {
      const view = lens(advance(l, t) / 2, EM / 2);
      const transform = ctx.getTransform();
      const pxScale = Math.hypot(transform.a, transform.b) || 1;
      const seamWidth = 0.7 / pxScale;
      // Painter's order: the farthest panel first.
      const list = pieces(l, t, s)
        .filter(({ poly }) => area(poly) >= 1e-3)
        .map((piece) => ({
          piece,
          depth: piece.poly.reduce((sum, pt) => sum + map(piece.pose, pt)[2], 0) / piece.poly.length,
        }));
      if ([t].flat().some((v) => v < 1)) list.sort((a, b) => a.depth - b.depth);
      for (const { piece } of list) panel(ctx, piece, view, seamWidth);
    },
  };
}
type Placed = ReturnType<typeof pieces>[number];
function surface(width: number, height: number) {
  const el = document.createElement("canvas");
  el.width = width;
  el.height = height;
  return el.getContext("2d", { willReadFrequently: true })!;
}
function sheet(letter: string, s: Scene): Glyph {
  const source = surface(620, 480);
  source.font = "900 300px Arial, sans-serif";
  source.fillStyle = s.paper;
  const metrics = source.measureText(letter);
  source.fillText(letter, 50, 350, 510);
  const pixels = source.getImageData(0, 0, 620, 480).data;
  const alpha = new Uint8Array(pixels.length / 4);
  for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[i * 4 + 3];
  const bands = route(alpha, 620, 480, s.stripWidth * 2.2);
  if (!bands.length)
    return { open: metrics.width / 2.2, width: () => metrics.width / 2.2, top: 0, bottom: EM, draw() {} };
  const x0 = Math.min(...bands.map((b) => b.x)),
    x1 = Math.max(...bands.map((b) => b.x + b.w));
  const y0 = bands[0].y,
    y1 = bands.at(-1)!.y + bands.at(-1)!.h;
  const width = x1 - x0,
    height = y1 - y0;
  const scale = Math.min(1 / 2.2, 120 / height);
  const front = surface(width, height),
    back = surface(width, height);
  front.drawImage(source.canvas, -x0, -y0);
  back.drawImage(front.canvas, 0, 0);
  back.globalCompositeOperation = "source-in";
  back.fillStyle = s.back;
  back.fillRect(0, 0, width, height);
  // Even a single-band glyph (period, dash) needs a hinge at progress zero.
  const columns = s.mode === "sheet" || bands.length === 1 ? 3 : 1;
  const seed = random(s.seed);
  front.globalCompositeOperation = "source-atop";
  front.fillStyle = `rgba(255,255,255,${s.grain})`;
  if (s.grain)
    for (let i = 0; i < width * height * 0.15; i++)
      front.fillRect(seed() * width, seed() * height, 1, 1);
  const rows = bands.map((b, i) => {
    const y = b.y - y0,
      h = (bands[i + 1]?.y ?? y1) - b.y;
    const cells = Array.from({ length: columns }, (_, j) => {
      const x = Math.round((width * j) / columns),
        w = Math.round((width * (j + 1)) / columns) - x;
      if (s.overlay) {
        const a: Point = [x, y],
          b: Point = [x + w, y + h];
        line(front, [a, b], s.lineWidth * 2.2, "#ffffff99");
        front.beginPath();
        front.moveTo(...a);
        front.lineTo(x + w, y);
        front.lineTo(...b);
        front.fillStyle = `rgba(255,255,255,${s.shading * 0.22})`;
        front.fill();
      }
      if (s.lines) {
        line(
          front,
          [
            [x, y],
            [x + w, y],
          ],
          s.lineWidth * 2.2,
          "#ffffff88",
        );
        line(
          front,
          [
            [x, y],
            [x, y + h],
          ],
          s.lineWidth * 2.2,
          "#ffffff88",
        );
      }
      line(
        front,
        [
          [x, y + h],
          [x + w, y + h],
        ],
        s.thickness * 2.2,
        "#ffffff88",
      );
      return { x, w };
    });
    return { y, h, cells };
  });
  const mid = Math.floor(rows.length / 2),
    steps = Math.max(1, mid + (columns > 1 ? 1 : 0));
  const shade = surface(width, height);
  shade.drawImage(back.canvas, 0, 0);
  shade.globalCompositeOperation = "source-in";
  shade.fillStyle = "black";
  shade.fillRect(0, 0, width, height);
  const amount = (p: Pose) => Math.min(0.8, Math.max(0, 0.12 - light(s, p)));
  return {
    open: width * scale,
    width: () => width * scale,
    top: Math.min(0, (y0 - 350) * scale + 99),
    bottom: Math.max(EM, (y1 - 350) * scale + 99),
    draw(ctx, value) {
      const t = Array.isArray(value) ? value[0] : value;
      ctx.translate(0, (y0 - 350) * scale + 99);
      ctx.scale(scale, scale);
      const view = lens(width / 2, height / 2, FOCAL / scale);
      if (t === 1) {
        ctx.drawImage(front.canvas, 0, 0);
        ctx.globalAlpha *= amount(flat);
        ctx.drawImage(shade.canvas, 0, 0);
        return;
      }
      for (const dir of [1, -1]) {
        let p = flat;
        for (let i = mid; i >= 0 && i < rows.length; i += dir) {
          if (dir < 0 && i === mid) continue;
          const { y, h, cells } = rows[i];
          const axis = dir > 0 ? y : y + h;
          const k = Math.abs(i - mid);
          if (k)
            p = hinge(
              p,
              [
                [0, axis],
                [width, axis],
              ],
              t * steps - k + 1,
              k,
              s,
            );
          cells.forEach(({ x, w }, j) => {
            const side = j - Math.floor(columns / 2),
              u = side < 0 ? x + w : x;
            const pose = side
              ? hinge(
                  p,
                  [
                    [u, 0],
                    [u, height],
                  ],
                  t * steps - mid,
                  side < 0 ? 0 : 1,
                  s,
                )
              : p;
            ctx.save();
            apply(ctx, pose, view, x, y, w, h);
            const img = pose[2][2] < 0 ? back : front;
            ctx.drawImage(img.canvas, x, y, w, h, x, y, w, h);
            ctx.globalAlpha *= amount(pose);
            ctx.drawImage(shade.canvas, x, y, w, h, x, y, w, h);
            ctx.restore();
          });
        }
      }
    },
  };
}

/**
 * Draw `glyphs` folded to `values` (one per glyph). `progress` past 0 or 1
 * stretches the line like a rubber band; `fade` cross-fades from an earlier
 * state for reduced motion.
 */
export function renderer(
  canvas: HTMLCanvasElement,
  glyphs: string[],
  s: Scene,
  printed: Printed | null = null,
  fill?: number,
) {
  const ctx = canvas.getContext("2d")!;
  const cache = new Map<string, Glyph>();
  // A word is one item when its strips run through it; otherwise each letter is.
  const groups: { from: number; letters: string[] }[] = [];
  glyphs.forEach((letter, i) => {
    const last = groups.at(-1);
    if (
      s.mode === "strip" &&
      s.connection === "word" &&
      last &&
      letter.trim() &&
      glyphs[i - 1].trim() &&
      !shapes.has(letter) &&
      !shapes.has(glyphs[i - 1])
    )
      last.letters.push(letter);
    else groups.push({ from: i, letters: [letter] });
  });
  // Separate letters are cut from one sheet, laid end to end, so the cloth
  // carries on from each letter into the next.
  let origin = 0;
  const items = groups.map(({ from, letters }) => {
    const key = `${letters.join("\u0000")}\u0001${origin}`;
    let item = cache.get(key);
    if (!item) {
      item =
        s.mode === "strip" || shapes.has(letters[0])
          ? folded(letters, s, printed, origin)
          : sheet(letters[0], s);
      cache.set(key, item);
    }
    origin += item.open + GAP;
    return { glyph: item, from, count: letters.length, isShape: shapes.has(letters[0]) };
  });
  const top = Math.min(0, ...items.map((g) => g.glyph.top)),
    bottom = Math.max(EM, ...items.map((g) => g.glyph.bottom));
  const span = (t: number) =>
    items.reduce((sum, g) => sum + g.glyph.width(t) + GAP, -GAP);
  const formed = span(1);
  // The camera fits the line as it grows flat, but pulls back at most 30%;
  // past that a long flat strip runs off the edges rather than the word
  // shrinking to nothing.
  function paint(values: number[], stretch: number) {
    const at = ({ from, count }: (typeof items)[number]) =>
      count > 1 ? values.slice(from, from + count) : values[from];
    const widths = items.map((g) => g.glyph.width(at(g)));
    const total = widths.reduce((sum, w) => sum + w + GAP, -GAP);
    // `fill` is the share of the canvas the word may take on its tighter
    // side; without it the word keeps a fixed margin of paper units.
    const fit = (w: number) =>
      fill
        ? Math.min((canvas.width * fill) / w, (canvas.height * fill) / (bottom - top))
        : Math.min(canvas.width / (w + 48), canvas.height / (bottom - top + 75));
    const scale = Math.max(fit(total), fit(formed) * 0.7);
    ctx.resetTransform();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(scale * stretch, scale);
    ctx.translate(-total / 2, -(top + bottom) / 2);
    items.forEach((g, i) => {
      const t = values[g.from],
        w = widths[i];
      ctx.save();
      if (!g.isShape && (s.stretch !== 1 || s.squash !== 1)) {
        ctx.translate(w / 2, EM / 2);
        ctx.scale(1 + (s.stretch - 1) * (1 - t), 1 + (s.squash - 1) * (1 - t));
        ctx.translate(-w / 2, -EM / 2);
      }
      g.glyph.draw(ctx, at(g));
      ctx.restore();
      ctx.translate(w + GAP, 0);
    });
  }
  return (values: number[], progress = 1, fade?: Fade) => {
    const over = progress - Math.min(1, Math.max(0, progress));
    const stretch = 1 + over * 0.5;
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (fade) {
      ctx.globalAlpha = 1 - fade.amount;
      paint(fade.from, stretch);
      ctx.globalAlpha = fade.amount;
    }
    paint(values, stretch);
    ctx.globalAlpha = 1;
  };
}
