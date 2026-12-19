import type { Scene } from "./engine";
export type Point = [number, number];
export type Joint = [Point, Point];
type Vector = [number, number, number];
export type Pose = [Vector, Vector, Vector, Vector];
export const flat: Pose = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [0, 0, 0],
];
const sub = ([a, b]: Point, [x, y]: Point): Point => [a - x, b - y];
const unit = ([x, y]: Point): Point => [
  x / Math.hypot(x, y),
  y / Math.hypot(x, y),
];
const cross = ([x, y, z]: Vector, [a, b, c]: Vector): Vector => [
  y * c - z * b,
  z * a - x * c,
  x * b - y * a,
];
const add = (a: Vector, b: Vector, k: number): Vector => [
  a[0] + k * b[0],
  a[1] + k * b[1],
  a[2] + k * b[2],
];
export const map = ([u, v, , o]: Pose, [x, y]: Point) =>
  add(add(o, u, x), v, y);

// Rotate the entire remaining chain around the current, already transformed
// hinge. Both endpoints are invariant, including at oblique miter joints.
export function hinge(
  p: Pose,
  [a, b]: Joint,
  t: number,
  index: number,
  scene: Scene,
): Pose {
  const f = Math.min(1, Math.max(0, t));
  if (f === 1) return p;
  const theta =
    (((1 - f * f * (3 - 2 * f)) * scene.angle * Math.PI) / 180) *
    (index % 2 ? 1 : -1);
  const [x, y] = unit(sub(b, a));
  const axis = add(add([0, 0, 0], p[0], x), p[1], y);
  const c = Math.cos(theta),
    s = Math.sin(theta);
  const rotate = (v: Vector, dot: number) =>
    add(add(add([0, 0, 0], v, c), axis, dot * (1 - c)), cross(axis, v), s);
  const u = rotate(p[0], x),
    v = rotate(p[1], y);
  return [u, v, cross(u, v), add(add(map(p, a), u, -a[0]), v, -a[1])];
}

// Original centerlines in cap-height units. Shared miter intersections keep
// both sides equidistant from each centerline, including the O seam.
export const paths: Record<string, Point[]> = {
  F: [
    [70, 0],
    [0, 0],
    [0, 40],
    [0, 80],
  ],
  O: [
    [40, 0],
    [60, 0],
    [80, 20],
    [80, 60],
    [60, 80],
    [20, 80],
    [0, 60],
    [0, 20],
    [20, 0],
    [40, 0],
  ],
  L: [
    [0, -10],
    [0, 80],
    [68, 80],
  ],
  D: [
    [0, 40],
    [0, 0],
    [52, 0],
    [76, 24],
    [76, 56],
    [52, 80],
    [0, 80],
    [0, 40],
  ],
};
export function joints(points: Point[], width: number) {
  const result: Joint[] = [];
  const closed = points[0].every((v, i) => v === points.at(-1)![i]);
  function joint([x, y]: Point, [a, b]: Point, [c, d]: Point) {
    const k = width / 2 / (1 + a * c + b * d);
    const dx = -(b + d) * k,
      dy = (a + c) * k;
    result.push([
      [x + dx, y + dy],
      [x - dx, y - dy],
    ]);
  }
  for (let i = 0; i < points.length; i++) {
    const cur = points[i],
      prev = points[i - 1] ?? (closed ? points.at(-2) : null),
      next = points[i + 1] ?? (closed ? points[1] : null);
    const u = prev ? unit(sub(cur, prev)) : unit(sub(next!, cur));
    const v = next ? unit(sub(next, cur)) : u;
    joint(cur, u, v);
    if (next) {
      const count = Math.max(1, Math.round(Math.hypot(...sub(next, cur)) / 32));
      for (let j = 1; j < count; j++)
        joint(
          [
            cur[0] + ((next[0] - cur[0]) * j) / count,
            cur[1] + ((next[1] - cur[1]) * j) / count,
          ],
          v,
          v,
        );
    }
  }
  return result;
}
