import { random, route, type Fade, type Scene } from "./engine";
import { flat, hinge, type Pose, type Joint, type Point } from "./geometry";
import {
  EM,
  GAP,
  RASTER,
  advance,
  area,
  pieces,
  plan,
  planWord,
  traceMask,
  type Layout,
} from "./layout";
import { designed, type StripGlyph } from "./strip";
type Context = CanvasRenderingContext2D;
type Glyph = {
  /** Advance at progress `t`; strips laid out flat are wider than folded. */
  width: (t: number | number[]) => number;
  top: number;
  bottom: number;
  draw: (ctx: Context, t: number | number[]) => void;
};
function apply(ctx: Context, [u, v, , o]: Pose) {
  ctx.transform(
    u[0] + 0.19 * u[2],
    u[1] - 0.25 * u[2],
    v[0] + 0.19 * v[2],
    v[1] - 0.25 * v[2],
    o[0] + 0.19 * o[2],
    o[1] - 0.25 * o[2],
  );
}
function light(s: Scene, [, , [x, y, z]]: Pose) {
  const a = (s.light * Math.PI) / 180;
  return (
    ((x * Math.cos(a) + y * Math.sin(a)) * 0.55 + 0.14 * Math.abs(z)) *
      s.shading -
    (1 - s.ambient) * 0.6 -
    s.shadow * (1 - Math.abs(z))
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
  let l = layouts.get(key);
  if (!l) {
    const glyphs = chars.map((c) => designed(c, EM) ?? traced(c));
    l = chars.length > 1 ? planWord(glyphs) : plan(glyphs[0]);
    layouts.set(key, l);
  }
  return l;
}

function folded(chars: string[], s: Scene): Glyph {
  const l = layout(chars);
  const seed = random(s.seed);
  const texture = surface(240, 240);
  texture.fillStyle = `rgba(255,255,255,${s.grain})`;
  for (let i = 0; i < 1600; i++)
    texture.fillRect(seed() * 240, seed() * 240, 1, 1);
  const ys = l.glyph.strips.flatMap((st) => st.panels.flat().map((p) => p[1]));
  function panel(ctx: Context, p: Pose, poly: Point[], odd: boolean) {
    if (area(poly) < 1e-3) return;
    ctx.save();
    apply(ctx, p);
    ctx.beginPath();
    poly.forEach((pt, i) => (i ? ctx.lineTo(...pt) : ctx.moveTo(...pt)));
    ctx.closePath();
    const back = p[2][2] < 0 !== odd;
    const n = parseInt((back ? s.back : s.paper).slice(1), 16);
    const amount = light(s, p);
    ctx.fillStyle = `rgb(${[16, 8, 0].map((shift) => ((n >> shift) & 255) + amount * 135).join(",")})`;
    ctx.fill();
    ctx.clip();
    if (s.lines) {
      line(ctx, [poly[0], poly[1]], s.lineWidth * 2, "#ffffff90");
      line(ctx, [poly[2], poly[3]], s.lineWidth * 2, "#ffffff90");
    }
    line(ctx, [poly[3], poly[0]], s.thickness * 2, "#ffffffaa");
    if (s.overlay) line(ctx, [poly[0], poly[2]], s.lineWidth, "#ffffff80");
    if (s.grain) ctx.drawImage(texture.canvas, -15, -15, 120, 120);
    ctx.restore();
  }
  return {
    width: (t) => advance(l, t, s),
    top: Math.min(0, ...ys),
    bottom: Math.max(EM, ...ys),
    draw(ctx, t) {
      for (const { poly, pose, odd, matrix } of pieces(l, t, s)) {
        ctx.save();
        ctx.transform(...matrix);
        panel(ctx, pose, poly, odd);
        ctx.restore();
      }
    },
  };
}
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
    return { width: () => metrics.width / 2.2, top: 0, bottom: EM, draw() {} };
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
    width: () => width * scale,
    top: Math.min(0, (y0 - 350) * scale + 99),
    bottom: Math.max(EM, (y1 - 350) * scale + 99),
    draw(ctx, value) {
      const t = Array.isArray(value) ? value[0] : value;
      ctx.translate(0, (y0 - 350) * scale + 99);
      ctx.scale(scale, scale);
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
            apply(ctx, pose);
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
      glyphs[i - 1].trim()
    )
      last.letters.push(letter);
    else groups.push({ from: i, letters: [letter] });
  });
  const items = groups.map(({ from, letters }) => {
    const key = letters.join("\u0000");
    let item = cache.get(key);
    if (!item) {
      item = s.mode === "strip" ? folded(letters, s) : sheet(letters[0], s);
      cache.set(key, item);
    }
    return { glyph: item, from, count: letters.length };
  });
  const top = Math.min(0, ...items.map((g) => g.glyph.top)),
    bottom = Math.max(EM, ...items.map((g) => g.glyph.bottom));
  // The line is wider while strips lie flat, so the fit follows progress.
  function paint(values: number[], stretch: number) {
    const at = ({ from, count }: (typeof items)[number]) =>
      count > 1 ? values.slice(from, from + count) : values[from];
    const widths = items.map((g) => g.glyph.width(at(g)));
    const total = widths.reduce((sum, w) => sum + w + GAP, -GAP);
    const scale = Math.min(
      canvas.width / (total + 48),
      canvas.height / (bottom - top + 75),
    );
    ctx.resetTransform();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(scale * stretch, scale);
    ctx.translate(-total / 2, -(top + bottom) / 2);
    items.forEach((g, i) => {
      const t = values[g.from],
        w = widths[i];
      ctx.save();
      ctx.translate(w / 2, EM / 2);
      ctx.scale(1 + (s.stretch - 1) * (1 - t), 1 + (s.squash - 1) * (1 - t));
      ctx.translate(-w / 2, -EM / 2);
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
