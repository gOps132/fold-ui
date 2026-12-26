import {
  map,
  rotateAboutEdge,
  type Joint,
  type Point,
  type Pose,
  type Vector,
} from "./geometry";

/**
 * An order for folding a flat figure up that keeps its paper from passing
 * through itself.
 *
 * Folded flat again after every crease, the figure is a stack: panels, and for
 * each overlapping pair which one is on top. Swinging part of it over one
 * crease is safe exactly when nothing lies on the side it swings through, so
 * each step can be decided from flat outlines alone. Neighbouring steps are
 * then overlapped in time as far as a check of the moving paper allows.
 */

/** A panel hinged to the one before it, listed so that parents come first. */
export type Link = {
  panel: number;
  /** Place of the parent in the list; -1 for the root. */
  parent: number;
  crease?: Joint;
  /** Creases between the panel and the root. */
  depth: number;
};
/** Which way each link turns, and when. A link left out stays flat on its parent. */
export type FoldOrder = {
  /** Place in the folding order, first is 0; -1 for a link that stays flat. */
  rank: number[];
  sign: number[];
  steps: number;
  /** Share of the whole fold that one crease takes. */
  span: number;
};

/** Panels smaller than this are not drawn. */
export const SPECK = 1e-3;
/** How finely a motion is sampled when it is checked. */
const FRAMES = 120;
/** Shares of the fold one crease may take, smoothest first. */
const SPANS = [0.7, 0.5, 0.35, 0.25, 0.18, 0.12, 0.08, 0.05, 0.03];
/** Panels are shrunk this much before checking, since neighbours share edges. */
const INSET = 0.04;
/** Paper reaching less than this share of a panel's size through another is only touching. */
const TOUCH = 0.02;

const signedArea = (poly: Point[]) => {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x, y] = poly[i],
      [u, v] = poly[(i + 1) % poly.length];
    sum += x * v - u * y;
  }
  return sum / 2;
};
const middle = (poly: Point[]): Point => {
  let x = 0,
    y = 0;
  for (const p of poly) {
    x += p[0];
    y += p[1];
  }
  return [x / poly.length, y / poly.length];
};
/** Positive on one side of the line through a crease, negative on the other. */
const sideOf = ([a, b]: Joint, p: Point) =>
  (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);

/** The part of a convex outline on one side of a line. */
function half(poly: Point[], line: Joint, side: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length];
    const u = side * sideOf(line, p),
      v = side * sideOf(line, q);
    if (u >= 0) out.push(p);
    if ((u > 0 && v < 0) || (u < 0 && v > 0)) {
      const f = u / (u - v);
      out.push([p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])]);
    }
  }
  return out;
}
function overlaps(a: Point[], b: Point[], least: number) {
  const turn = signedArea(b) < 0 ? -1 : 1;
  let shared = a;
  for (let i = 0; i < b.length && shared.length > 2; i++)
    shared = half(shared, [b[i], b[(i + 1) % b.length]], turn);
  return shared.length > 2 && Math.abs(signedArea(shared)) > least;
}
function mirror([x, y]: Point, [a, b]: Joint): Point {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1);
  return [2 * (a[0] + t * dx) - x, 2 * (a[1] + t * dy) - y];
}
type Bounds = [number, number, number, number];
function bounds(poly: Point[]): Bounds {
  const out: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of poly) {
    out[0] = Math.min(out[0], x);
    out[1] = Math.min(out[1], y);
    out[2] = Math.max(out[2], x);
    out[3] = Math.max(out[3], y);
  }
  return out;
}
const near = (a: Bounds, b: Bounds) =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** Which of two creases to try first, given the one just folded. */
type Preference = (a: number, b: number, last: number) => number;
type Steps = { link: number; sign: number }[];

