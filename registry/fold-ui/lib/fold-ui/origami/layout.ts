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
import { foldOrder, openness, type FoldOrder, type Link } from "./fold-order";
import {
  flat,
  hinge,
  map,
  type Joint,
  type Point,
  type Pose,
} from "./geometry";
import { analyze } from "./skeleton";
import {
  CAP,
  UNIT,
  stripFromRoute,
  type Print,
  type Strip,
  type StripGlyph,
} from "./strip";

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
  const { panels, front } = strip;
  const mid = (panels.length - 1) / 2;
  let best = Math.floor(mid),
    score = Infinity;
  panels.forEach((poly, i) => {
    const [dx, dy] = heading(poly);
    const tilted = Math.abs(dx) > Math.abs(dy) * 2 ? 0 : 1;
    const cost = tilted * panels.length + Math.abs(i - mid);
    if (area(poly) > 1e-3 && cost < score && (!front || front[i])) {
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
  print?: Print[];
  /** Height in the stack where paper lies flat on paper; otherwise the draw order. */
  layer?: number;
  crease?: Joint;
  tree?: boolean;
};
type Links = { list: Link[]; order?: FoldOrder };
const linked = new WeakMap<Strip, Links>();
/** Strips moved along a word fold just like the strip they were copied from. */
const copies = new WeakMap<Strip, Strip>();

/** Every panel of a strip or panel tree with the panel it hangs from, in draw order. */
function linksOf({ panels, creases, parents }: Strip, root: number): Link[] {
  const n = panels.length;
  const list: Link[] = [{ panel: root, parent: -1, depth: 0 }];
  if (parents) {
    const children: number[][] = Array.from({ length: n }, () => []);
    parents.forEach((p, i) => {
      if (p >= 0 && p < n) children[p].push(i);
    });
    const seen = new Set([root]);
    for (let q = 0; q < list.length; q++)
      for (const panel of children[list[q].panel]) {
        if (seen.has(panel)) continue;
        seen.add(panel);
        list.push({
          panel,
          parent: q,
          crease: creases[panel],
          depth: list[q].depth + 1,
        });
      }
    return list;
  }
  for (const dir of [-1, 1]) {
    let parent = 0;
    for (let i = root + dir; i >= 0 && i < n; i += dir) {
      list.push({
        panel: i,
        parent,
        crease: creases[dir === 1 ? i - 1 : i],
        depth: Math.abs(i - root),
      });
      parent = list.length - 1;
    }
  }
  return list;
}

/** Poses when the panels open one ring after another, outward from the root. */
function cascade(list: Link[], tree: boolean, t: number, scene: Scene): Pose[] {
  const deepest = list.reduce((most, { depth }) => Math.max(most, depth), 1);
  const poses: Pose[] = [flat];
  // A tree cascades smoothly while keeping its local progress <= 0 at t = 0
  // and >= 1 at t = 1 for every panel.
  const stagger = 0.6;
  for (let i = 1; i < list.length; i++) {
    const { parent, crease, depth } = list[i];
    const ring = depth - 1;
    const local = !tree
      ? t * deepest - ring
      : deepest <= 1
        ? t
        : (t - (ring / (deepest - 1)) * stagger) / (1 - stagger);
    poses[i] = hinge(poses[parent], crease!, local, ring, scene);
  }
  return poses;
}

function linksFor(strip: Strip, root: number): Links {
  const source = copies.get(strip) ?? strip;
  let links = linked.get(source);
  if (!links) {
    const list = linksOf(source, root);
    const tree = Boolean(source.parents);
    const order = foldOrder(
      source.panels,
      list,
      (t) => cascade(list, tree, t, OPEN),
      source.front && list.map(({ panel }) => source.front![panel]),
    );
    linked.set(source, (links = { list, order }));
  }
  if (source === strip) return links;
  let own = linked.get(strip);
  if (!own)
    linked.set(
      strip,
      (own = { list: linksOf(strip, root), order: links.order }),
    );
  return own;
}

/** Panel poses of one strip or panel tree hinged open from `root`, in draw order. */
export function chain(
  strip: Strip,
  root: number,
  t: number,
  scene: Scene,
): Piece[] {
  const { panels, colors, print } = strip;
  if (!panels.length) return [];
  const tree = Boolean(strip.parents);
  const { list, order } = linksFor(strip, root);
  let poses: Pose[];
  if (order) {
    poses = [flat];
    for (let i = 1; i < list.length; i++)
      poses[i] = hinge(
        poses[list[i].parent],
        list[i].crease!,
        openness(order, i, t),
        order.sign[i] > 0 ? 1 : 0,
        scene,
      );
  } else poses = cascade(list, tree, t, scene);
  // Paper that is still open lies where the panel it hangs from does.
  const layers: number[] = [];
  if (order && strip.front)
    list.forEach(({ panel, parent, depth }, i) => {
      const own = strip.front![panel] ? depth + 1 : -depth;
      layers[i] = i && openness(order, i, t) < 0.5 ? layers[parent] : own;
    });
  return list.map(({ panel, crease, depth }, i) => ({
    poly: panels[panel],
    pose: poses[i],
    odd: !tree && depth % 2 === 1,
    panel,
    color: colors?.[panel],
    print: print?.[panel],
    layer: layers[i],
    ...(tree ? { crease, tree } : {}),
  }));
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

/** The visible corners of a strip unfolded flat and turned about its pivot. */
function opened(
  strip: Strip,
  root: number,
  pivot: Point,
  turn: number,
): Point[] {
  const points = chain(strip, root, 0, OPEN).flatMap(({ poly, pose }) =>
    area(poly) > 1e-3
      ? poly.map((p) => turned(project(pose, p), pivot, turn))
      : [],
  );
  // A scrap too small to draw takes no room, but still needs a finite place.
  return points.length ? points : [pivot];
}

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
    const points = opened(strip, root, pivot, turn);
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
      const moved: Strip = {
        panels: strip.panels.map((poly) => poly.map(shift)),
        creases: strip.creases.map(([a, b]) => [shift(a), shift(b)]),
        ...(strip.parents ? { parents: strip.parents } : {}),
        ...(strip.colors && g.preserveColors ? { colors: strip.colors } : {}),
        ...(strip.print && g.preserveColors
          ? {
              print: strip.print.map((on) =>
                on.map(({ color, rings }) => ({
                  color,
                  rings: rings.map((r) => r.map(shift)),
                })),
              ),
            }
          : {}),
        ...(strip.front ? { front: strip.front } : {}),
      };
      copies.set(moved, copies.get(strip) ?? strip);
      strips.push(moved);
      owner.push(j);
    }
    x += g.width + GAP;
  });
  const width = Math.max(0, x - GAP);
  const preserveColors = glyphs.some((g) => g.preserveColors);
  return plan(
    {
      strips,
      width,
      height: EM,
      ...(preserveColors ? { preserveColors } : {}),
    },
    0,
    owner,
  );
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
      const ids = [
        root,
        ...Array.from({ length: root }, (_, k) => root - 1 - k),
      ];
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
    return chain(strip, root, 0, OPEN).map(
      ({ poly, pose, odd, color, print, crease, tree }, k) => {
        const c = center(poly);
        const [x, y] = turned(project(pose, c), [px, py], turn);
        return {
          poly,
          odd,
          along: along.get(i * 1e4 + k) ?? k,
          color,
          print,
          crease,
          tree,
          strip: {
            center: [x + sx, y + sy] as Point,
            turn,
            scale: 1,
            rot: [pose[0], pose[1], pose[2]] as Seed["strip"]["rot"],
          },
        };
      },
    );
  });
}

