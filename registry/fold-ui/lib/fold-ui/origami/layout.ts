import type { Scene } from "./engine";
import {
  arrange,
  cellWidth,
  envelopeOf,
  frame,
  type Arrangement,
  type Box,
  type Seed,
} from "./arrange";
import { flat, hinge, map, type Joint, type Point, type Pose } from "./geometry";
import { analyze } from "./skeleton";
import { CAP, UNIT, stripFromRoute, type Strip, type StripGlyph } from "./strip";

/** Cap height in layout units; one strip is a fifth of it, as in the designed font. */
export const EM = 100;
export const STRIP = (EM / CAP) * UNIT;
/** Space between strips at progress 0, and between glyphs. */
export const GAP = 12;
/** How glyphs without a designed route are rasterized before skeletonizing. */
export const RASTER = {
  size: 160,
  width: 480,
  height: 272,
  baseline: 200,
  font: '700 160px system-ui, -apple-system, "Hiragino Sans", "Noto Sans CJK JP", "Apple Color Emoji", "Segoe UI Emoji", sans-serif',
};

/**
 * Fold strips along the skeleton of a rasterized glyph (`alpha` is RASTER
 * sized, drawn at x = 10 on RASTER.baseline). The strip keeps the designed
 * width, so the glyph is scaled until its strokes match it, within limits.
 */
export function traceMask(alpha: Uint8Array, advance: number): StripGlyph {
  const { size, width: w, height: h, baseline } = RASTER;
  const fit = EM / (0.72 * size);
  const analysis = analyze(alpha, w, h);
  const k = Math.min(
    fit * 2,
    Math.max(fit * 0.85, analysis.stroke ? STRIP / analysis.stroke : fit),
  );
  const strips = analysis
    .route(STRIP / k)
    .map((route) =>
      stripFromRoute(
        route.map(([x, y]): Point => [x * k, (y - baseline) * k + EM]),
        STRIP,
      ),
    )
    .filter((s) => s.panels.length);
  const xs = strips.flatMap((s) => s.panels.flat().map((p) => p[0]));
  if (!xs.length) return { strips: [], width: advance * fit, height: EM };
  const x0 = Math.min(...xs);
  const shift = ([x, y]: Point): Point => [x - x0, y];
  return {
    strips: strips.map((s) => ({
      panels: s.panels.map((poly) => poly.map(shift)),
      creases: s.creases.map(([a, b]) => [shift(a), shift(b)]),
    })),
    width: Math.max(...xs) - x0,
    height: EM,
  };
}

export const area = (poly: Point[]) =>
  Math.abs(
    poly.reduce((sum, [x, y], i) => {
      const [u, v] = poly[(i + 1) % poly.length];
      return sum + x * v - u * y;
    }, 0),
  ) / 2;
