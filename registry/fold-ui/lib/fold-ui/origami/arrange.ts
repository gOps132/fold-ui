import type { Scene } from "./engine";
import type { Joint, Pose, Point } from "./geometry";
import type { Print } from "./strip";

/**
 * Where each panel starts, when it moves and how far it may stray.
 *
 * Every panel travels from a start state (set by `scene.start`) to its place
 * in the folded glyph. A start state is a rigid turn in 3D (a flip shows the
 * other face), a turn on the page, a scale and a centre. The panel's centre
 * moves in a straight line between two points that both lie inside the
 * envelope, so a panel never crosses the canvas; the envelope is a hard clamp
 * on top of that.
 */
type Vec = [number, number, number];
/** The columns of a rotation: where it takes the x, y and z axes. */
export type Rot = [Vec, Vec, Vec];
export type Start = { center: Point; turn: number; scale: number; rot: Rot };
/** A panel as the layout knows it, with the start the flat strip gives it. */
export type Seed = {
  poly: Point[];
  odd: boolean;
  /** Position along its strip, counted over the whole glyph. */
  along: number;
  /** Where the panel sits when the strip is laid flat on the baseline. */
  strip: Start;
  color?: string;
  print?: Print[];
  crease?: Joint;
  tree?: boolean;
};
export type Box = [number, number, number, number];
type Panel = {
  poly: Point[];
  odd: boolean;
  center: Point;
  start: Start;
  axis: Vec;
  angle: number;
  delay: number;
  startRight: number;
  endRight: number;
  solid: boolean;
  color?: string;
  print?: Print[];
  crease?: Joint;
  tree?: boolean;
};
export type Arrangement = {
  panels: Panel[];
  /** Final shape and start state together: what the envelope grows from. */
  hull: Box;
  /** Right edge of the cell at progress 0. */
  open: number;
  /** Where the shape is gathered, in glyph space. */
  anchor: Point;
};
export type Placed = {
  poly: Point[];
  pose: Pose;
  odd: boolean;
  matrix: [number, number, number, number, number, number];
  color?: string;
  print?: Print[];
  crease?: Joint;
  tree?: boolean;
};

/** Size of the folded pile's square and of the blob's disc (layout units). */
export const PILE = 30;
export const BLOB = 15;
const FAN = (55 * Math.PI) / 180;
const REACH = 45;
const RING = 20;
const OBLIQUE = [0.19, 0.25] as const;

const I3: Rot = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
const wrap = (a: number) => a - Math.PI * Math.round(a / Math.PI);
const solid = (poly: Point[]) =>
  Math.abs(
    poly.reduce((sum, [x, y], i) => {
      const [u, v] = poly[(i + 1) % poly.length];
      return sum + x * v - u * y;
    }, 0),
  ) /
    2 >
  1e-3;
const centroid = (poly: Point[]): Point => [
  poly.reduce((s, p) => s + p[0], 0) / poly.length,
  poly.reduce((s, p) => s + p[1], 0) / poly.length,
];
// Along the panel: from its first crease (edge 0-1) to its next (edge 2-3)
// for strip quads, or along the longest edge for triangular / general panels.
const along = (poly: Point[]): Point => {
  if (poly.length === 4) {
    return [
      poly[2][0] + poly[3][0] - poly[0][0] - poly[1][0],
      poly[2][1] + poly[3][1] - poly[0][1] - poly[1][1],
    ];
  }
  let best: Point = [1, 0];
  let bestLen = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len > bestLen) {
      bestLen = len;
      best = [dx, dy];
    }
  }
  return best;
};
const smooth = (x: number) => {
  const f = Math.min(1, Math.max(0, x));
  return f * f * (3 - 2 * f);
};
// The page position a rotated panel draws a vector at, with oblique depth.
const lin = ([u, v]: Rot, [x, y]: Point): Point => [
  (u[0] + OBLIQUE[0] * u[2]) * x + (v[0] + OBLIQUE[0] * v[2]) * y,
  (u[1] - OBLIQUE[1] * u[2]) * x + (v[1] - OBLIQUE[1] * v[2]) * y,
];

