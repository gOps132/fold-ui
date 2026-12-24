/**
 * Swaps what the stage shows by folding it. Old and new are drawn as clones on
 * an overlay; the live node stays put underneath. Only transform, opacity and
 * clipping move.
 */

type Rect = [x: number, y: number, w: number, h: number];
type Axis = "x" | "y";

export type Fold =
  | { kind: "turn"; axis: Axis; dir: 1 | -1 }
  | { kind: "book"; from: "left" | "right" | "top" | "bottom" }
  | { kind: "gate"; axis: Axis }
  | { kind: "slats"; axis: Axis; count: number; order: "first" | "center"; zigzag?: boolean }
  | { kind: "tiles"; cols: number; rows: number }
  | { kind: "envelope" }
  | { kind: "crease"; angle: number };

export const FOLD_MS = 760;
/** Cross-fade used instead of any fold under reduced motion. */
export const FADE_MS = 180;

const EASE = "cubic-bezier(.5,.05,.2,1)";

function add(parent: HTMLElement, css: string) {
  const node = document.createElement("div");
  node.style.cssText = css;
  parent.append(node);
  return node;
}

/** cloneNode leaves a canvas blank, so its pixels are copied over. */
function clone(source: HTMLElement) {
  const copy = source.cloneNode(true) as HTMLElement;
  const drawn = copy.querySelectorAll("canvas");
  source.querySelectorAll("canvas").forEach((canvas, i) => {
    if (canvas.width && canvas.height) drawn[i].getContext("2d")?.drawImage(canvas, 0, 0);
  });
  return copy;
}

/** A still picture of the sheet as it looks now, with nothing that could clash with the live one. */
export function snapshot(live: HTMLElement) {
  const copy = clone(live);
  const fields = copy.querySelectorAll("input");
  live.querySelectorAll("input").forEach((field, i) => {
    fields[i].value = field.value;
    fields[i].checked = field.checked;
  });
  [copy, ...copy.querySelectorAll("[id],[name]")].forEach((node) => {
    node.removeAttribute("id");
    node.removeAttribute("name");
  });
  copy.style.opacity = "";
  return copy;
}

const running = new WeakMap<HTMLElement, () => void>();

/** Jump a running fold to its end. */
export const finish = (scene: HTMLElement) => running.get(scene)?.();

