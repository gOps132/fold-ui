import { random, route, type Scene } from "./engine";
import {
  flat,
  hinge,
  joints,
  paths,
  type Pose,
  type Joint,
  type Point,
} from "./geometry";
type Context = CanvasRenderingContext2D;
type Glyph = { width: number; draw: (ctx: Context, t: number) => void };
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
function ribbon(letter: string, s: Scene): Glyph {
  const w = s.stripWidth;
  const points = paths[letter].map(([x, y]): Point => [x, y]);
  if (letter === "L") points[0][1] = -w / 2;
  if (letter === "F") points[3][1] = 80 + w / 2;
  const chain = joints(points, w);
  const arm: Joint[] = [
    [
      [w / 2, 40 + w / 2],
      [w / 2, 40 - w / 2],
    ],
    [
      [34, 40 + w / 2],
      [34, 40 - w / 2],
    ],
    [
      [60, 40 + w / 2],
      [60, 40 - w / 2],
    ],
  ];
  const max = Math.max(...chain.flat().map((p) => p[0]));
  const seed = random(s.seed);
  const texture = surface(240, 240);
  texture.fillStyle = `rgba(255,255,255,${s.grain})`;
  for (let i = 0; i < 1600; i++)
    texture.fillRect(seed() * 240, seed() * 240, 1, 1);
  function segment(ctx: Context, p: Pose, a: Joint, b: Joint) {
    ctx.save();
    apply(ctx, p);
    ctx.beginPath();
    ctx.moveTo(...a[0]);
    ctx.lineTo(...a[1]);
    ctx.lineTo(...b[1]);
    ctx.lineTo(...b[0]);
    ctx.closePath();
    const n = parseInt((p[2][2] < 0 ? s.back : s.paper).slice(1), 16);
    const amount = light(s, p);
    ctx.fillStyle = `rgb(${[16, 8, 0].map((shift) => ((n >> shift) & 255) + amount * 135).join(",")})`;
    ctx.fill();
    ctx.clip();
    if (s.lines) line(ctx, a, s.lineWidth * 2, "#ffffff90");
    line(ctx, [a[0], b[0]], s.thickness * 2, "#ffffffaa");
    if (s.overlay) line(ctx, [a[0], b[1]], s.lineWidth, "#ffffff80");
    if (s.grain) ctx.drawImage(texture.canvas, -15, -15, 120, 120);
    ctx.restore();
  }
  return {
    width: max + w / 2,
    draw(ctx, t) {
      ctx.translate(w / 2, 10);
      const n = chain.length - 1;
      const root =
        letter === "F"
          ? chain.findIndex(([a, b]) => a[1] === 40 && b[1] === 40)
          : Math.floor(n / 2);
      const steps = Math.max(root, n - root - 1);
      segment(ctx, flat, chain[root], chain[root + 1]);
      for (const dir of [-1, 1]) {
        let p = flat;
        for (let i = root + dir; i >= 0 && i < n; i += dir) {
          const k = Math.abs(i - root) - 1;
          p = hinge(p, chain[dir === 1 ? i : i + 1], t * steps - k, k, s);
          segment(ctx, p, chain[i], chain[i + 1]);
        }
      }
      if (letter === "F") {
        let p = flat;
        for (let i = 0; i < 2; i++) {
          p = hinge(p, arm[i], t * steps - steps + 2 - i, i, s);
          segment(ctx, p, arm[i], arm[i + 1]);
        }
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
  if (!bands.length) return { width: metrics.width / 2.2, draw() {} };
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
    draw(ctx, t) {
      ctx.translate(0, (y0 - 350) * scale + 99);
      ctx.scale(scale, scale);
      if (t === 1) {
        ctx.drawImage(front.canvas, 0, 0);
        ctx.globalAlpha = amount(flat);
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
            ctx.globalAlpha = amount(pose);
            ctx.drawImage(shade.canvas, x, y, w, h, x, y, w, h);
            ctx.restore();
          });
        }
      }
    },
  };
}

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
      item =
        s.mode === "strip" && paths[letter]
          ? ribbon(letter, s)
          : sheet(letter, s);
      cache.set(letter, item);
    }
    return item;
  });
  const gap = 12,
    total = items.reduce((sum, g) => sum + g.width + gap, -gap);
  return (values: number[]) => {
    const scale = Math.min(canvas.width / (total + 48), canvas.height / 175);
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(
      (canvas.width - total * scale) / 2,
      (canvas.height - 100 * scale) / 2,
    );
    ctx.scale(scale, scale);
    items.forEach((g, i) => {
      const t = values[i];
      ctx.save();
      ctx.translate(g.width / 2, 50);
      ctx.scale(1 + (s.stretch - 1) * (1 - t), 1 + (s.squash - 1) * (1 - t));
      ctx.translate(-g.width / 2, -50);
      g.draw(ctx, t);
      ctx.restore();
      ctx.translate(g.width + gap, 0);
    });
  };
}