const center = (poly: Point[]): Point => [
  poly.reduce((s, p) => s + p[0], 0) / poly.length,
  poly.reduce((s, p) => s + p[1], 0) / poly.length,
];
// Along the strip: from the previous crease (edge 0-1) to the next (2-3)
// for strip quads, or along the longest edge for triangular / general panels.
const heading = (poly: Point[]): Point => {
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

/** Where a pose draws a point, with the renderer's oblique depth. */
export function project(pose: Pose, point: Point): Point {
  const [x, y, z] = map(pose, point);
  return [x + 0.19 * z, y - 0.25 * z];
}

// Unfold from a horizontal panel near the middle, so the chain is short and
// the strip turns as little as possible on its way to the baseline.
function rootOf(strip: Strip) {
  if (strip.parents) {
    const idx = strip.parents.indexOf(-1);
    return idx >= 0 ? idx : 0;
  }
  const { panels } = strip;
  const mid = (panels.length - 1) / 2;
  let best = Math.floor(mid),
    score = Infinity;
  panels.forEach((poly, i) => {
    const [dx, dy] = heading(poly);
    const tilted = Math.abs(dx) > Math.abs(dy) * 2 ? 0 : 1;
    const cost = tilted * panels.length + Math.abs(i - mid);
    if (area(poly) > 1e-3 && cost < score) {
      score = cost;
      best = i;
    }
  });
  return best;
}

export type Piece = {
  poly: Point[];
  pose: Pose;
  odd: boolean;
  panel: number;
  color?: string;
  crease?: Joint;
  tree?: boolean;
};
/** Panel poses of one strip or panel tree hinged open from `root`, in draw order. */
export function chain(
  strip: Strip,
  root: number,
  t: number,
  scene: Scene,
): Piece[] {
  const { panels, creases, parents, colors } = strip;
  if (parents) {
    const n = panels.length;
    if (!n) return [];
    const depth = new Int32Array(n).fill(-1);
    const children: number[][] = Array.from({ length: n }, () => []);
    for (let i = 0; i < n; i++) {
      const p = parents[i];
      if (p >= 0 && p < n) children[p].push(i);
    }
    const queue = [root];
    depth[root] = 0;
    for (let q = 0; q < queue.length; q++) {
      const u = queue[q];
      for (const v of children[u]) {
        if (depth[v] < 0) {
          depth[v] = depth[u] + 1;
          queue.push(v);
        }
      }
    }
    let maxDepth = 1;
    for (let i = 0; i < n; i++) if (depth[i] > maxDepth) maxDepth = depth[i];
    const poses: Pose[] = new Array(n);
    poses[root] = flat;
    const pieces: Piece[] = [
      {
        poly: panels[root],
        pose: flat,
        odd: false,
        panel: root,
        color: colors?.[root],
        tree: true,
      },
    ];
    // Cascade unfolding smoothly from root out to perimeter while keeping
    // localT <= 0 at t = 0 and localT >= 1 at t = 1 for every panel.
    const stagger = 0.6;
    for (let q = 1; q < queue.length; q++) {
      const i = queue[q];
      const p = parents[i];
      const d = depth[i] - 1;
      const localT =
        maxDepth <= 1
          ? t
          : (t - (d / (maxDepth - 1)) * stagger) / (1 - stagger);
      const pose = hinge(poses[p], creases[i], localT, d, scene);
      poses[i] = pose;
      pieces.push({
        poly: panels[i],
        pose,
        odd: false,
        panel: i,
        color: colors?.[i],
        crease: creases[i],
        tree: true,
      });
    }
    return pieces;
  }
  const n = panels.length,
    steps = Math.max(1, root, n - 1 - root);
  const pieces: Piece[] = [
    { poly: panels[root], pose: flat, odd: false, panel: root, color: colors?.[root] },
  ];
  for (const dir of [-1, 1]) {
    let pose = flat;
    for (let i = root + dir; i >= 0 && i < n; i += dir) {
      const depth = Math.abs(i - root) - 1;
      pose = hinge(
        pose,
        creases[dir === 1 ? i - 1 : i],
        t * steps - depth,
        depth,
        scene,
      );
      pieces.push({
        poly: panels[i],
        pose,
        odd: depth % 2 === 0,
        panel: i,
        color: colors?.[i],
      });
    }
  }
  return pieces;
}

/** A 2D affine transform in canvas `transform(a, b, c, d, e, f)` order. */
export type Matrix = [number, number, number, number, number, number];
type Placement = { root: number; pivot: Point; turn: number; shift: Point };
export type Layout = {
  glyph: StripGlyph;
  placements: Placement[];
  /** Width of the glyph's strips laid end to end at progress 0. */
  open: number;
  /** The glyph each strip came from; a word is one glyph made of several. */
  owner: number[];
};

const OPEN = { angle: 180 } as Scene;
const turned = ([x, y]: Point, [px, py]: Point, a: number): Point => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [px + c * (x - px) - s * (y - py), py + s * (x - px) + c * (y - py)];
};

/**
 * Plan progress 0 for a glyph: each strip, fully unfolded, is turned flat and
 * set on the baseline, left to right with GAP between strips.
 */
