/**
 * Folding on a table. The folds themselves are the ones the solver made; what changes is how the
 * paper as a whole is held. At every moment it is leaned so that it lies as low as it can, then
 * set down so that its lowest point touches the table (z = 0) and nothing goes below. A lean moves
 * all the paper as one body, so paper that does not pass through paper in the air does not here.
 */
import { answer } from "./answers";
import { map, type Pose } from "./geometry";
import type { EvaluatedFrame } from "./program";

/** What the paper is folded on: nothing, or a flat table it lies on and never passes through. */
export type Surface = "none" | "table";

type Vector = Pose[number];
/** Rows of a rotation matrix. */
type Turn = [Vector, Vector, Vector];
/** [w, x, y, z] */
type Quaternion = [number, number, number, number];

/** Moments of the fold at which the lean is worked out. */
const MOMENTS = 64;
/** Leans to choose from at each, spread evenly over the sphere: about 6 degrees apart. */
const LEANS = 1000;
/** The furthest the lean may move from one moment to the next, as a cosine. */
const REACH = Math.cos((26 * Math.PI) / 180);
/** Height the paper may gain to save a turn of one radian in one moment. */
const HASTE = 40;
/** Steps the finished path is stored in, and how widely it is smoothed. */
const STORED = 256;
const SMOOTHING = 7;

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const apply = (r: Turn, v: Vector): Vector => [dot(r[0], v), dot(r[1], v), dot(r[2], v)];
const unit = <V extends number[]>(v: V): V => {
  const size = Math.hypot(...v) || 1;
  return v.map((x) => x / size) as V;
};
const times = ([a, b, c, d]: Quaternion, [e, f, g, h]: Quaternion): Quaternion => [
  a * e - b * f - c * g - d * h,
  a * f + b * e + c * h - d * g,
  a * g - b * h + c * e + d * f,
  a * h + b * g - c * f + d * e,
];
const back = ([w, x, y, z]: Quaternion): Quaternion => [w, -x, -y, -z];
const spinBy = (angle: number): Quaternion => [Math.cos(angle / 2), 0, 0, Math.sin(angle / 2)];
const matrix = ([w, x, y, z]: Quaternion): Turn => [
  [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
  [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
  [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
];
/** The shortest turn that takes one direction to another, a little apart. */
const between = (a: Vector, b: Vector): Quaternion =>
  unit([1 + dot(a, b), a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);

const UP: Vector = [0, 0, 1];
const DOWN: Vector = [0, 0, -1];

let sphere: Vector[] | undefined;
/** How many leans a path holds, and how many there are to choose from. */
export const PATH_LENGTH = MOMENTS + 1;
export const LEAN_COUNT = LEANS + 2;

/**
 * The leans to choose from, both flat ones included. A path through them is kept as their numbers,
 * in saved folds too: changing which leans there are, their order, or how many a path holds
 * (`MOMENTS`) requires a new `SAVED_FOLD_FORMAT`.
 */
function directions() {
  if (sphere) return sphere;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const leans: Vector[] = [UP, DOWN];
  for (let i = 0; i < LEANS; i++) {
    const z = 1 - (2 * i + 1) / LEANS;
    const r = Math.sqrt(1 - z * z);
    leans.push([r * Math.cos(golden * i), r * Math.sin(golden * i), z]);
  }
  return (sphere = leans);
}

let neighbours: { to: number; cost: number }[][] | undefined;
/** The cost of going from each lean to the ones next to it. Only the search needs it. */
const near = () =>
  (neighbours ??= directions().map((a) =>
    directions().flatMap((b, to) => {
      const c = dot(a, b);
      return c < REACH ? [] : [{ to, cost: HASTE * Math.acos(Math.min(1, c)) ** 2 }];
    }),
  ));

const cornersOf = (frame: EvaluatedFrame): Vector[] =>
  frame.panels.flatMap((panel) => panel.poly.map((p) => map(panel.pose, p)));

/** How high the paper reaches above its lowest point when `up` is what points away from the table. */
function heights(corners: Vector[], leans: Vector[]): Float64Array {
  const flatCorners = new Float64Array(corners.flat());
  return Float64Array.from(leans, ([a, b, c]) => {
    let [low, high] = [Infinity, -Infinity];
    for (let i = 0; i < flatCorners.length; i += 3) {
      const h = flatCorners[i] * a + flatCorners[i + 1] * b + flatCorners[i + 2] * c;
      if (h < low) low = h;
      if (h > high) high = h;
    }
    return high - low;
  });
}

/** The way through the leans, from `first` to flat, that keeps the paper low without hurrying. */
function lowestPath(moments: Vector[][], first: Vector): number[] {
  const leans = directions();
  let cost = new Float64Array(leans.length).fill(Infinity);
  cost[leans.indexOf(first)] = 0;
  const from: Int32Array[] = [];
  for (const corners of moments.slice(1)) {
    const high = heights(corners, leans);
    const next = new Float64Array(leans.length).fill(Infinity);
    const came = new Int32Array(leans.length).fill(-1);
    near().forEach((links, i) => {
      if (cost[i] === Infinity) return;
      for (const link of links) {
        const total = cost[i] + link.cost;
        if (total < next[link.to]) {
          next[link.to] = total;
          came[link.to] = i;
        }
      }
    });
    for (let i = 0; i < next.length; i++) next[i] += high[i];
    cost = next;
    from.push(came);
  }
  const path: number[] = [];
  let at = leans.indexOf(UP);
  for (let k = from.length; k >= 0; k--) {
    path[k] = at;
    if (k) at = from[k - 1][at];
  }
  return path;
}

/** The path with its corners rounded off. It still starts and ends where it did. */
function smoothed(path: Vector[]): Vector[] {
  const last = path.length - 1;
  const fine = Array.from({ length: STORED + 1 }, (_, i): Vector => {
    const at = (i / STORED) * last;
    const k = Math.min(last - 1, Math.floor(at));
    return unit(path[k].map((v, c) => v + (path[k + 1][c] - v) * (at - k)) as Vector);
  });
  const reach = SMOOTHING * 3;
  const weights = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-(((i - reach) / SMOOTHING) ** 2) / 2));
  // Holding still past either end keeps both ends in place and lets the paper set off and land gently.
  const ease = (i: number) => Math.min(1, i / reach, (STORED - i) / reach);
  return fine.map((_, i) => {
    const sum: Vector = [0, 0, 0];
    weights.forEach((w, j) => {
      const v = fine[Math.min(STORED, Math.max(0, i + Math.round((j - reach) * ease(i))))];
      for (let c = 0; c < 3; c++) sum[c] += w * v[c];
    });
    return unit(sum);
  });
}

/** The path of least height through one fold, as the sheet first lies. This is the slow part. */
function searched(frameAt: (t: number) => EvaluatedFrame, first: Quaternion) {
  const start = matrix(first)[2];
  const moments = Array.from({ length: MOMENTS + 1 }, (_, k) => cornersOf(frameAt(k / MOMENTS)));
  return lowestPath(moments, start[2] < 0 ? DOWN : UP);
}

/** How the sheet is held at every stored moment of a fold. */
function holdsFor(leans: readonly number[], first: Quaternion): Quaternion[] {
  const path = smoothed(leans.map((i) => directions()[i]));

  // Lean without spinning, back from the finished figure, which lies as folded.
  const holds: Quaternion[] = [];
  holds[STORED] = [1, 0, 0, 0];
  for (let i = STORED - 1; i >= 0; i--)
    holds[i] = unit(times(holds[i + 1], between(path[i], path[i + 1])));
  // The sheet has to start square on, so what is left over is a slow spin on the table.
  const [w, , , z] = times(first, back(holds[0]));
  const spin = 2 * Math.atan2(z, w);
  const short = spin - 2 * Math.PI * Math.round(spin / (2 * Math.PI));
  holds.forEach((hold, i) => {
    const u = i / STORED;
    holds[i] = times(spinBy(short * (1 - u * u * (3 - 2 * u))), hold);
  });
  return holds;
}

/**
 * How to hold a sheet on the table through one fold. `frameAt` gives the paper as folded in the
 * air, front side up at 0. `first` is how it lies at the start: as given, or turned face down.
 * `fold` is plain data that no other fold shares. `leans` is a path already searched for, as a
 * saved fold keeps it; what comes back says which path it used.
 */
export function holdOnTable(
  frameAt: (t: number) => EvaluatedFrame,
  first: Quaternion = [1, 0, 0, 0],
  fold?: unknown,
  leans?: readonly number[],
) {
  const search = () => searched(frameAt, first);
  const path = leans ?? (fold === undefined ? search() : answer(["table", fold, first], search));
  const holds = holdsFor(path, first);

  const holdAt = (t: number): Turn => {
    const at = Math.min(1, Math.max(0, t)) * STORED;
    const k = Math.min(STORED - 1, Math.floor(at));
    const [a, b] = [holds[k], holds[k + 1]];
    const same = a.reduce((sum, v, c) => sum + v * b[c], 0) < 0 ? -1 : 1;
    return matrix(unit(a.map((v, c) => v + (same * b[c] - v) * (at - k)) as Quaternion));
  };

  /** The same paper, leaned and set down on the table, over the place it was folded at. */
  const held = (frame: EvaluatedFrame, t: number): EvaluatedFrame => {
    const hold = holdAt(t);
    const box = (corners: Vector[]) => [0, 1, 2].map((c) => {
      let [low, high] = [Infinity, -Infinity];
      for (const p of corners) {
        if (p[c] < low) low = p[c];
        if (p[c] > high) high = p[c];
      }
      return { low, middle: (low + high) / 2 };
    });
    const corners = cornersOf(frame);
    const was = box(corners);
    const now = box(corners.map((p) => apply(hold, p)));
    const [dx, dy] = [was[0].middle - now[0].middle, was[1].middle - now[1].middle];
    return {
      ...frame,
      panels: frame.panels.map((panel) => {
        const [r, d, n, o] = panel.pose;
        const [x, y, z] = apply(hold, o);
        const normal = apply(hold, n);
        return {
          ...panel,
          pose: [apply(hold, r), apply(hold, d), normal, [x + dx, y + dy, z - now[2].low]],
          // Seen from its other side, a pile is the other way up. When `stack` moves with the pose, layer stays put.
          layer: panel.stack ? panel.layer : n[2] < 0 === normal[2] < 0 ? panel.layer : -panel.layer,
        };
      }),
    };
  };
  return Object.assign(held, { leans: path });
}

/** The half turn that lays a sheet face down onto its own outline. */
export const faceDown = (across: boolean): Quaternion => (across ? [0, 1, 0, 0] : [0, 0, 1, 0]);
