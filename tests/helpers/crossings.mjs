import { map } from "../../registry/fold-ui/lib/fold-ui/origami/geometry";

// Counts panels that pass through each other, written apart from the engine's own check.
const sub = (a, b) => a.map((v, k) => v - b[k]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** A panel in space, shrunk by 4% so that hinged neighbours do not count. */
function solid({ poly, pose }) {
  const points = poly.map((p) => map(pose, p));
  const c = [0, 1, 2].map((k) => points.reduce((s, p) => s + p[k], 0) / points.length);
  const normal = points.reduce(
    (n, p, i) => {
      const v = cross(sub(p, c), sub(points[(i + 1) % points.length], c));
      return n.map((x, k) => x + v[k]);
    },
    [0, 0, 0],
  );
  const twice = Math.hypot(...normal);
  if (twice < 2e-3) return undefined;
  const n = normal.map((v) => v / twice);
  return {
    points: points.map((p) => p.map((v, k) => c[k] + (v - c[k]) * 0.96)),
    n,
    d: dot(n, c),
    size: Math.sqrt(twice),
  };
}

function meet(a, b) {
  const offA = a.points.map((p) => dot(b.n, p) - b.d);
  const offB = b.points.map((p) => dot(a.n, p) - a.d);
  const least = 0.03 * Math.min(a.size, b.size);
  for (const off of [offA, offB])
    if (Math.min(Math.max(...off), -Math.min(...off)) < least) return false;
  const line = cross(a.n, b.n);
  const reach = (points, off) => {
    const hits = [];
    points.forEach((p, i) => {
      const j = (i + 1) % points.length;
      if (off[i] < 0 === off[j] < 0) return;
      const f = off[i] / (off[i] - off[j]);
      hits.push(dot(line, p) * (1 - f) + dot(line, points[j]) * f);
    });
    return [Math.min(...hits), Math.max(...hits)];
  };
  const [a0, a1] = reach(a.points, offA),
    [b0, b1] = reach(b.points, offB);
  return Math.min(a1, b1) - Math.max(a0, b0) > 1e-6;
}

/** How many pairs of these pieces pass through each other. */
export function crossings(pieces) {
  const solids = pieces.map(solid).filter(Boolean);
  let count = 0;
  for (let i = 1; i < solids.length; i++)
    for (let j = 0; j < i; j++) if (meet(solids[i], solids[j])) count++;
  return count;
}
