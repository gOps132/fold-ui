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
