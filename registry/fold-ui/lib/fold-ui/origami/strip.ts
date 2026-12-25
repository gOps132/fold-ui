/*
Strip-folding letters. The encodings in `fontEnc` and the logic of
`parseEncoding` and `foldEncoding` are ported from Erik Demaine's font-strip,
https://github.com/edemaine/font-strip (strip.coffee):

MIT License

Copyright (c) 2017 Erik Demaine

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import type { Joint, Point } from "./geometry";

/**
 * A strip folded flat into a glyph, in glyph space (y down).
 *
 * - Linear strips (letters): `panels[i]` and `panels[i + 1]` meet at `creases[i]`,
 *   so folding `panels[i + 1]` by 180° about `creases[i]` puts it back in line
 *   with `panels[i]`.
 * - Panel trees (Origami SVG): when `parents` is present, `parents[i]` is the
 *   parent panel index (`-1` for root) and `creases[i]` is the exact shared
 *   hinge edge connecting `panels[i]` to `panels[parents[i]]`.
 */
export type Strip = {
  panels: Point[][];
  creases: Joint[];
  parents?: number[];
  colors?: (string | undefined)[];
  /** What is printed on the front of each panel, over its colour. */
  print?: Print[][];
  /** Panels that show once folded; the others turn the strip around behind them. */
  front?: boolean[];
};
/** A patch of colour on a panel, in glyph space. */
export type Print = { color: string; rings: Point[][] };
/** One or more strips plus the glyph's advance width. */
export type StripGlyph = {
  strips: Strip[];
  width: number;
  height: number;
  /** When true, per-panel `colors` override `scene.paper` on the front face. */
  preserveColors?: boolean;
};

// One strip is 2 units wide; capitals are 5 strips tall.
export const UNIT = 2;
export const CAP = 10;

// Demaine's encoding, one character per 2 units of strip: `_` straight, `/`
// and `\` diagonal creases (90° turns), `|` a perpendicular crease (U-turn),
// `#` swaps the meaning of the diagonals, `@` rotates the glyph 90°, and `~`
// marks where a standalone letter starts and ends.
const fontEnc: Record<string, string> = {
  A: "_~/___/_\\_/__|___|/_\\~_",
  B: "_~/___/_\\_/__|__/_\\__#@@~#|____",
  C: "_/___/_\\_|~@@@_/_\\___/_\\_@@@~|_\\_",
  D: "_~/____|/_/___\\__#@@~#|____",
  E: "_/___/__~|@@__\\_/__|__/_\\__~/|/#",
  F: "_/___/__~|@@__\\_/__|__/_\\~\\|\\#__",
  G: "_/___/__~|@@__\\___/_\\_|#@~#_\\_",
  H: "_~/____|__/_\\__|____\\~_",
  I: "_~/____#@@@~#|____/#_",
  J: "_/_|~@_/_\\____@@@~|____\\_",
  K: "_~/____|__/\\\\\\_|_//_\\\\\\~_",
  L: " /|~@|    |    /  #~#/|/",
  M: "_~/___/\\_\\/_/\\___\\~_",
  N: "_~/____|_///\\__|____\\~_",
  O: "_/~@___/_\\___/_\\#@@@~#|/_\\|\\_",
  P: "_~/___/_\\_/_/#@~#_\\___",
  Q: "/|~@/_\\___/_\\___/_//#~#\\\\#",
  R: "_~/___/_\\_/_|////#~_",
  S: "_\\|~@@@\\_\\_/_/_\\_/@~|\\_/_\\_\\_\\_",
  T: "__~/___\\_|___#~#|_/___\\__",
  U: "_/____|~@____/_\\____@@@~|____\\_",
  V: "_/____|~@____//|//____#@@@~#|____/#_",
  W: "_/____|~@____/\\_\\/_/\\____@@@~|____\\_",
  X: "_~///_\\\\_|_///\\\\\\_|_//_\\\\\\~_",
  Y: "__~/_\\\\__|__//|//__#@@@~#|__\\\\_/#__",
  Z: "\\|\\\\ \\\\\\\\/  |~   |\\\\\\\\\\  |/  ~\\|\\#",
  "1": "_\\|\\|~@@|_|\\____|\\\\@~|/\\___\\\\|\\#",
  "2": "_/_/_/_\\__~@@|__/_\\_\\_/__#~#/|/",
  "3": "_\\|\\#~#__\\_/__|__/_\\__@@~|__/___/#_",
  "4": "___~/_\\_\\__|__/_\\__|____\\~_",
  "5": "_\\|\\|~@@|__|\\_\\_\\__|/__#~#|__/_\\_\\_\\_",
  "6": "_/|~@|____|__/_/_\\_/|\\_~/|/#_",
  "7": "___~/___\\__|#~#__/___/#_",
  "8": "_/|~@/|\\_/_/_\\_/_\\_\\_/_@@~|_\\|\\_",
  "9": "___~/_\\_\\_/_\\__#@~#_\\_",
  "0": "_/#~@@@#___/_\\___/_\\#@@@~#|/_\\|\\_",
};

