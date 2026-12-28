/** Swaps what a sheet shows by folding it. Old and new are drawn as clones; the live node stays put. */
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

const EASE = "cubic-bezier(.5,.05,.2,1)";
const el = (parent: HTMLElement, css: string) => {
  const node = document.createElement("div");
  node.style.cssText = css;
  parent.append(node);
  return node;
};

export function snapshot(live: HTMLElement) {
  const copy = live.cloneNode(true) as HTMLElement;
  const drawn = copy.querySelectorAll("canvas");
  live.querySelectorAll("canvas").forEach((c, i) => {
    if (c.width && c.height) drawn[i]?.getContext("2d")?.drawImage(c, 0, 0);
  });
  const fields = copy.querySelectorAll("input");
  live.querySelectorAll("input").forEach((f, i) => {
    const field = fields[i];
    if (!field) return;
    field.value = f.value;
    field.checked = f.checked;
  });
  [copy, ...copy.querySelectorAll("[id],[name]")].forEach((n) => { n.removeAttribute("id"); n.removeAttribute("name"); });
  copy.style.opacity = "";
  return copy;
}
function again(copy: HTMLElement) {
  const next = copy.cloneNode(true) as HTMLElement;
  const to = next.querySelectorAll("canvas");
  copy.querySelectorAll("canvas").forEach((c, i) => { if (c.width && c.height) to[i]?.getContext("2d")?.drawImage(c, 0, 0); });
  return next;
}

const running = new WeakMap<HTMLElement, () => void>();
/** Jump a running fold to its end. */
export const finish = (scene: HTMLElement) => running.get(scene)?.();