export function plan(
  glyph: StripGlyph,
  gap = GAP,
  owner: number[] = glyph.strips.map(() => 0),
): Layout {
  const order = glyph.strips
    .map((strip, i) => ({ i, x: center(strip.panels.flat())[0] }))
    .sort((a, b) => a.x - b.x);
  const placements: Placement[] = [];
  let cursor = 0;
  for (const { i } of order) {
    const strip = glyph.strips[i],
      root = rootOf(strip);
    const pivot = center(strip.panels[root]);
    const [dx, dy] = heading(strip.panels[root]);
    let turn = -Math.atan2(dy, dx);
    if (turn > Math.PI / 2) turn -= Math.PI;
    if (turn <= -Math.PI / 2) turn += Math.PI;
    const points = chain(strip, root, 0, OPEN).flatMap(({ poly, pose }) =>
      area(poly) > 1e-3
        ? poly.map((p) => turned(project(pose, p), pivot, turn))
        : [],
    );
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const x0 = Math.min(...xs);
    placements[i] = {
      root,
      pivot,
      turn,
      shift: [cursor - x0, EM - Math.max(...ys)],
    };
    cursor += Math.max(...xs) - x0 + gap;
  }
  return {
    glyph,
    placements,
    open: placements.length ? cursor - gap : glyph.width,
    owner,
  };
}

/**
 * One run of paper through a word: every glyph's strips, in reading order,
 * laid flat end to end with no gap at progress 0. `owner` tells which glyph
 * (and so which unfold progress) each strip follows.
 */
export function planWord(glyphs: StripGlyph[]): Layout {
  let x = 0;
  const strips: Strip[] = [],
    owner: number[] = [];
  glyphs.forEach((g, j) => {
    const shift = ([px, py]: Point): Point => [px + x, py];
    for (const strip of g.strips) {
      strips.push({
        panels: strip.panels.map((poly) => poly.map(shift)),
        creases: strip.creases.map(([a, b]) => [shift(a), shift(b)]),
      });
      owner.push(j);
    }
    x += g.width + GAP;
  });
  const width = Math.max(0, x - GAP);
  return plan({ strips, width, height: EM }, 0, owner);
}

// Panels of a glyph with the start the flat strips give them, in draw order.
function seeds(l: Layout): Seed[] {
  const order = l.glyph.strips
    .map((strip, i) => ({ i, x: l.placements[i].shift[0] }))
    .sort((a, b) => a.x - b.x);
  const along = new Map<number, number>();
  let count = 0;
  for (const { i } of order) {
    const strip = l.glyph.strips[i];
    const n = strip.panels.length,
      root = l.placements[i].root;
    if (strip.parents) {
      for (let k = 0; k < n; k++) along.set(i * 1e4 + k, count + k);
    } else {
      // The chain lists the root, then the panels before it, then those after.
      const ids = [root, ...Array.from({ length: root }, (_, k) => root - 1 - k)];
      for (let k = root + 1; k < n; k++) ids.push(k);
      ids.forEach((panel, k) => along.set(i * 1e4 + k, count + panel));
    }
    count += n;
  }
  return l.glyph.strips.flatMap((strip, i) => {
    const {
      root,
      pivot: [px, py],
      turn,
      shift: [sx, sy],
    } = l.placements[i];
    return chain(strip, root, 0, OPEN).map(({ poly, pose, odd, color, crease, tree }, k) => {
      const c = center(poly);
      const [x, y] = turned(project(pose, c), [px, py], turn);
      return {
        poly,
        odd,
        along: along.get(i * 1e4 + k) ?? k,
        color,
        crease,
        tree,
        strip: {
          center: [x + sx, y + sy] as Point,
          turn,
          scale: 1,
          rot: [pose[0], pose[1], pose[2]] as Seed["strip"]["rot"],
        },
      };
    });
  });
}

const arranged = new WeakMap<Layout, Map<string, Arrangement>>();
type Shape = Pick<Scene, "start" | "panelOrder" | "seed">;
const STRIP_SHAPE: Shape = { start: "strip", panelOrder: "along-strip", seed: 0 };
/** How a glyph's panels start, in what order they open and where they may go. */
export function arrangement(l: Layout, shape: Shape = STRIP_SHAPE) {
  let byShape = arranged.get(l);
  if (!byShape) arranged.set(l, (byShape = new Map()));
  const key = `${shape.start}|${shape.panelOrder}|${shape.seed}`;
  let a = byShape.get(key);
  if (!a) byShape.set(key, (a = arrange(seeds(l), l.glyph.width, shape)));
  return a;
}