/** The turn of `rot` as an axis and an angle. */
function axisAngle(rot: Rot): { axis: Vec; angle: number } {
  const r = (i: number, j: number) => rot[j][i];
  const cos = Math.min(1, Math.max(-1, (r(0, 0) + r(1, 1) + r(2, 2) - 1) / 2));
  const angle = Math.acos(cos);
  if (angle < 1e-9) return { axis: [0, 0, 1], angle: 0 };
  if (Math.PI - angle > 1e-4) {
    const k = 2 * Math.sin(angle);
    return {
      axis: [
        (r(2, 1) - r(1, 2)) / k,
        (r(0, 2) - r(2, 0)) / k,
        (r(1, 0) - r(0, 1)) / k,
      ],
      angle,
    };
  }
  // Half a turn: R = 2aaᵀ - I, so the axis is a column of (R + I) / 2.
  const d = [0, 1, 2].map((i) => (r(i, i) + 1) / 2);
  const i = d.indexOf(Math.max(...d));
  const axis: Vec = [0, 0, 0];
  axis[i] = Math.sqrt(d[i]);
  for (const j of [0, 1, 2])
    if (j !== i) axis[j] = (r(i, j) + r(j, i)) / (4 * axis[i]);
  return { axis, angle: Math.PI };
}
/** Turn by `phi` around `axis` (Rodrigues), as the columns of a rotation. */
function turnBy([ax, ay, az]: Vec, phi: number): Rot {
  const c = Math.cos(phi),
    s = Math.sin(phi),
    k = 1 - c;
  return [
    [c + ax * ax * k, az * s + ay * ax * k, -ay * s + az * ax * k],
    [-az * s + ax * ay * k, c + ay * ay * k, ax * s + az * ay * k],
    [ay * s + ax * az * k, -ax * s + ay * az * k, c + az * az * k],
  ];
}
const flip = (axis: Vec) => turnBy(axis, Math.PI);

export type Config = Pick<Scene, "start" | "panelOrder" | "seed">;

function prng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function ranks(panels: { center: Point; strip: number }[], c: Config) {
  const n = panels.length;
  const ids = panels.map((_, i) => i);
  let order = ids;
  if (c.panelOrder === "left-to-right")
    order = [...ids].sort(
      (a, b) =>
        panels[a].center[0] - panels[b].center[0] ||
        panels[a].center[1] - panels[b].center[1],
    );
  else if (c.panelOrder === "center-out") {
    const mid =
      (Math.min(...panels.map((p) => p.center[0])) +
        Math.max(...panels.map((p) => p.center[0]))) /
      2;
    order = [...ids].sort(
      (a, b) =>
        Math.abs(panels[a].center[0] - mid) -
          Math.abs(panels[b].center[0] - mid) || a - b,
    );
  } else if (c.panelOrder === "random-seeded") {
    const next = prng(c.seed ^ 0x9e3779b9);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  } else order = [...ids].sort((a, b) => panels[a].strip - panels[b].strip);
  const delay: number[] = [];
  order.forEach((id, i) => (delay[id] = i / Math.max(1, n - 1)));
  return delay;
}

type Spec = { center: Point; turn: number; scale: number };
/** Outline of a panel under a start, in glyph space. */
const outline = (p: { poly: Point[]; center: Point }, s: Start) => {
  const k = Math.cos(s.turn) * s.scale,
    m = Math.sin(s.turn) * s.scale;
  return p.poly.map((pt) => {
    const [x, y] = lin(s.rot, [pt[0] - p.center[0], pt[1] - p.center[1]]);
    return [s.center[0] + k * x - m * y, s.center[1] + m * x + k * y] as Point;
  });
};