export function foldSwap(scene: HTMLElement, live: HTMLElement, old: HTMLElement, fold: Fold, ms = 720, done?: () => void) {
  finish(scene);
  const W = scene.clientWidth, H = scene.clientHeight;
  const deep = Math.max(700, W * 2.2);
  const top = el(scene, `position:absolute;inset:0;z-index:3;pointer-events:none;perspective:${deep}px`);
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
    const veil = el(top, "position:absolute;inset:0");
    veil.append(old);
    old.style.height = `${H}px`;
    anims.push(veil.animate({ opacity: [1, 0] }, { duration: 180, fill: "both" }));
    return settle();
  }

  const fresh = snapshot(live);
  const paint = (into: HTMLElement, src: HTMLElement, [x, y]: Rect) => {
    const c = again(src);
    c.style.cssText += `;position:absolute;left:${-x}px;top:${-y}px;width:${W}px;height:${H}px;min-height:0;margin:0`;
    into.append(c);
  };
  const box = ([x, y, w, h]: Rect) => `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;`;
  const world = el(top, "position:absolute;inset:0;transform-style:preserve-3d");
  const cover = (r: Rect) => paint(el(world, box(r) + "overflow:hidden"), old, r);
  const shade = (into: HTMLElement, keys: number[], timing: KeyframeAnimationOptions) => {
    const s = el(into, "position:absolute;inset:0;background:rgb(var(--fold-shade))");
    anims.push(s.animate({ opacity: keys }, timing));
  };
  /** One rigid panel: old paper in front, new paper behind. */
  const flap = (front: Rect, back: Rect, axis: Axis, origin: string, angle: number, delay: number, dur: number) => {
    const turn = axis === "y" ? "rotateY" : "rotateX";
    const timing: KeyframeAnimationOptions = { duration: dur, delay, easing: EASE, fill: "both" };
    const f = el(world, box(front) + `transform-style:preserve-3d;transform-origin:${origin}`);
    const side = "position:absolute;inset:0;overflow:hidden;backface-visibility:hidden;";
    const a = el(f, side), b = el(f, side + `transform:${turn}(180deg)`);
    paint(a, old, front);
    paint(b, fresh, back);
    shade(a, [0, 0.34], timing);
    shade(b, [0.34, 0], timing);
    anims.push(f.animate({ transform: [`translateZ(.5px) ${turn}(0deg)`, `translateZ(.5px) ${turn}(${angle}deg)`] }, timing));
  };

  const hide = () => { live.style.opacity = "0"; };
  switch (fold.kind) {
    case "turn":
      hide();
      flap([0, 0, W, H], [0, 0, W, H], fold.axis, "center", 180 * fold.dir, 0, ms);
      break;
    case "book": {
      const [w, h] = [Math.round(W / 2), Math.round(H / 2)];
      const L: Rect = [0, 0, w, H], R: Rect = [w, 0, W - w, H], T: Rect = [0, 0, W, h], B: Rect = [0, h, W, H - h];
      const [a, b, axis, origin, angle] = {
        right: [R, L, "y", "left", -180] as const, left: [L, R, "y", "right", 180] as const,
        top: [T, B, "x", "bottom", -180] as const, bottom: [B, T, "x", "top", 180] as const,
      }[fold.from];
      cover(b);
      flap(a, b, axis, origin, angle, 0, ms);
      break;
    }
    case "gate": {
      const y = fold.axis === "y", size = y ? W : H, q = size / 4;
      const at = (i: number): Rect => (y ? [i * q, 0, q, H] : [0, i * q, W, q]);
      cover(at(0)); cover(at(3));
      flap(at(1), at(0), fold.axis, y ? "left" : "top", y ? -180 : 180, 0, ms * 0.85);
      flap(at(2), at(3), fold.axis, y ? "right" : "bottom", y ? 180 : -180, ms * 0.15, ms * 0.85);
      break;
    }
    case "slats": {
      hide();
      const y = fold.axis === "y", n = fold.count, s = (y ? W : H) / n, mid = (n - 1) / 2;
      for (let i = 0; i < n; i++) {
        const r: Rect = y ? [i * s, 0, s, H] : [0, i * s, W, s];
        const k = fold.order === "center" ? Math.abs(i - mid) / mid : i / (n - 1);
        flap(r, r, fold.axis, "center", (y ? -180 : 180) * (fold.zigzag && i % 2 ? -1 : 1), k * ms * 0.45, ms * 0.6);
      }
      break;
    }
    case "tiles": {
      hide();
      const { cols, rows } = fold, w = W / cols, h = H / rows;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const r: Rect = [i * w, j * h, w, h];
        flap(r, r, (i + j) % 2 ? "x" : "y", "center", (i + j) % 2 ? 180 : -180, ((i + j) / (cols + rows - 2)) * ms * 0.5, ms * 0.6);
      }
      break;
    }
    case "envelope": {
      // Four points meet in the middle. Each opens until it is edge-on to the eye, so it leaves for real.
      const edge = (half: number) => 90 + (Math.atan(half / deep) * 180) / Math.PI;
      const points = [
        ["0 0,100% 0,50% 50%", "x", "top", edge(H / 2)], ["100% 0,100% 100%,50% 50%", "y", "right", edge(W / 2)],
        ["0 100%,100% 100%,50% 50%", "x", "bottom", -edge(H / 2)], ["0 0,0 100%,50% 50%", "y", "left", -edge(W / 2)],
      ] as const;
      points.forEach(([poly, axis, origin, angle], i) => {
        const timing: KeyframeAnimationOptions = { duration: ms * 0.7, delay: i * ms * 0.1, easing: "cubic-bezier(.5,.05,.4,1)", fill: "both" };
        const f = el(world, `position:absolute;inset:0;transform-origin:${origin};clip-path:polygon(${poly})`);
        paint(f, old, [0, 0, W, H]);
        shade(f, [0, 0.3], timing);
        const turn = axis === "y" ? "rotateY" : "rotateX";
        anims.push(f.animate({ transform: [`${turn}(0deg)`, `${turn}(${angle}deg)`] }, timing));
      });
      break;
    }
    case "crease": {
      // One crease crosses the sheet; what it has passed lies mirrored on top, showing the back.
      type Point = [number, number];
      const n: Point = [Math.cos((fold.angle * Math.PI) / 180), Math.sin((fold.angle * Math.PI) / 180)];
      const dot = (p: Point) => p[0] * n[0] + p[1] * n[1];
      const sheet: Point[] = [[0, 0], [W, 0], [W, H], [0, H]];
      const lo = Math.min(...sheet.map(dot)), hi = Math.max(...sheet.map(dot));
      const cut = (poly: Point[], keep: (p: Point) => number): Point[] =>
        poly.flatMap((p, i) => {
          const q = poly[(i + 1) % poly.length];
          if (!q) return [];
          const a = keep(p), b = keep(q), out: Point[] = a >= 0 ? [p] : [];
          if (a >= 0 !== b >= 0) out.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
          return out;
        });
      const rest = el(world, "position:absolute;inset:0");
      paint(rest, old, [0, 0, W, H]);
      const tint = getComputedStyle(live).backgroundColor;
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      svg.setAttribute("style", `position:absolute;inset:0;width:${W}px;height:${H}px;overflow:hidden`);
      const makePoly = (fill: string) => {
        const p = document.createElementNS(ns, "polygon");
        p.setAttribute("style", `fill:${fill}`);
        svg.append(p);
        return p;
      };
      const cast = makePoly("rgb(var(--fold-shade) / .14)");
      const back = makePoly(tint);
      const dim = makePoly("rgb(var(--fold-shade) / .07)");
      dim.style.stroke = "rgb(var(--fold-shade) / .35)";
      top.append(svg);
      const str = (poly: Point[], dx = 0, dy = 0, unit = "") => poly.map((p) => `${(p[0] + dx).toFixed(1)}${unit} ${(p[1] + dy).toFixed(1)}${unit}`).join(",");
      const from = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - from) / ms));
        const e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
        const d = lo + (hi - lo) * e;
        if (t === 1) return end();
        rest.style.clipPath = `polygon(${str(cut(sheet, (p) => dot(p) - d), 0, 0, "px")})`;
        const over = cut(sheet, (p) => d - dot(p)).map((p): Point => { const k = 2 * (d - dot(p)); return [p[0] + k * n[0], p[1] + k * n[1]]; });
        cast.setAttribute("points", str(over, 5 * n[0], 5 * n[1] + 3));
        back.setAttribute("points", str(over));
        dim.setAttribute("points", str(over));
        frame = requestAnimationFrame(step);
      };
      step(from);
      return;
    }
  }
  settle();
}