type Crease = { xb: number; xt: number };

function parseEncoding(input: string) {
  let s = input;
  const first = s.indexOf("~"),
    last = s.lastIndexOf("~");
  if (first >= 0)
    s =
      first === last
        ? s.slice(first + 1)
        : s.slice(first + 1, last).replace(/~/g, "");
  let rotate = 0;
  while (s[0] === "@") {
    rotate++;
    s = s.slice(1);
  }
  s = s.replace(/@/g, "").replace(/\|\|/g, "");
  let x = 0,
    flipped = false;
  const creases: Crease[] = [{ xb: 0, xt: 0 }];
  for (const c of s) {
    if (c === " " || c === "_") x += 2;
    else if (c === "!") x += 1;
    else if (c === "|") creases.push({ xb: x, xt: x });
    else if (c === "#") flipped = !flipped;
    else if (c === "/" || c === "\\") {
      creases.push(
        (c === "\\") === flipped ? { xb: x, xt: x + 2 } : { xb: x + 2, xt: x },
      );
      x += 2;
    }
  }
  creases.push({ xb: x, xt: x });
  return { creases, rotate };
}

const reflect = ([x, y]: Point, [a, b]: Joint): Point => {
  const px = -(b[1] - a[1]),
    py = b[0] - a[0];
  const k = (2 * (px * (x - a[0]) + py * (y - a[1]))) / (px * px + py * py);
  return [x - px * k, y - py * k];
};
const edge = ({ xt, xb }: Crease): Joint => [
  [xt, 0],
  [xb, UNIT],
];

// Fold panel i by reflecting it across every earlier interior crease, last
// first, exactly as font-strip's foldStrip does.
function foldEncoding(enc: string): Strip {
  const { creases, rotate } = parseEncoding(enc);
  const turn = (p: Point): Point => {
    for (let r = 0; r < rotate; r++) p = [-p[1], p[0]];
    return p;
  };
  const fold = (p: Point, i: number) => {
    for (let j = i - 1; j >= 1; j--) p = reflect(p, edge(creases[j]));
    return turn(p);
  };
  const panels: Point[][] = [],
    joints: Joint[] = [];
  for (let i = 1; i < creases.length; i++) {
    const [a, b] = edge(creases[i - 1]),
      [c, d] = edge(creases[i]);
    panels.push([a, b, d, c].map((p) => fold(p, i)));
    if (i < creases.length - 1)
      joints.push(edge(creases[i]).map((p) => fold(p, i)) as Joint);
  }
  return { panels, creases: joints };
}

const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const norm = ([x, y]: Point): Point => {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];

/**
 * Fold a strip of width `w` along a centerline. Every turn is a single flat
 * fold whose crease bisects the incoming and outgoing directions, so the strip
 * keeps its width and its corners are the exact miters the paper makes.
 */
export function stripFromRoute(points: Point[], w: number): Strip {
  const pts = points.filter(
    (p, i) => i === 0 || Math.hypot(...sub(p, points[i - 1])) > 1e-6,
  );
  if (pts.length < 2) return { panels: [], creases: [] };
  const dirs = pts.slice(1).map((p, i) => norm(sub(p, pts[i])));
  const cap = (p: Point, d: Point): Joint => [
    [p[0] - (d[1] * w) / 2, p[1] + (d[0] * w) / 2],
    [p[0] + (d[1] * w) / 2, p[1] - (d[0] * w) / 2],
  ];
  const fold = (i: number): Joint => {
    const u = dirs[i - 1],
      v = dirs[i];
    let c = norm([u[0] + v[0], u[1] + v[1]]);
    if (Math.hypot(u[0] + v[0], u[1] + v[1]) < 1e-6) c = [-u[1], u[0]];
    const half = w / 2 / Math.max(Math.abs(cross(u, c)), 1e-3);
    const p = pts[i];
    return [
      [p[0] - c[0] * half, p[1] - c[1] * half],
      [p[0] + c[0] * half, p[1] + c[1] * half],
    ];
  };
  const creases = dirs.slice(1).map((_, i) => fold(i + 1));
  const ends = [
    cap(pts[0], dirs[0]),
    ...creases,
    cap(pts.at(-1)!, dirs.at(-1)!),
  ];
  // Order each edge left then right of the panel's own direction.
  const side = (j: Joint, at: Point, d: Point): Joint =>
    cross(d, sub(j[0], at)) <= cross(d, sub(j[1], at)) ? j : [j[1], j[0]];
  const panels = dirs.map((d, i) => {
    const [a, b] = side(ends[i], pts[i], d),
      [c, e] = side(ends[i + 1], pts[i + 1], d);
    return [a, b, e, c];
  });
  return { panels, creases };
}

