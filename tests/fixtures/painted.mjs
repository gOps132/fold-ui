/** A canvas that keeps the paper filled on it, to ask which side lies uppermost at each point. */
import { fakeCanvas } from "./page.mjs";

const inRing = ([x, y], ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
};

export function paintedCanvas() {
  const { canvas, ...rest } = fakeCanvas();
  const plain = canvas.getContext();
  const fills = [];
  let ring = [];
  let style;
  const ctx = new Proxy(plain, {
    get: (target, name) => (...args) => {
      if (name === "beginPath") ring = [];
      if (name === "moveTo" || name === "lineTo") ring.push(args);
      // Paper is filled with one opaque colour. Prints are filled even-odd on the side they lie on.
      if (name === "fill" && !args.length && /^rgb\(/.test(style) && ring.length > 2)
        fills.push({ ring, rgb: style.match(/\d+/g).map(Number) });
      return target[name](...args);
    },
    set: (target, name, value) => {
      if (name === "fillStyle") style = value;
      target[name] = value;
      return true;
    },
  });
  canvas.getContext = () => ctx;
  return { canvas, fills, ...rest };
}

/**
 * The share of the painted area whose uppermost paper passes `is(rgb)`, sampled on a grid over
 * the paint, and where those points lie.
 */
export function uppermost(fills, is, steps = 200) {
  const points = fills.flatMap((f) => f.ring);
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const cell = Math.max(x1 - x0, y1 - y0) / steps;
  let covered = 0;
  const found = [];
  for (let x = x0 + cell / 2; x < x1; x += cell)
    for (let y = y0 + cell / 2; y < y1; y += cell) {
      const top = fills.findLast((f) => inRing([x, y], f.ring));
      if (!top) continue;
      covered++;
      // Where they lie, in hundredths of the figure's box, as in a 100 x 100 drawing.
      if (is(top.rgb)) found.push([((x - x0) / (x1 - x0)) * 100, ((y - y0) / (y1 - y0)) * 100]);
    }
  return { share: found.length / covered, found };
}