/** Plan every panel of one glyph. `width` is the glyph's final advance. */
export function arrange(seeds: Seed[], width: number, c: Config): Arrangement {
  const base = seeds.map((seed) => ({
    ...seed,
    center: centroid(seed.poly),
    solid: solid(seed.poly),
  }));
  const body = base.filter((p) => p.solid);
  const xs = (body.length ? body : base).flatMap((p) => p.poly.map((q) => q[0]));
  const ys = (body.length ? body : base).flatMap((p) => p.poly.map((q) => q[1]));
  const anchor: Point = [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
  ];
  const n = base.length;
  const rand = prng(c.seed ^ 0x51ed270b);

  // A panel at rest, flipped when the folded glyph shows its back.
  const rest = (p: (typeof base)[number]) => {
    const [dx, dy] = along(p.poly);
    const len = Math.hypot(dx, dy) || 1;
    const rot = p.odd ? flip([dx / len || 1, dy / len, 0]) : I3;
    const [hx, hy] = lin(rot, [dx, dy]);
    const heading = Math.atan2(hy, hx);
    const shape = p.poly.map((q) => lin(rot, [q[0] - p.center[0], q[1] - p.center[1]]));
    return {
      rot,
      heading,
      reach: Math.max(...shape.map(([x, y]) => Math.hypot(x, y))) || 1,
      // Lengths along and across the panel's own heading.
      length: Math.max(...shape.map(([x, y]) => Math.abs(x * Math.cos(heading) + y * Math.sin(heading)))) * 2 || 1,
      breadth: Math.max(...shape.map(([x, y]) => Math.abs(-x * Math.sin(heading) + y * Math.cos(heading)))) * 2 || 1,
    };
  };
  const specs = (): Spec[] => {
    const modes = (p: (typeof base)[number], i: number): Spec => {
      const r = rest(p);
      const [cx, cy] = anchor;
      switch (c.start) {
        case "blob": {
          const radius = (BLOB / 2) * Math.sqrt((i + 0.5) / n),
            at = i * 2.39996;
          return {
            center: [cx + radius * Math.cos(at), cy + radius * Math.sin(at)],
            turn: wrap((rand() - 0.5) * 2 * Math.PI - r.heading),
            scale: Math.min(0.6, BLOB / 2 / r.reach),
          };
        }
        case "pile": {
          const scale = Math.min(1, PILE / r.length, PILE / r.breadth);
          return {
            center: [
              cx + (((i * 7) % 5) - 2) * 0.6,
              cy + (((i * 3) % 5) - 2) * 0.6,
            ],
            turn: wrap(-r.heading),
            scale,
          };
        }
        case "fan": {
          const phi = n > 1 ? (i / (n - 1) - 0.5) * 2 * FAN : 0;
          const scale = Math.min(1, REACH / r.length);
          const reach = (r.length * scale) / 2 + 2;
          return {
            center: [
              cx + reach * Math.sin(phi),
              cy + RING / 2 - reach * Math.cos(phi),
            ],
            turn: wrap(phi - Math.PI / 2 - r.heading),
            scale,
          };
        }
        default: {
          const at = -Math.PI / 2 + (2 * Math.PI * i) / n;
          return {
            center: [cx + RING * Math.cos(at), cy + RING * Math.sin(at)],
            turn: wrap(at + Math.PI / 2 - r.heading),
            scale: Math.min(1, REACH / r.length),
          };
        }
      }
    };
    return base.map(modes);
  };
  const starts: Start[] =
    c.start === "strip"
      ? base.map((p) => p.strip)
      : specs().map((spec, i) => ({
          ...spec,
          scale: base[i].tree ? 1 : spec.scale,
          rot: rest(base[i]).rot,
        }));

  // Keep the start inside the glyph's own cell on the left.
  const left = Math.min(
    0,
    ...base.flatMap((p, i) =>
      p.solid ? outline(p, starts[i]).map((q) => q[0]) : [],
    ),
  );
  if (left < -1e-9) for (const s of starts) s.center = [s.center[0] - left, s.center[1]];

  const delay = ranks(
    base.map((p) => ({ center: p.center, strip: p.along })),
    c,
  );
  const panels: Panel[] = base.map((p, i) => {
    const out = outline(p, starts[i]);
    return {
      poly: p.poly,
      odd: p.odd,
      center: p.center,
      start: starts[i],
      ...(() => {
        const { axis, angle } = axisAngle(starts[i].rot);
        return { axis, angle };
      })(),
      delay: delay[i],
      startRight: Math.max(...out.map((q) => q[0])),
      endRight: Math.max(...p.poly.map((q) => q[0])),
      solid: p.solid,
      color: p.color,
      print: p.print,
      crease: p.crease,
      tree: p.tree,
    };
  });
  const box = (pts: Point[]): Box => [
    Math.min(...pts.map((q) => q[0])),
    Math.min(...pts.map((q) => q[1])),
    Math.max(...pts.map((q) => q[0])),
    Math.max(...pts.map((q) => q[1])),
  ];
  const solids = panels.filter((p) => p.solid);
  const everything = (solids.length ? solids : panels).flatMap((p) => [
    ...p.poly,
    ...outline(p, p.start),
  ]);
  return {
    panels,
    hull: box(everything),
    open: Math.max(
      width,
      ...(solids.length ? solids : panels).map((p) => p.startRight),
    ),
    anchor,
  };
}

