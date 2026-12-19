import { random, route, type Fade, type Scene } from "./engine";
import { flat, hinge, type Pose, type Joint, type Point } from "./geometry";
import { analyze } from "./skeleton";
import { CAP, UNIT, designed, stripFromRoute, type StripGlyph } from "./strip";
type Context = CanvasRenderingContext2D;
type Glyph = {
  width: number;
  top: number;
  bottom: number;
  draw: (ctx: Context, t: number) => void;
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
// Cap height is 100 units and one strip is 20, as in the designed font.
const EM = 100,
  STRIP = EM / CAP * UNIT;
const shapes = new Map<string, StripGlyph>();
const FONT =
  'system-ui, -apple-system, "Hiragino Sans", "Noto Sans CJK JP", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';

// Skeletonize the glyph from the system font and fold a strip along it. The
// strip keeps the designed width, so the glyph is sized until its strokes
// match it, within limits.
function traced(char: string): StripGlyph {
  const size = 160,
    w = size * 3,
    h = Math.round(size * 1.7),
    baseline = Math.round(size * 1.25);
  const ctx = surface(w, h);
  ctx.font = `700 ${size}px ${FONT}`;
  const advance = Math.min(ctx.measureText(char).width, w - 20);
  ctx.fillText(char, 10, baseline, w - 20);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[i * 4 + 3];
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
  const moved = strips.map((s) => ({
    panels: s.panels.map((poly) => poly.map(([x, y]): Point => [x - x0, y])),
    creases: s.creases.map(
      (j) => j.map(([x, y]) => [x - x0, y]) as Joint,
    ),
  }));
  return { strips: moved, width: Math.max(...xs) - x0, height: EM };
}
function shape(char: string) {
  let g = shapes.get(char);
  if (!g) {
    g = designed(char, EM) ?? traced(char);
    shapes.set(char, g);
  }
  return g;
}
const area = (poly: Point[]) =>
  Math.abs(
    poly.reduce(
      (s, [x, y], i) =>
        s + x * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * y,
      0,
    ),
  ) / 2;

function folded(char: string, s: Scene): Glyph {
  const { strips, width } = shape(char);
  const seed = random(s.seed);
  const texture = surface(240, 240);
  texture.fillStyle = `rgba(255,255,255,${s.grain})`;
  for (let i = 0; i < 1600; i++)
    texture.fillRect(seed() * 240, seed() * 240, 1, 1);
  const ys = strips.flatMap((st) => st.panels.flat().map((p) => p[1]));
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
  // Open from a horizontal panel near the middle, so at progress 0 every
  // glyph is a flat strip lying along the line of text.
  const roots = strips.map(({ panels }) => {
    const mid = (panels.length - 1) / 2;
    let best = Math.floor(mid),
      score = Infinity;
    panels.forEach((poly, i) => {
      const dx = poly[2][0] + poly[3][0] - poly[0][0] - poly[1][0],
        dy = poly[2][1] + poly[3][1] - poly[0][1] - poly[1][1];
      const vertical = Math.abs(dx) > Math.abs(dy) * 2 ? 0 : 1;
      const cost = vertical * panels.length + Math.abs(i - mid);
      if (area(poly) > 1e-3 && cost < score) {
        score = cost;
        best = i;
      }
    });
    return best;
  });
  return {
    width,
    top: ys.length ? Math.min(0, ...ys) : 0,
    bottom: ys.length ? Math.max(EM, ...ys) : EM,
    draw(ctx, t) {
      strips.forEach(({ panels, creases }, k) => {
        const root = roots[k],
          n = panels.length;
        const steps = Math.max(1, root, n - 1 - root);
        panel(ctx, flat, panels[root], false);
        for (const dir of [-1, 1]) {
          let p = flat;
          for (let i = root + dir; i >= 0 && i < n; i += dir) {
            const depth = Math.abs(i - root) - 1;
            p = hinge(
              p,
              creases[dir === 1 ? i - 1 : i],
              t * steps - depth,
              depth,
              s,
            );
            panel(ctx, p, panels[i], depth % 2 === 0);
          }
        }
      });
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
    return { width: metrics.width / 2.2, top: 0, bottom: EM, draw() {} };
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
    width: width * scale,
    top: Math.min(0, (y0 - 350) * scale + 99),
    bottom: Math.max(EM, (y1 - 350) * scale + 99),
    draw(ctx, t) {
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
  const items = glyphs.map((letter) => {
    let item = cache.get(letter);
    if (!item) {
      item = s.mode === "strip" ? folded(letter, s) : sheet(letter, s);
      cache.set(letter, item);
    }
    return item;
  });
  const gap = 12,
    total = items.reduce((sum, g) => sum + g.width + gap, -gap);
  const top = Math.min(0, ...items.map((g) => g.top)),
    bottom = Math.max(EM, ...items.map((g) => g.bottom));
  function paint(values: number[], stretch: number) {
    const scale = Math.min(
      canvas.width / (total + 48),
      canvas.height / (bottom - top + 75),
    );
    ctx.resetTransform();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(scale * stretch, scale);
    ctx.translate(-total / 2, -(top + bottom) / 2);
    items.forEach((g, i) => {
      const t = values[i];
      ctx.save();
      ctx.translate(g.width / 2, EM / 2);
      ctx.scale(1 + (s.stretch - 1) * (1 - t), 1 + (s.squash - 1) * (1 - t));
      ctx.translate(-g.width / 2, -EM / 2);
      g.draw(ctx, t);
      ctx.restore();
      ctx.translate(g.width + gap, 0);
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