/** Fold one crease at a time, each only if nothing is in its way, until none can move. */
function foldUp(panels: Point[][], links: Link[], prefer: Preference): Steps {
  const n = links.length;
  // Everything that swings with a link: itself and whatever hangs from it.
  const moving: number[][] = links.map((_, i) => [i]);
  for (let i = n - 1; i > 0; i--) moving[links[i].parent].push(...moving[i]);
  const full = links.map(({ panel }) => Math.abs(signedArea(panels[panel])));
  const flat = links.map(({ panel }) => {
    const c = middle(panels[panel]);
    return panels[panel].map((p): Point => [
      p[0] + INSET * (c[0] - p[0]),
      p[1] + INSET * (c[1] - p[1]),
    ]);
  });
  const boxes = flat.map(bounds);
  const creases = links.map(({ crease }) => crease!);
  const facing = new Array<number>(n).fill(1);
  const childSide = links.map(({ panel, crease }) =>
    crease && sideOf(crease, middle(panels[panel])) < 0 ? -1 : 1,
  );
  /** For each pair, 1 when the first lies above the second, -1 below, 0 not stacked yet. */
  const above = new Int8Array(n * n);

  type Swing = {
    outlines: Map<number, Point[]>;
    stacked: [number, number, number][];
  };
  const swing = (link: number, up: number): Swing | undefined => {
    const crease = creases[link];
    const side = sideOf(crease, middle(flat[link])) < 0 ? -1 : 1;
    const along = new Uint8Array(n);
    for (const i of moving[link]) along[i] = 1;
    const stacked: Swing["stacked"] = [];
    const outlines: Swing["outlines"] = new Map();
    for (const i of moving[link]) {
      const to = flat[i].map((p) => mirror(p, crease));
      outlines.set(i, to);
      if (full[i] < SPECK) continue;
      // Paper reaching back over the crease swings the opposite way.
      const ahead = half(flat[i], crease, side),
        behind = half(flat[i], crease, -side);
      const landing = bounds(to);
      let aheadTo: Point[] | undefined, behindTo: Point[] | undefined;
      for (let j = 0; j < n; j++) {
        if (along[j] || full[j] < SPECK) continue;
        const least = 0.004 * Math.min(full[i], full[j]);
        const order = above[i * n + j] * up;
        if (order && near(boxes[i], boxes[j])) {
          const swept = order < 0 ? ahead : behind;
          if (swept.length > 2 && overlaps(swept, flat[j], least)) return;
        }
        if (!near(landing, boxes[j])) continue;
        aheadTo ??= ahead.map((p) => mirror(p, crease));
        behindTo ??= behind.map((p) => mirror(p, crease));
        const over = aheadTo.length > 2 && overlaps(aheadTo, flat[j], least);
        const under = behindTo.length > 2 && overlaps(behindTo, flat[j], least);
        if (over && under) return;
        if (over) stacked.push([i, j, up]);
        if (under) stacked.push([i, j, -up]);
      }
    }
    return { outlines, stacked };
  };

  const steps: Steps = [];
  const waiting = new Set(links.keys());
  waiting.delete(0);
  let up = 1,
    last = -1;
  search: while (waiting.size) {
    for (const link of [...waiting].sort((a, b) => prefer(a, b, last)))
      for (const way of [up, -up]) {
        const done = swing(link, way);
        if (!done) continue;
        for (const i of moving[link])
          for (const j of moving[link]) above[i * n + j] *= -1;
        for (const [i, j, order] of done.stacked) {
          above[i * n + j] = order;
          above[j * n + i] = -order;
        }
        steps.push({
          link,
          sign: way * facing[links[link].parent] * childSide[link],
        });
        const crease = creases[link];
        for (const i of moving[link]) {
          facing[i] *= -1;
          flat[i] = done.outlines.get(i)!;
          boxes[i] = bounds(flat[i]);
          if (i !== link)
            creases[i] = [
              mirror(creases[i][0], crease),
              mirror(creases[i][1], crease),
            ];
        }
        waiting.delete(link);
        up = way;
        last = link;
        continue search;
      }
    break;
  }
  return steps;
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export type Sheet = {
  corners: Vector[];
  normal: Vector;
  d: number;
  lo: Vector;
  hi: Vector;
  size: number;
};

/** A panel in space, shrunk a little, ready to be compared with others. */
export function sheetOf(poly: Point[], pose: Pose, size: number): Sheet {
  const c = map(pose, middle(poly));
  const lo: Vector = [Infinity, Infinity, Infinity],
    hi: Vector = [-Infinity, -Infinity, -Infinity];
  const corners = poly.map((point) => {
    const p = map(pose, point);
    const q: Vector = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      q[k] = p[k] + INSET * (c[k] - p[k]);
      lo[k] = Math.min(lo[k], q[k]);
      hi[k] = Math.max(hi[k], q[k]);
    }
    return q;
  });
  return { corners, normal: pose[2], d: dot(pose[2], c), lo, hi, size };
}