/** The box panels must stay in: start and final shapes, plus the margin (% em, EM is 100). */
export function envelopeOf(a: Arrangement, scene: Pick<Scene, "envelope">): Box {
  const m = scene.envelope;
  const [x0, y0, x1, y1] = a.hull;
  return [x0 - m, y0 - m, x1 + m, y1 + m];
}

/** Share of the way a panel is, from 0 (at its start) to 1 (folded in). */
export function progressOf(
  panel: { delay: number },
  t: number,
  scene: Pick<Scene, "panelStagger">,
) {
  const s = scene.panelStagger;
  return smooth((t - panel.delay * s) / (1 - s));
}

/** Width of the glyph's cell at progress `t`: it holds every panel's right edge. */
export function cellWidth(
  a: Arrangement,
  width: number,
  t: number,
  scene: Pick<Scene, "panelStagger">,
) {
  let right = width;
  for (const p of a.panels) {
    if (!p.solid) continue;
    const s = progressOf(p, t, scene);
    right = Math.max(right, p.startRight + (p.endRight - p.startRight) * s);
  }
  return right;
}

/** Every panel at progress `t`, clamped into the envelope. */
export function frame(
  a: Arrangement,
  t: number,
  scene: Pick<Scene, "angle" | "envelope" | "panelStagger">,
): Placed[] {
  const [ex0, ey0, ex1, ey1] = envelopeOf(a, scene);
  return a.panels.map((p) => {
    const f = 1 - progressOf(p, t, scene);
    const { start } = p;
    const rot = turnBy(p.axis, p.angle * f * (scene.angle / 180));
    const [u, v] = rot;
    const [cx, cy] = p.center;
    const pose: Pose = [
      u,
      v,
      rot[2],
      [cx - u[0] * cx - v[0] * cy, cy - u[1] * cx - v[1] * cy, -u[2] * cx - v[2] * cy],
    ];
    const k = 1 + (start.scale - 1) * f,
      turn = start.turn * f;
    const ca = Math.cos(turn) * k,
      sa = Math.sin(turn) * k;
    const mx = cx + (start.center[0] - cx) * f,
      my = cy + (start.center[1] - cy) * f;
    const matrix: Placed["matrix"] = [
      ca,
      sa,
      -sa,
      ca,
      mx - ca * cx + sa * cy,
      my - sa * cx - ca * cy,
    ];
    if (p.solid) {
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      for (const [x, y] of p.poly) {
        const px = u[0] * x + v[0] * y + pose[3][0],
          py = u[1] * x + v[1] * y + pose[3][1],
          pz = u[2] * x + v[2] * y + pose[3][2];
        const qx = px + OBLIQUE[0] * pz,
          qy = py - OBLIQUE[1] * pz;
        const X = matrix[0] * qx + matrix[2] * qy + matrix[4],
          Y = matrix[1] * qx + matrix[3] * qy + matrix[5];
        x0 = Math.min(x0, X);
        y0 = Math.min(y0, Y);
        x1 = Math.max(x1, X);
        y1 = Math.max(y1, Y);
      }
      const mid = (lo: number, hi: number) => (lo + hi) / 2;
      matrix[4] +=
        x1 - x0 > ex1 - ex0
          ? mid(ex0, ex1) - mid(x0, x1)
          : Math.max(0, ex0 - x0) - Math.max(0, x1 - ex1);
      matrix[5] +=
        y1 - y0 > ey1 - ey0
          ? mid(ey0, ey1) - mid(y0, y1)
          : Math.max(0, ey0 - y0) - Math.max(0, y1 - ey1);
    }
    return {
      poly: p.poly,
      pose,
      odd: p.odd,
      matrix,
      color: p.color,
      print: p.print,
      crease: p.crease,
      tree: p.tree,
    };
  });
}
