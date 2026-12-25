import { random, route, type Fade, type Scene } from "./engine";
import { flat, hinge, map, type Pose, type Joint, type Point } from "./geometry";
import { cssFont, drawText, fontReady, type FontSpec } from "./glyph";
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
  traceMask,
  type Layout,
} from "./layout";
import { buildMesh, NORM_SIZE, resolveLayers } from "./mesh";
import { rowStrips } from "./rows";
import { createMaterial, faceLight, turnedToViewer, type Affine, type Material } from "./material";
import { paintOrder, screenHeight } from "./paint-order";
import { designed, type StripGlyph } from "./strip";
type Context = CanvasRenderingContext2D;
type Glyph = {
  /** Advance at progress `t`; strips laid out flat are wider than folded. */
  width: (t: number | number[]) => number;
  top: number;
  bottom: number;
  draw: (ctx: Context, t: number | number[]) => void;
};
/** Camera distance in layout units (EM = 100). Smaller is more dramatic. */
const FOCAL = 520;
type Lens = (point: [number, number, number]) => Point;
/** How much larger paper at height `z` looks than paper on the table. */
const magnify = (z: number, focal = FOCAL) => focal / (focal - Math.min(z, focal * 0.8));
/** Perspective about a glyph's centre, so it stays put while panels turn. */
const lens =
  (cx: number, cy: number, focal = FOCAL): Lens =>
  ([x, y, z]) => {
    const k = magnify(z, focal);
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
/** Emoji, and flags spelled with two regional letters. */
const PICTURE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
/** Panels a letter or an emoji may take before its outline is simplified. */
const GLYPH_PANELS = 280;

/** A character as the browser draws it, in the font's own colours if it has any. */
function drawn(char: string, font?: FontSpec): StripGlyph | undefined {
  const drawing = drawText(char, font);
  if (!drawing) return undefined;
  const rows = drawing.coloured && rowStrips(resolveLayers(drawing.layers).regions);
  const strips = rows ? rows.strips : buildMesh(drawing.layers, { maxPanels: GLYPH_PANELS }).strips;
  if (!strips.length) return undefined;
  // The mesh is normalized to its longest side; put it back where it was drawn,
  // so letters keep their sizes, baselines and descenders.
  const points = drawing.layers.flatMap((layer) => layer.rings.flat());
  const [left, top] = [0, 1].map((i) => points.reduce((m, p) => Math.min(m, p[i]), Infinity));
  const [right, bottom] = [0, 1].map((i) => points.reduce((m, p) => Math.max(m, p[i]), -Infinity));
  const k = Math.max(right - left, bottom - top) / NORM_SIZE;
  const back = ([x, y]: Point): Point => [left + x * k, top + y * k];
  return {
    strips: strips.map((strip) => ({
      ...strip,
      panels: strip.panels.map((poly) => poly.map(back)),
      creases: strip.creases.map(([a, b]): [Point, Point] => [back(a), back(b)]),
      print: strip.print?.map((on) =>
        on.map(({ color, rings }) => ({ color, rings: rings.map((r) => r.map(back)) })),
      ),
    })),
    width: drawing.width,
    height: EM,
    ...(drawing.coloured ? { preserveColors: true } : {}),
  };
}

/** One letter, or the strips of a whole word run as one piece of paper. */
function layout(chars: string[], font?: FontSpec) {
  const text = chars.join("\u0000");
  const key = font ? `${JSON.stringify(font)}\u0000${text}` : text;
  let l = shapes.get(text) ?? layouts.get(key);
  if (!l) {
    const glyphs = chars.map((c) =>
      font || PICTURE.test(c)
        ? (drawn(c, font) ?? traced(c))
        : (designed(c, EM) ?? traced(c)),
    );
    l = chars.length > 1 ? planWord(glyphs) : plan(glyphs[0]);
    // Until its file arrives a web font draws as the fallback; do not keep that.
    if (fontReady(font, chars.join(""))) layouts.set(key, l);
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

function folded(chars: string[], s: Scene, material: Material): Glyph {
  const l = layout(chars, s.font);
  const preserveColors = Boolean(l.glyph.preserveColors);
  const ys = l.glyph.strips.flatMap((st) => st.panels.flat().map((p) => p[1]));
  function panel(ctx: Context, piece: Placed, view: Lens, seamWidth: number, unit: number, lift: number) {
    const { poly, pose, odd, matrix } = piece;
    const at = (pt: Point) => {
      const [x, y, z] = map(pose, pt);
      return view([...place(matrix, [x, y]), z]);
    };
    const shape = poly.map(at);
    const facing = turnedToViewer(pose);
    const edgeOn = facing <= 0;
    if (!edgeOn) material.shadow(shape, unit, lift * facing);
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
    const amount = faceLight(s, pose);
    const tint = (c: number) =>
      `rgb(${[16, 8, 0].map((shift) => ((c >> shift) & 255) + amount * 135).join(",")})`;
    const fill = tint(n);
    ctx.fillStyle = fill;
    ctx.fill();
    if (preserveColors && !back)
      for (const { color, rings } of piece.print ?? []) {
        ctx.beginPath();
        for (const ring of rings) {
          ring.forEach((pt, i) => (i ? ctx.lineTo(...at(pt)) : ctx.moveTo(...at(pt))));
          ctx.closePath();
        }
        ctx.fillStyle = tint(parseInt(color.slice(1), 16));
        ctx.fill("evenodd");
      }
    if (piece.tree && seamWidth > 0) {
      ctx.strokeStyle = fill;
      ctx.lineWidth = seamWidth;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    if (!edgeOn) {
      const [px, py] = poly[0];
      const [o, u, v] = [at([px, py]), at([px + 1, py]), at([px, py + 1])];
      const [a, b, c, d] = [u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1]];
      const to: Affine = [a, b, c, d, o[0] - a * px - c * py, o[1] - b * px - d * py];
      material.fibres(shape, to, unit);
      material.rims(shape, unit, lift * facing);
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
      if (s.overlay && shape.length >= 3) {
        line(ctx, [shape[0], shape[2]], s.lineWidth, "#ffffff80");
      }
    }
    ctx.restore();
  }
  return {
    width: (t) => advance(l, t, s),
    top: Math.min(0, ...ys),
    bottom: Math.max(EM, ...ys),
    draw(ctx, t) {
      const view = lens(advance(l, t) / 2, EM / 2);
      const transform = ctx.getTransform();
      const pxScale = Math.hypot(transform.a, transform.b) || 1;
      const seamWidth = 0.7 / pxScale;
      // About one screen pixel, whatever the canvas resolution.
      const unit = Math.max(ctx.canvas.width, ctx.canvas.height) / 760 / pxScale;
      // Flat paper has no folds to catch the light.
      const lift = Math.min(1, Math.max(...[t].flat()) * 4);
      const list = pieces(l, t, s).filter(({ poly }) => area(poly) >= 1e-3);
      const faces = list.map(({ poly, pose, matrix, layer }, i) => {
        const points = poly.map((pt) => map(pose, pt));
        return {
          shape: points.map(([x, y, z]) => view([...place(matrix, [x, y]), z])),
          heights: points.map(([, , z]) => screenHeight(z, magnify(z))),
          layer: layer ?? i,
        };
      });
      // Each strip is a sheet of its own. Held apart along the line of sight they never
      // meet, and look the same, so they are painted whole, one over the other. Only what
      // a strip has tucked behind itself goes first, or it would cover its neighbours.
      const over: number[] = [];
      const paint = (i: number) => panel(ctx, list[i], view, seamWidth, unit, lift);
      for (let from = 0, to; from < list.length; from = to) {
        to = from + 1;
        while (to < list.length && list[to].strip === list[from].strip) to++;
        const ids = Array.from({ length: to - from }, (_, i) => from + i);
        const behind = (i: number) => (list[i].layer ?? 1) <= 0;
        if (list[from].layer !== undefined) ids.sort((i, j) => +behind(j) - +behind(i) || i - j);
        const order = paintOrder(ids.map((i) => faces[i])).map((i) => ids[i]);
        const first = order.findIndex((i) => !behind(i));
        order.slice(0, first).forEach(paint);
        over.push(...order.slice(first));
      }
      over.forEach(paint);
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
  source.font = s.font ? cssFont(source, s.font, 300) : "900 300px Arial, sans-serif";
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
  const amount = (p: Pose) => Math.min(0.8, Math.max(0, 0.12 - faceLight(s, p)));
  return {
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
) {
  const ctx = canvas.getContext("2d")!;
  const material = createMaterial(ctx, s);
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
  const items = groups.map(({ from, letters }) => {
    const key = letters.join("\u0000");
    let item = cache.get(key);
    if (!item) {
      item =
        s.mode === "strip" || shapes.has(letters[0])
          ? folded(letters, s, material)
          : sheet(letters[0], s);
      cache.set(key, item);
    }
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
    const fit = (w: number) =>
      Math.min(canvas.width / (w + 48), canvas.height / (bottom - top + 75));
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