/** Whether two flat convex panels pass through each other, rather than touch. */
export function pierces(a: Sheet, b: Sheet) {
  for (let k = 0; k < 3; k++)
    if (a.lo[k] > b.hi[k] || b.lo[k] > a.hi[k]) return false;
  const least = TOUCH * Math.min(a.size, b.size);
  const cut = (of: Sheet, by: Sheet) => {
    const off = of.corners.map((p) => dot(by.normal, p) - by.d);
    return Math.min(Math.max(...off), -Math.min(...off)) < least
      ? undefined
      : off;
  };
  const offA = cut(a, b);
  if (!offA) return false;
  const offB = cut(b, a);
  if (!offB) return false;
  // Both cross the other's plane; they meet if their cuts overlap along the shared line.
  const [p, q] = [a.normal, b.normal];
  const line: Vector = [
    p[1] * q[2] - p[2] * q[1],
    p[2] * q[0] - p[0] * q[2],
    p[0] * q[1] - p[1] * q[0],
  ];
  const reach = ({ corners }: Sheet, off: number[]) => {
    let from = Infinity,
      to = -Infinity;
    for (let i = 0; i < corners.length; i++) {
      const j = (i + 1) % corners.length;
      if (off[i] < 0 === off[j] < 0) continue;
      const f = off[i] / (off[i] - off[j]);
      const at = dot(line, corners[i]) * (1 - f) + dot(line, corners[j]) * f;
      from = Math.min(from, at);
      to = Math.max(to, at);
    }
    return [from, to];
  };
  const [a0, a1] = reach(a, offA),
    [b0, b1] = reach(b, offB);
  return Math.min(a1, b1) - Math.max(a0, b0) > 1e-6;
}

// Early, middle and late frames first, so a bad motion is turned down quickly.
const SAMPLES = Array.from(
  { length: FRAMES - 1 },
  (_, i) => (((i + 1) * 17) % FRAMES) / FRAMES,
);

/** Whether the paper stays clear of itself through a whole motion. */
function clear(
  panels: Point[][],
  links: Link[],
  posesAt: (t: number) => Pose[],
) {
  const shown = links.flatMap(({ panel }, i) => {
    const size = Math.sqrt(2 * Math.abs(signedArea(panels[panel])));
    return size * size > 2 * SPECK ? [{ i, poly: panels[panel], size }] : [];
  });
  return SAMPLES.every((t) => {
    const poses = posesAt(t);
    const sheets = shown.map(({ i, poly, size }) =>
      sheetOf(poly, poses[i], size),
    );
    for (let i = 1; i < sheets.length; i++)
      for (let j = 0; j < i; j++)
        if (pierces(sheets[i], sheets[j])) return false;
    return true;
  });
}

/** How far open a link is at progress `t`: 0 folded over, 1 flat with its parent. */
export function openness(
  { rank, steps, span }: FoldOrder,
  link: number,
  t: number,
) {
  if (rank[link] < 0) return 1;
  const start = steps > 1 ? (rank[link] / (steps - 1)) * (1 - span) : 0;
  return 1 - (1 - t - start) / (steps > 1 ? span : 1);
}

