import type { Scene } from "./engine";
export type Point = [number, number];
export type Joint = [Point, Point];
export type Vector = [number, number, number];
export type Pose = [Vector, Vector, Vector, Vector];
export const flat: Pose = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [0, 0, 0],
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
export function map(pose: Pose, point: Point): Vector {
  const u = pose[0];
  const v = pose[1];
  const o = pose[3];
  const x = point[0];
  const y = point[1];
  return [o[0] + x * u[0] + y * v[0], o[1] + x * u[1] + y * v[1], o[2] + x * u[2] + y * v[2]];
}

/**
 * Rigid 3D rotation of `p` by `theta` radians around the transformed line
 * segment `[a, b]`. Both crease endpoints remain invariant to machine
 * precision (< 1e-13), with an orthonormal 3D frame (no scaling or shear).
 */
export function rotateAboutEdge(p: Pose, [a, b]: Joint, theta: number): Pose {
  if (Math.abs(theta) < 1e-15) return p;
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return p;
  const x = dx / len,
    y = dy / len;
  const rawAxis = add(add([0, 0, 0], p[0], x), p[1], y);
  const alen = Math.hypot(rawAxis[0], rawAxis[1], rawAxis[2]) || 1;
  const axis: Vector = [rawAxis[0] / alen, rawAxis[1] / alen, rawAxis[2] / alen];
  const c = Math.cos(theta),
    s = Math.sin(theta);
  const rotate = (v: Vector) => {
    const dot = axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2];
    return add(add(add([0, 0, 0], v, c), axis, dot * (1 - c)), cross(axis, v), s);
  };
  const u = rotate(p[0]),
    v = rotate(p[1]);
  const anchor = map(p, a);
  return [u, v, cross(u, v), add(add(anchor, u, -a[0]), v, -a[1])];
}

// Rotate the entire remaining chain around the current, already transformed
// hinge. Both endpoints are invariant, including at oblique miter joints.
export function hinge(
  p: Pose,
  joint: Joint,
  t: number,
  index: number,
  scene: Scene,
): Pose {
  const f = Math.min(1, Math.max(0, t));
  if (f === 1) return p;
  const theta =
    (((1 - f * f * (3 - 2 * f)) * scene.angle * Math.PI) / 180) *
    (index % 2 ? 1 : -1);
  return rotateAboutEdge(p, joint, theta);
}

export const ringSignedArea = (ring: Point[]): number => {
  let sum = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
};