export function foldSwap(
  scene: HTMLElement,
  live: HTMLElement,
  old: HTMLElement,
  fold: Fold,
  done?: () => void,
  ms = FOLD_MS,
) {
  finish(scene);
  const W = scene.clientWidth;
  const H = scene.clientHeight;
  const deep = Math.max(700, W * 2.2);
  const top = add(scene, `position:absolute;inset:0;z-index:3;pointer-events:none;perspective:${deep}px`);
  top.dataset.foldOverlay = fold.kind;
  top.inert = true;
  top.setAttribute("aria-hidden", "true");

  const anims: Animation[] = [];
  let frame = 0;
  const end = () => {
    if (running.get(scene) !== end) return;
    running.delete(scene);
    cancelAnimationFrame(frame);
    anims.forEach((a) => a.cancel());
    top.remove();
    live.style.opacity = "";
    done?.();
  };
  running.set(scene, end);
  const settle = () => void Promise.all(anims.map((a) => a.finished)).then(end, () => {});

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const veil = add(top, "position:absolute;inset:0");
    old.style.height = `${H}px`;
    veil.append(old);
    anims.push(veil.animate({ opacity: [1, 0] }, { duration: FADE_MS, fill: "both" }));
    return settle();
  }

  const fresh = snapshot(live);
  const paint = (into: HTMLElement, source: HTMLElement, [x, y]: Rect) => {
    const copy = clone(source);
    copy.style.cssText += `;position:absolute;left:${-x}px;top:${-y}px;width:${W}px;height:${H}px;min-height:0;margin:0`;
    into.append(copy);
  };
  const box = ([x, y, w, h]: Rect) => `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;`;
  const world = add(top, "position:absolute;inset:0;transform-style:preserve-3d");
  const cover = (rect: Rect) => paint(add(world, box(rect) + "overflow:hidden"), old, rect);
  const shade = (into: HTMLElement, keys: number[], timing: KeyframeAnimationOptions) => {
    const layer = add(into, "position:absolute;inset:0;background:rgb(var(--shade))");
    anims.push(layer.animate({ opacity: keys }, timing));
  };

  /** One rigid panel: old paper in front, new paper behind. */
  const flap = (front: Rect, back: Rect, axis: Axis, origin: string, angle: number, delay: number, duration: number) => {
    const turn = axis === "y" ? "rotateY" : "rotateX";
    const timing: KeyframeAnimationOptions = { duration, delay, easing: EASE, fill: "both" };
    const panel = add(world, box(front) + `transform-style:preserve-3d;transform-origin:${origin}`);
    const side = "position:absolute;inset:0;overflow:hidden;backface-visibility:hidden;";
    const a = add(panel, side);
    const b = add(panel, `${side}transform:${turn}(180deg)`);
    paint(a, old, front);
    paint(b, fresh, back);
    shade(a, [0, 0.34], timing);
    shade(b, [0.34, 0], timing);
    anims.push(
      panel.animate({ transform: [`translateZ(.5px) ${turn}(0deg)`, `translateZ(.5px) ${turn}(${angle}deg)`] }, timing),
    );
  };

  const hide = () => {
    live.style.opacity = "0";
  };

  switch (fold.kind) {
    case "turn":
      hide();
      flap([0, 0, W, H], [0, 0, W, H], fold.axis, "center", 180 * fold.dir, 0, ms);
      break;
    case "book": {
      const w = Math.round(W / 2);
      const h = Math.round(H / 2);
      const L: Rect = [0, 0, w, H];
      const R: Rect = [w, 0, W - w, H];
      const T: Rect = [0, 0, W, h];
      const B: Rect = [0, h, W, H - h];
      const [moving, under, axis, origin, angle] = {
        right: [R, L, "y", "left", -180],
        left: [L, R, "y", "right", 180],
        top: [T, B, "x", "bottom", -180],
        bottom: [B, T, "x", "top", 180],
      }[fold.from] as [Rect, Rect, Axis, string, number];
      cover(under);
      flap(moving, under, axis, origin, angle, 0, ms);
      break;
    }
    case "gate": {
      const y = fold.axis === "y";
      const q = (y ? W : H) / 4;
      const at = (i: number): Rect => (y ? [i * q, 0, q, H] : [0, i * q, W, q]);
      cover(at(0));
      cover(at(3));
      flap(at(1), at(0), fold.axis, y ? "left" : "top", y ? -180 : 180, 0, ms * 0.85);
      flap(at(2), at(3), fold.axis, y ? "right" : "bottom", y ? 180 : -180, ms * 0.15, ms * 0.85);
      break;
    }
    case "slats": {
      hide();
      const y = fold.axis === "y";
      const n = fold.count;
      const size = (y ? W : H) / n;
      const mid = (n - 1) / 2;
      for (let i = 0; i < n; i++) {
        const rect: Rect = y ? [i * size, 0, size, H] : [0, i * size, W, size];
        const k = fold.order === "center" ? Math.abs(i - mid) / mid : i / (n - 1);
        const angle = (y ? -180 : 180) * (fold.zigzag && i % 2 ? -1 : 1);
        flap(rect, rect, fold.axis, "center", angle, k * ms * 0.4, ms * 0.6);
      }
      break;
    }
    case "tiles": {
      hide();
      const { cols, rows } = fold;
      const w = W / cols;
      const h = H / rows;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const rect: Rect = [i * w, j * h, w, h];
          const odd = (i + j) % 2;
          const delay = ((i + j) / (cols + rows - 2)) * ms * 0.4;
          flap(rect, rect, odd ? "x" : "y", "center", odd ? 180 : -180, delay, ms * 0.6);
        }
      }
      break;
    }
    case "envelope": {
      // Four points meet in the middle. Each opens until it is edge-on to the eye, so it leaves for real.
      const edge = (half: number) => 90 + (Math.atan(half / deep) * 180) / Math.PI;
      const points = [
        ["0 0,100% 0,50% 50%", "x", "top", edge(H / 2)],
        ["100% 0,100% 100%,50% 50%", "y", "right", edge(W / 2)],
        ["0 100%,100% 100%,50% 50%", "x", "bottom", -edge(H / 2)],
        ["0 0,0 100%,50% 50%", "y", "left", -edge(W / 2)],
      ] as const;
      points.forEach(([shape, axis, origin, angle], i) => {
        const timing: KeyframeAnimationOptions = {
          duration: ms * 0.7,
          delay: i * ms * 0.1,
          easing: "cubic-bezier(.5,.05,.4,1)",
          fill: "both",
        };
        const panel = add(world, `position:absolute;inset:0;transform-origin:${origin};clip-path:polygon(${shape})`);
        paint(panel, old, [0, 0, W, H]);
        shade(panel, [0, 0.3], timing);
        const turn = axis === "y" ? "rotateY" : "rotateX";
        anims.push(panel.animate({ transform: [`${turn}(0deg)`, `${turn}(${angle}deg)`] }, timing));
      });
      break;
    }
    case "crease": {
      // One crease crosses the sheet; what it has passed lies mirrored on top, showing the back.
      const rad = (fold.angle * Math.PI) / 180;
      const n = [Math.cos(rad), Math.sin(rad)];
      const dot = (p: number[]) => p[0] * n[0] + p[1] * n[1];
      const sheet = [[0, 0], [W, 0], [W, H], [0, H]];
      const lo = Math.min(...sheet.map(dot));
      const hi = Math.max(...sheet.map(dot));
      const cut = (poly: number[][], keep: (p: number[]) => number) =>
        poly.flatMap((p, i) => {
          const q = poly[(i + 1) % poly.length];
          const a = keep(p);
          const b = keep(q);
          const out = a >= 0 ? [p] : [];
          if (a >= 0 !== b >= 0) {
            out.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
          }
          return out;
        });
      const rest = add(world, "position:absolute;inset:0");
      paint(rest, old, [0, 0, W, H]);
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      svg.setAttribute("style", `position:absolute;inset:0;width:${W}px;height:${H}px;overflow:hidden`);
      const fills = ["rgb(var(--shade) / .14)", getComputedStyle(live).backgroundColor, "rgb(var(--shade) / .07)"];
      const [cast, back, dim] = fills.map((fill) => {
        const polygon = document.createElementNS(ns, "polygon");
        polygon.setAttribute("style", `fill:${fill}`);
        svg.append(polygon);
        return polygon;
      });
      dim.style.stroke = "rgb(var(--shade) / .35)";
      top.append(svg);
      const list = (poly: number[][], dx = 0, dy = 0, unit = "") =>
        poly.map((p) => `${(p[0] + dx).toFixed(1)}${unit} ${(p[1] + dy).toFixed(1)}${unit}`).join(",");
      const from = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - from) / ms));
        if (t === 1) return end();
        const eased = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
        const d = lo + (hi - lo) * eased;
        rest.style.clipPath = `polygon(${list(cut(sheet, (p) => dot(p) - d), 0, 0, "px")})`;
        const over = cut(sheet, (p) => d - dot(p)).map((p) => {
          const k = 2 * (d - dot(p));
          return [p[0] + k * n[0], p[1] + k * n[1]];
        });
        cast.setAttribute("points", list(over, 5 * n[0], 5 * n[1] + 3));
        back.setAttribute("points", list(over));
        dim.setAttribute("points", list(over));
        frame = requestAnimationFrame(step);
      };
      step(from);
      return;
    }
  }
  settle();
}