const ease = (f: number) => f * f * (3 - 2 * f);
const unit = (f: number) => Math.min(1, Math.max(0, f));

/** Every link's pose when the figure folds in `order`. */
function orderedPoses(links: Link[], order: FoldOrder, t: number) {
  const poses: Pose[] = [];
  links.forEach(({ parent, crease }, i) => {
    poses[i] = crease
      ? rotateAboutEdge(
          poses[parent],
          crease,
          (1 - ease(unit(openness(order, i, t)))) * Math.PI * order.sign[i],
        )
      : ([
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
          [0, 0, 0],
        ] as Pose);
  });
  return poses;
}

/**
 * Folds from the root outwards, every panel over the front or round the back. What is still
 * open is one straight ribbon, and it only ever swings through the side where nothing lies.
 */
function rolledUp(
  panels: Point[][],
  links: Link[],
  front: boolean[],
): FoldOrder {
  const steps = Math.max(1, ...links.map(({ depth }) => depth));
  return {
    rank: links.map(({ depth }) => depth - 1),
    sign: links.map(({ panel, crease }, i) => {
      if (!crease) return 1;
      const half = rotateAboutEdge(
        [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
          [0, 0, 0],
        ],
        crease,
        Math.PI / 2,
      );
      return map(half, middle(panels[panel]))[2] > 0 === front[i] ? 1 : -1;
    }),
    steps,
    span: 1 / steps,
  };
}

/** The same order with as much overlap in time as the paper has room for. */
function smoothest(
  panels: Point[][],
  links: Link[],
  orders: FoldOrder[],
): FoldOrder {
  for (const span of SPANS) {
    if (span * orders[0].steps <= 1) break;
    for (const order of orders) {
      const smooth = { ...order, span };
      if (clear(panels, links, (t) => orderedPoses(links, smooth, t)))
        return smooth;
    }
  }
  return orders[0];
}

/**
 * The order to fold a figure in, or undefined when the usual one, given by
 * `usual`, already keeps the paper clear of itself. The same creases always
 * give the same order. With `front`, the panels that show are laid on top and
 * the others behind.
 */
export function foldOrder(
  panels: Point[][],
  links: Link[],
  usual: (t: number) => Pose[],
  front?: boolean[],
): FoldOrder | undefined {
  if (front) return smoothest(panels, links, [rolledUp(panels, links, front)]);
  if (links.length < 3 || clear(panels, links, usual)) return undefined;
  const depth = (i: number) => links[i].depth;
  const above = (i: number) => (i < 0 ? -1 : links[i].parent);
  const preferences: Preference[] = [
    // From the middle out, following one branch at a time.
    (a, b, last) =>
      +(above(b) === last) - +(above(a) === last) ||
      depth(a) - depth(b) ||
      a - b,
    // From the middle out, and from the tips in.
    (a, b) => depth(a) - depth(b) || a - b,
    (a, b) => depth(b) - depth(a) || a - b,
    // From the tips in, following one branch at a time.
    (a, b, last) =>
      +(above(last) === b) - +(above(last) === a) ||
      depth(b) - depth(a) ||
      a - b,
  ];
  const found = preferences.map((prefer) => foldUp(panels, links, prefer));
  const most = Math.max(...found.map((steps) => steps.length));
  if (!most) return undefined;
  const orders = found
    .filter((steps) => steps.length === most)
    .map((steps): FoldOrder => {
      const rank = new Array<number>(links.length).fill(-1),
        sign = new Array<number>(links.length).fill(1);
      steps.forEach((step, k) => {
        rank[step.link] = k;
        sign[step.link] = step.sign;
      });
      return { rank, sign, steps: most, span: 1 / most };
    });
  return smoothest(panels, links, orders);
}