const arranged = new WeakMap<Layout, Map<string, Arrangement>>();
type Shape = Pick<Scene, "start" | "panelOrder" | "seed">;
const STRIP_SHAPE: Shape = {
  start: "strip",
  panelOrder: "along-strip",
  seed: 0,
};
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
    const pts = opened(strip, root, pivot, turn);
    const xs = pts.map((q) => q[0] + shift[0]),
      ys = pts.map((q) => q[1] + shift[1]);
    return [
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs),
      Math.max(...ys),
    ] as Box;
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
      strip: {
        center: [(x0 + x1) / 2, (y0 + y1) / 2],
        turn: 0,
        scale: 1,
        rot: I3,
      },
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
      to: [
        start.center[0] + c * dx - m * dy,
        start.center[1] + m * dx + c * dy,
      ],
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

const connected = (scene: Pick<Scene, "connection">) =>
  scene.connection !== "loose";
const grow = ([x0, y0, x1, y1]: Box, m: number): Box => [
  x0 - m,
  y0 - m,
  x1 + m,
  y1 + m,
];

/** The box panels of this glyph stay inside at every progress. */
export const envelope = (l: Layout, scene: Scene): Box =>
  connected(scene)
    ? grow(hingedPlan(l, scene).hull, scene.envelope)
    : envelopeOf(arrangement(l, scene), scene);

// The last frame asked for, so a cell's width and its drawing share one pass.
let lastFrame:
  { l: Layout; scene: Scene; key: string; out: Placed[] } | undefined;

/** Every panel at progress `t`, with the placement to draw it under. */
export function pieces(
  l: Layout,
  t: number | number[],
  scene: Scene,
): Placed[] {
  if (!connected(scene))
    return frame(arrangement(l, scene), unit(t as number), scene).map(
      (p, i) => ({
        ...p,
        panel: i,
        strip: 0,
      }),
    );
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
    return cellWidth(
      arrangement(l, scene),
      l.glyph.width,
      unit(t as number),
      scene,
    );
  let right = l.glyph.width;
  for (const { poly, pose, matrix } of pieces(l, t, scene))
    if (area(poly) > 1e-3)
      for (const q of poly)
        right = Math.max(right, place(matrix, project(pose, q))[0]);
  return right;
}

/** Apply a placement matrix to a point. */
export const place = ([a, b, c, d, e, f]: Matrix, [x, y]: Point): Point => [
  a * x + c * y + e,
  b * x + d * y + f,
];