// Lowercase routes in strip units, centerlines on odd coordinates: x-height
// runs from y = 4 to the baseline at y = 10, ascenders reach y = 0 and
// descenders y = 14, matching the 5-strip capitals.
const lower: Record<string, Point[][]> = {
  a: [[[1, 5], [5, 5], [5, 9], [1, 9], [1, 7], [5, 7]]],
  b: [[[1, 0], [1, 9], [5, 9], [5, 5], [1, 5]]],
  c: [[[5, 5], [1, 5], [1, 9], [5, 9]]],
  d: [[[5, 0], [5, 9], [1, 9], [1, 5], [5, 5]]],
  e: [[[1, 7], [5, 7], [5, 5], [1, 5], [1, 9], [5, 9]]],
  f: [[[5, 1], [3, 1], [3, 5], [1, 5], [5, 5], [3, 5], [3, 10]]],
  g: [[[5, 9], [1, 9], [1, 5], [5, 5], [5, 13], [1, 13]]],
  h: [[[1, 0], [1, 10], [1, 5], [5, 5], [5, 10]]],
  i: [[[1, 4], [1, 10]], [[1, 0], [1, 2], [1, 0]]],
  j: [[[3, 4], [3, 13], [1, 13]], [[3, 0], [3, 2], [3, 0]]],
  k: [[[1, 0], [1, 10]], [[5, 4], [2, 7], [5, 10]]],
  l: [[[1, 0], [1, 10]]],
  m: [[[1, 10], [1, 5], [5, 5], [5, 10], [5, 5], [9, 5], [9, 10]]],
  n: [[[1, 10], [1, 5], [5, 5], [5, 10]]],
  o: [[[3, 5], [5, 5], [5, 9], [1, 9], [1, 5], [3, 5]]],
  p: [[[1, 14], [1, 5], [5, 5], [5, 9], [1, 9]]],
  q: [[[5, 14], [5, 5], [1, 5], [1, 9], [5, 9]]],
  r: [[[1, 10], [1, 5], [5, 5]]],
  s: [[[5, 5], [1, 5], [5, 9], [1, 9]]],
  t: [[[3, 1], [3, 5], [1, 5], [5, 5], [3, 5], [3, 9], [5, 9]]],
  u: [[[1, 4], [1, 9], [5, 9], [5, 4]]],
  v: [[[1, 4], [1, 7], [4, 10], [7, 7], [7, 4]]],
  w: [[[1, 4], [1, 9], [5, 9], [5, 5], [5, 9], [9, 9], [9, 4]]],
  x: [[[1, 4], [7, 10], [4, 7], [7, 4], [1, 10]]],
  y: [[[1, 4], [1, 9], [5, 9], [5, 4], [5, 13], [1, 13]]],
  z: [[[1, 5], [5, 5], [1, 9], [5, 9]]],
};

function bounds(strips: Strip[]) {
  const all = strips.flatMap((s) => s.panels.flat());
  const xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1]);
  return {
    x0: Math.min(...xs),
    x1: Math.max(...xs),
    y0: Math.min(...ys),
    y1: Math.max(...ys),
  };
}
const transform = (s: Strip, f: (p: Point) => Point): Strip => ({
  panels: s.panels.map((p) => p.map(f)),
  creases: s.creases.map((j) => j.map(f) as Joint),
});

/**
 * Designed glyph for A–Z, a–z and 0–9 in em units (cap height `em`), or
 * undefined. Capitals and digits are Demaine's, sitting on the baseline at
 * y = em; lowercase follows the same strip width and grid.
 */
export function designed(char: string, em: number): StripGlyph | undefined {
  const k = em / CAP;
  if (fontEnc[char]) {
    const strip = foldEncoding(fontEnc[char]);
    const b = bounds([strip]);
    const s = transform(strip, ([x, y]) => [(x - b.x0) * k, (y - b.y0) * k]);
    return { strips: [s], width: (b.x1 - b.x0) * k, height: em };
  }
  if (lower[char]) {
    const strips = lower[char].map((route) =>
      stripFromRoute(
        route.map(([x, y]): Point => [x * k, y * k]),
        UNIT * k,
      ),
    );
    const b = bounds(strips);
    const shift = (p: Point): Point => [p[0] - b.x0, p[1]];
    return {
      strips: strips.map((s) => transform(s, shift)),
      width: b.x1 - b.x0,
      height: em,
    };
  }
}