// Share of the trip to the baseline still ahead: 1 at progress 0, easing
// out to 0 at 1 with no jump at either end.
const away = (t: number) => {
  const f = Math.min(1, Math.max(0, t));
  return 1 - f * f * (3 - 2 * f);
};
const unit = (t: number) => Math.min(1, Math.max(0, t));

/** A panel as drawn: its pose, and the matrix that places it on the page. */
export type Placed = Piece & { matrix: Matrix; strip: number };

/**
 * Connected folding. Each strip stays one hinged chain, so neighbouring
 * panels share their crease edge at every progress. A start shape only moves
 * the whole strip as a rigid piece (turn, scale, shift) and, for the blob,
 * bends its creases part way, so no hinge ever opens.
 */
type StripStart = {
  turn: number;
  scale: number;
  /** Where the strip's pivot lands at progress 0. */
  to: Point;
  delay: number;
  /** Share of the fold angle the creases are already bent at progress 0. */
  bend: number;
};
type Hinged = { strips: StripStart[]; hull: Box };
const hingedPlans = new WeakMap<Layout, Map<string, Hinged>>();
const BEND: Record<Scene["start"], number> = {
  strip: 0,
  blob: 0.4,
  pile: 0,
  fan: 0,
  pinwheel: 0,
};

function hingedPlan(l: Layout, scene: Scene): Hinged {
  let byShape = hingedPlans.get(l);
  if (!byShape) hingedPlans.set(l, (byShape = new Map()));
  const key = `${scene.start}|${scene.panelOrder}|${scene.seed}|${scene.angle}`;
  const known = byShape.get(key);
  if (known) return known;

  // Each strip laid flat on the baseline, as a panel the arranger can place.
  const flatBoxes = l.glyph.strips.map((strip, i) => {
    const { root, pivot, turn, shift } = l.placements[i];
    const pts = chain(strip, root, 0, OPEN).flatMap(({ poly, pose }) =>
      area(poly) > 1e-3
        ? poly.map((p): Point => {
            const [x, y] = turned(project(pose, p), pivot, turn);
            return [x + shift[0], y + shift[1]];
          })
        : [],
    );
    const xs = pts.map((q) => q[0]),
      ys = pts.map((q) => q[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as Box;
  });
  const order = l.glyph.strips
    .map((_, i) => i)
    .sort((a, b) => l.placements[a].shift[0] - l.placements[b].shift[0]);
  const I3: Seed["strip"]["rot"] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const seeds = l.glyph.strips.map((strip, i): Seed => {
    const [x0, y0, x1, y1] = flatBoxes[i];
    const [cx, cy] = center(strip.panels.flat());
    const hw = (x1 - x0) / 2,
      hh = (y1 - y0) / 2;
    return {
      // The strip as one ribbon, heading along x, at the glyph's own centre.
      poly: [
        [cx - hw, cy - hh],
        [cx - hw, cy + hh],
        [cx + hw, cy + hh],
        [cx + hw, cy - hh],
      ],
      odd: false,
      along: order.indexOf(i),
      strip: { center: [(x0 + x1) / 2, (y0 + y1) / 2], turn: 0, scale: 1, rot: I3 },
    };
  });
  const a = arrange(seeds, l.glyph.width, scene);
  const strips = l.glyph.strips.map((strip, i): StripStart => {
    const { pivot, turn, shift } = l.placements[i];
    const [x0, y0, x1, y1] = flatBoxes[i];
    const start = a.panels[i].start;
    // Panel trees (Origami SVG) never apply 2D scaling — only 3D hinge
    // rotations, perspective and rigid 2D rotation/translation.
    const scale = strip.parents ? 1 : start.scale;
    const c = Math.cos(start.turn) * scale,
      m = Math.sin(start.turn) * scale;
    const dx = pivot[0] + shift[0] - (x0 + x1) / 2,
      dy = pivot[1] + shift[1] - (y0 + y1) / 2;
    return {
      turn: turn + start.turn,
      scale,
      to: [start.center[0] + c * dx - m * dy, start.center[1] + m * dx + c * dy],
      delay: a.panels[i].delay,
      bend: BEND[scene.start],
    };
  });
  const plan: Hinged = { strips, hull: [0, 0, 0, 0] };
  const at = (t: number) =>
    hinged(l, plan, t, scene, null).filter(({ poly }) => area(poly) > 1e-3);
  const pts = [at(0), at(1)].flatMap((frames) =>
    frames.flatMap(({ poly, pose, matrix }) =>
      poly.map((q) => place(matrix, project(pose, q))),
    ),
  );
  plan.hull = [
    Math.min(0, ...pts.map((q) => q[0])),
    Math.min(...pts.map((q) => q[1])),
    Math.max(...pts.map((q) => q[0])),
    Math.max(...pts.map((q) => q[1])),
  ];
  // Keep the start inside the cell on the left, as loose panels are.
  const left = plan.hull[0];
  if (left < -1e-9) {
    for (const st of strips) st.to = [st.to[0] - left, st.to[1]];
    plan.hull = [0, plan.hull[1], plan.hull[2] - left, plan.hull[3]];
  }
  byShape.set(key, plan);
  return plan;
}

/** Every strip hinged to progress `t` (one value for all, or one per glyph). */
function hinged(
  l: Layout,
  plan: Hinged,
  t: number | number[],
  scene: Scene,
  room: Box | null,
): Placed[] {
  const stagger = scene.panelOrder === "along-strip" ? 0 : scene.panelStagger;
  return l.glyph.strips.flatMap((strip, i) => {
    const { root, pivot } = l.placements[i];
    const st = plan.strips[i];
    const raw = unit(Array.isArray(t) ? (t[l.owner[i]] ?? 0) : t);
    const ti = raw === 1 ? 1 : unit((raw - st.delay * stagger) / (1 - stagger));
    const k = away(ti);
    const shown =
      st.bend && ti < 1
        ? { ...scene, angle: scene.angle * (1 - st.bend * k) }
        : scene;
    const sk = 1 + (st.scale - 1) * k,
      c = Math.cos(st.turn * k) * sk,
      s = Math.sin(st.turn * k) * sk;
    const qx = pivot[0] + (st.to[0] - pivot[0]) * k,
      qy = pivot[1] + (st.to[1] - pivot[1]) * k;
    const matrix: Matrix = [
      c,
      s,
      -s,
      c,
      qx - c * pivot[0] + s * pivot[1],
      qy - s * pivot[0] - c * pivot[1],
    ];
    const pieces = chain(strip, root, ti, shown);
    if (room) {
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      for (const { poly, pose } of pieces) {
        if (area(poly) < 1e-3) continue;
        for (const q of poly) {
          const [X, Y] = place(matrix, project(pose, q));
          x0 = Math.min(x0, X);
          y0 = Math.min(y0, Y);
          x1 = Math.max(x1, X);
          y1 = Math.max(y1, Y);
        }
      }
      if (x0 <= x1) {
        const [ex0, ey0, ex1, ey1] = room;
        const mid = (lo: number, hi: number) => (lo + hi) / 2;
        // Move the whole strip, never one panel, so no hinge comes apart.
        matrix[4] +=
          x1 - x0 > ex1 - ex0
            ? mid(ex0, ex1) - mid(x0, x1)
            : Math.max(0, ex0 - x0) - Math.max(0, x1 - ex1);
        matrix[5] +=
          y1 - y0 > ey1 - ey0
            ? mid(ey0, ey1) - mid(y0, y1)
            : Math.max(0, ey0 - y0) - Math.max(0, y1 - ey1);
      }
    }
    return pieces.map((piece) => ({ ...piece, matrix, strip: i }));
  });
}

const connected = (scene: Pick<Scene, "connection">) => scene.connection !== "loose";
const grow = ([x0, y0, x1, y1]: Box, m: number): Box => [x0 - m, y0 - m, x1 + m, y1 + m];

/** The box panels of this glyph stay inside at every progress. */
export const envelope = (l: Layout, scene: Scene): Box =>
  connected(scene)
    ? grow(hingedPlan(l, scene).hull, scene.envelope)
    : envelopeOf(arrangement(l, scene), scene);

// The last frame asked for, so a cell's width and its drawing share one pass.
let lastFrame: { l: Layout; scene: Scene; key: string; out: Placed[] } | undefined;

/** Every panel at progress `t`, with the placement to draw it under. */
export function pieces(l: Layout, t: number | number[], scene: Scene): Placed[] {
  if (!connected(scene))
    return frame(arrangement(l, scene), unit(t as number), scene).map((p, i) => ({
      ...p,
      panel: i,
      strip: 0,
    }));
  const key = String(t);
  if (lastFrame?.l === l && lastFrame.scene === scene && lastFrame.key === key)
    return lastFrame.out;
  const out = hinged(l, hingedPlan(l, scene), t, scene, envelope(l, scene));
  lastFrame = { l, scene, key, out };
  return out;
}

/** The glyph's advance at progress `t`, between laid out and folded. */
export function advance(l: Layout, t: number | number[], scene?: Scene) {
  if (!scene)
    return (
      l.glyph.width +
      (l.open - l.glyph.width) * (1 - unit(Array.isArray(t) ? t[0] : t))
    );
  if (!connected(scene))
    return cellWidth(arrangement(l, scene), l.glyph.width, unit(t as number), scene);
  let right = l.glyph.width;
  for (const { poly, pose, matrix } of pieces(l, t, scene))
    if (area(poly) > 1e-3)
      for (const q of poly) right = Math.max(right, place(matrix, project(pose, q))[0]);
  return right;
}

/** Apply a placement matrix to a point. */
export const place = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [
  a * x + c * y + e,
  b * x + d * y + f,
];

/**
 * Texture space: the sheet of paper with every strip unfolded flat and laid
 * end to end, which is how progress 0 looks. A pattern fixed to these
 * coordinates is one continuous cloth across every letter and crease, and
 * rides its panel wherever the fold carries it.
 */
type Open = Map<number, Matrix>;
const unfoldings = new WeakMap<Layout, Open>();
/** The affine map from a panel's own coordinates to the sheet. */
function opened(l: Layout, strip: number, panel: number): Matrix {
  let known = unfoldings.get(l);
  if (!known) unfoldings.set(l, (known = new Map()));
  const key = strip * 1e4 + panel;
  const cached = known.get(key);
  if (cached) return cached;
  const { root, pivot, turn, shift } = l.placements[strip];
  const pose = chain(l.glyph.strips[strip], root, 0, OPEN).find((p) => p.panel === panel)!.pose;
  const to = (p: Point): Point => {
    const [x, y] = turned(project(pose, p), pivot, turn);
    return [x + shift[0], y + shift[1]];
  };
  const [ox, oy] = to([0, 0]),
    [ux, uy] = to([1, 0]),
    [vx, vy] = to([0, 1]);
  const m: Matrix = [ux - ox, uy - oy, vx - ox, vy - oy, ox, oy];
  known.set(key, m);
  return m;
}

/** Where a point of a panel lies on the unfolded sheet. */
export const sheetPoint = (l: Layout, strip: number, panel: number, point: Point): Point =>
  place(opened(l, strip, panel), point);

/** Solve the affine map that takes three points to three others. */
function through(from: Point[], to: Point[]): Matrix | null {
  const [[x0, y0], [x1, y1], [x2, y2]] = from;
  const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (!(Math.abs(det) > 1e-9)) return null;
  const solve = (a0: number, a1: number, a2: number): [number, number, number] => {
    const p = ((a1 - a0) * (y2 - y0) - (a2 - a0) * (y1 - y0)) / det;
    const q = ((a2 - a0) * (x1 - x0) - (a1 - a0) * (x2 - x0)) / det;
    return [p, q, a0 - p * x0 - q * y0];
  };
  const [a, c, e] = solve(to[0][0], to[1][0], to[2][0]);
  const [b, d, f] = solve(to[0][1], to[1][1], to[2][1]);
  return [a, b, c, d, e, f];
}

/**
 * The transform that draws sheet space where this panel is on screen, from
 * where its first, second and fourth corners were drawn. Null when those
 * corners lie on one line, so there is nothing to print on. `origin` is where
 * this layout's sheet begins within a longer one (a line of separate letters).
 */
export function textureTransform(
  l: Layout,
  piece: Placed,
  screen: Point[],
  origin = 0,
): Matrix | null {
  const { poly, strip, panel } = piece;
  const sheet = [poly[0], poly[1], poly[3]].map((p): Point => {
    const [x, y] = sheetPoint(l, strip, panel, p);
    return [x + origin, y];
  });
  return through(sheet, screen);
}
