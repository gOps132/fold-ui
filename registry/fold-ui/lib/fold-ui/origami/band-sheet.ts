import { flat, map, rotateAboutEdge, type Joint, type Point, type Pose } from "./geometry";
import { SPECK, pierces, sheetOf } from "./fold-order";
import type { PaperTime, SheetFold } from "./fold-timing";
import { signedArea } from "./paint-order";
import {
  FoldableSheet,
  applyIso,
  composeIso,
  isoToFlatPose,
  reflectIso,
  smoothStep,
  type Iso2,
  type SheetFace,
  type ShownFace,
} from "./foldable-sheet";

export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];

export const along = (p: Point, d: Point, k: number): Point => [p[0] + d[0] * k, p[1] + d[1] * k];

export const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export const unit = (v: Point): Point => {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
};

// ---- Creases ---------------------------------------------------------------

/** Flat crease across the strip: x on the y = 0 side and on the y = width side. */
export type Crease = { x0: number; x1: number; /** Quarter fold: into a wall (down) or out of it. */ wall?: 1 | -1 };

export type BandPlan = {
  width: number;
  length: number;
  creases: Crease[];
  /** Flat strip -> folded plane for every piece (creases.length + 1). */
  isos: Iso2[];
  /** How far each piece lies below the first one; walls hold the height they start at. */
  drop: number[];
  wall: boolean[];
  /**
   * The first and last piece of a run that folds in front of what came before instead of behind it,
   * where that keeps the back of the paper out of sight. Only routes without walls have one.
   */
  front?: [number, number];
};

/** The height of all walls together once they are pressed, as a share of the figure's longer side. */
const PRESSED_HEIGHT = 0.1;

/** The most folds spent on pressing walls. */
const MOST_LEGS = 1600;

/**
 * Pleats every wall down to a sliver, so the parts it joins end up almost on one level. The new
 * creases run along the wall, which leaves the figure as it was from above. A wall gets an odd number
 * of legs: down, up and down again, so the paper reaches the far part the same way up.
 */
function pressWalls(plan: BandPlan): BandPlan {
  const falls = plan.wall.map((wall, k) => (wall ? plan.drop[k + 1] - plan.drop[k] : 0));
  const roots = falls.reduce((sum, fall) => sum + Math.sqrt(fall), 0);
  if (!roots) return plan;
  const points = bandPieces(plan).flat();
  const size = Math.max(...([0, 1] as const).map((k) => {
    const along = points.map((p) => p[k]);
    return along.reduce((a, b) => Math.max(a, b)) - along.reduce((a, b) => Math.min(a, b));
  }));
  // Sharing the legs out by the root of the fall gives the least height for their number.
  const each = Math.min(roots / (PRESSED_HEIGHT * size), MOST_LEGS / roots);
  const pressed: BandPlan = { ...plan, creases: [], isos: [], drop: [], wall: [], front: undefined };
  let level = 0;
  plan.isos.forEach((iso, k) => {
    const legs = plan.wall[k] ? 2 * Math.ceil((Math.sqrt(falls[k]) * each - 1) / 2) + 1 : 1;
    for (let leg = 0; leg < legs; leg++) {
      pressed.isos.push(iso);
      pressed.wall.push(plan.wall[k]);
      pressed.drop.push(level);
      if (leg === legs - 1) continue;
      const [from, to] = [plan.creases[k - 1], plan.creases[k]];
      const share = (leg + 1) / legs;
      pressed.creases.push({ x0: from.x0 + (to.x0 - from.x0) * share, x1: from.x1 + (to.x1 - from.x1) * share });
    }
    level += falls[k] / legs;
    if (k < plan.creases.length) pressed.creases.push(plan.creases[k]);
  });
  return pressed;
}

/** Folded outline of every piece in target units. Walls are seen edge-on and have none. */
export function bandPieces(plan: BandPlan): Point[][] {
  const cuts = [{ x0: 0, x1: 0 }, ...plan.creases, { x0: plan.length, x1: plan.length }];
  return plan.isos.flatMap((T, k) =>
    plan.wall[k] ? [] : [(
      [
        [cuts[k].x0, 0],
        [cuts[k + 1].x0, 0],
        [cuts[k + 1].x1, plan.width],
        [cuts[k].x1, plan.width],
      ] as Point[]
    ).map((p) => applyIso(T, p))],
  );
}

// ---- Sheet -----------------------------------------------------------------

const mulPose = (a: Pose, b: Pose): Pose => {
  const v = (p: Pose[0]): Pose[0] => [
    a[0][0] * p[0] + a[1][0] * p[1] + a[2][0] * p[2],
    a[0][1] * p[0] + a[1][1] * p[1] + a[2][1] * p[2],
    a[0][2] * p[0] + a[1][2] * p[1] + a[2][2] * p[2],
  ];
  const o = v(b[3]);
  return [v(b[0]), v(b[1]), v(b[2]), [o[0] + a[3][0], o[1] + a[3][1], o[2] + a[3][2]]];
};

/** Share of the timeline spent pleating the square into the band. */
export const PLEAT_SHARE = 0.4;

/** Share of the timeline spent pressing the walls flat, once every part lies in its place. */
const PRESS_SHARE = 0.06;

type BandFace = SheetFace & { ply: number; piece: number };

/**
 * Rows of an accordion that turns a sheet of this height into a band of width `w`.
 * The count is odd, so the band has the paper's face on top and its back underneath.
 * Both outer pleats reach from edge to edge; the ones in between are a little narrower.
 * `rises[j]` is where pleat `j` starts across the band. Neither list is a running sum: over
 * hundreds of pleats the rounding would add up and open the creases by a hair.
 */
function pleatRows(height: number, w: number): { rows: number[]; rises: number[] } {
  const n = height / w;
  if (n <= 1 + 1e-6) return { rows: [0, height], rises: [0] };
  if (n <= 2) return { rows: [0, w, height], rises: [0, w] };
  if (n < 3 - 1e-6) return { rows: [0, w, 2 * w, height], rises: [0, w, 0] };
  const count = 2 * Math.ceil((n - 1) / 2 - 1e-6) + 1;
  const down = (height - w) / (count - 1);
  const up = count > 3 ? (height - 3 * w) / (count - 3) : 0;
  const rows = [0];
  const rises = [0];
  for (let j = 1; j < count; j++) {
    const pairs = Math.floor((j - 1) / 2);
    const odd = j % 2;
    rows.push(w + pairs * (down + up) + (odd ? 0 : down));
    rises.push(w - pairs * (down - up) - (odd ? 0 : down));
  }
  return { rows: [...rows, height], rises };
}

/** One uncut square pleated into a band, then folded along a route. */
export class BandSheet extends FoldableSheet {
  /** The two outer plies of every piece: all the paper that shows once the band is pressed flat. */
  private readonly shell: BandFace[];
  /** The outer plies shown before walls are pressed (one tall panel per wall) and after (every leg). */
  private readonly unpressed: { face: number; poly: Point[]; crease?: Joint }[];
  private readonly pressed: { face: number; poly: Point[] }[];
  /** Every face, inner plies included. Built on first use: a slim band has tens of thousands. */
  private made: BandFace[] | null = null;
  private readonly cuts: { x0: number; x1: number }[];
  private readonly settled: Pose[];
  private readonly turned: number[];
  /** How far down the pile each piece lies; 0 is uppermost. */
  private readonly depth: number[];
  private readonly plan: BandPlan;
  /** What the band was built from. A saved fold builds it from this again. */
  readonly builtFrom: { rect: Rect; route: BandPlan };
  /** Every wall as its first leg and how many legs it has. */
  private readonly standing: { piece: number; legs: number }[] = [];
  /** When the last turn is done. Only the pressing of the walls comes after it. */
  readonly turnsEnd: number;
  /** Length of the sheet along the band, and its height across the pleats. */
  private readonly side: number;
  private readonly height: number;
  /** Sheet standing square on its first corner -> sheet as given, and back. */
  private readonly frame: Iso2;
  private readonly unframe: Iso2;
  private readonly plies: number;
  private readonly band: number;
  /** Where every pleat starts on the sheet, measured across the pleats, and the far edge last. */
  private readonly rows: number[];
  /** Where every pleat starts across the band. */
  private readonly rises: number[];
  private readonly flatCreases: Joint[];
  private readonly finals: Iso2[];
  /** Signed angle of every crease between piece k and k + 1: half turns, or quarter turns at walls. */
  private readonly bends: number[] = [];
  private readonly root: number;
  /** Direction of the pleated strip on the table, and how far the root piece turns from it. */
  private readonly tilt: number;
  private readonly heading: number;
  /** True when parts of the figure are joined by vertical walls. */
  readonly walls: boolean;
  /** Which of `folds()` turns each crease between pieces. */
  readonly turnOf: number[];
  /** The turns on each side of the piece that stays put, from there outwards. */
  readonly arms: number[][];
  private readonly start: Point;
  private readonly finish: Point;

  constructor(sheetPoly: Point[], rect: Rect, route: BandPlan) {
    super(sheetPoly);
    this.builtFrom = { rect, route };
    const plan = pressWalls(route);
    const { side, height, centre, frame } = rect;
    const [ca, sa, , , ox, oy] = frame;
    this.side = side;
    this.height = height;
    this.frame = frame;
    this.unframe = [ca, -sa, sa, ca, -(ca * ox + sa * oy), sa * ox - ca * oy];
    this.plan = plan;
    this.start = centre;
    this.finish = centre;
    const scale = side / plan.length;
    const w = plan.width * scale;
    this.band = w;
    const { rows, rises } = pleatRows(height, w);
    this.plies = rows.length - 1;
    this.rows = rows;
    this.rises = rises;

    // Similarity from route units to the final position on the table.
    const all = bandPieces(plan).flat();
    const mid = (k: 0 | 1) =>
      (Math.min(...all.map((p) => p[k])) + Math.max(...all.map((p) => p[k]))) / 2;
    const [tx, ty] = [centre[0] - mid(0) * scale, centre[1] - mid(1) * scale];
    // Pieces after an odd number of turns show their other side. Walls keep the side they came with.
    const turned = [0];
    // Pieces lie behind one another, except a run in front: its last piece is uppermost of all.
    const [first, last] = plan.front ?? [0, 0];
    this.depth = plan.isos.map((_, k) => (k > last ? k : k >= first ? last - k : k + last - first + 1));
    plan.creases.forEach((c, k) => {
      // The next piece swings behind this one, or in front of it where the run has it.
      const down = (turned[k] ? -1 : 1) * (this.depth[k + 1] < this.depth[k] ? -1 : 1);
      this.bends.push(c.wall ? (down * c.wall * Math.PI) / 2 : down * Math.PI);
      turned.push(c.wall ? turned[k] : 1 - turned[k]);
    });
    plan.wall.forEach((wall, k) => {
      if (wall && plan.wall[k - 1]) this.standing[this.standing.length - 1].legs++;
      else if (wall) this.standing.push({ piece: k, legs: 1 });
    });
    this.turnsEnd = this.standing.some(({ legs }) => legs > 1) ? 1 - PRESS_SHARE : 1;
    // The middle of the route, whatever the number of legs its walls have.
    let place = -1;
    const places = plan.wall.map((wall, k) => (wall && plan.wall[k - 1] ? place : ++place));
    this.root = turned.reduce(
      (r, t, k) => (!t && !plan.wall[k] && Math.abs(places[k] - place / 2) < Math.abs(places[r] - place / 2) ? k : r),
      0,
    );
    const [a, b, c, d, e, f] = plan.isos[this.root];
    // The strip lies along the sheet's own edge at first and turns the short way round.
    this.tilt = Math.atan2(sa, ca);
    const turn = Math.atan2(b, a) - this.tilt;
    this.heading = turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI));

    const cuts = [
      { x0: 0, x1: 0 },
      ...plan.creases.map((c) => ({ x0: c.x0 * scale, x1: c.x1 * scale })),
      { x0: side, x1: side },
    ];
    this.cuts = cuts;
    this.turned = turned;
    this.flatCreases = cuts.slice(1, -1).map((c) => [
      [c.x0, 0],
      [c.x1, w],
    ]);
    // Chained from the flat creases themselves, so neighbours agree along each crease to rounding.
    this.finals = [];
    this.finals[this.root] = [a, b, c, d, e * scale + tx, f * scale + ty];
    // A wall takes up paper between its two parallel creases, so what follows it slides back.
    const across = (k: number, sign: 1 | -1): Iso2 => {
      const n = unit([w, cuts[k + 1].x0 - cuts[k + 1].x1]);
      const depth = (cuts[k + 1].x0 - cuts[k].x0) * n[0] * sign;
      return [1, 0, 0, 1, n[0] * depth, n[1] * depth];
    };
    const same: Iso2 = [1, 0, 0, 1, 0, 0];
    for (let k = this.root; k < this.flatCreases.length; k++)
      this.finals[k + 1] = composeIso(
        this.finals[k],
        plan.wall[k] ? across(k, -1) : plan.wall[k + 1] ? same : reflectIso(this.flatCreases[k]),
      );
    for (let k = this.root - 1; k >= 0; k--)
      this.finals[k] = composeIso(
        this.finals[k + 1],
        plan.wall[k + 1] ? across(k + 1, 1) : plan.wall[k] ? same : reflectIso(this.flatCreases[k]),
      );
    const lower = (pose: Pose, z: number): Pose => [pose[0], pose[1], pose[2], [pose[3][0], pose[3][1], pose[3][2] - z]];
    const settled = this.finals.map((iso, k) => lower(isoToFlatPose(iso), plan.drop[k] * scale));
    plan.wall.forEach((wall, k) => {
      if (wall) settled[k] = rotateAboutEdge(settled[k - 1], this.flatCreases[k - 1], this.bends[k - 1]);
    });
    this.settled = settled;
    this.walls = plan.wall.some(Boolean);
    // A wall is folded up and back down in one go, unless it is the piece everything hangs from.
    let fold = this.plies > 1 ? 0 : -1;
    this.turnOf = this.flatCreases.map((_, k) => (k && plan.wall[k] && k !== this.root ? fold : ++fold));
    this.arms = [this.turnOf.slice(this.root), this.turnOf.slice(0, this.root).reverse()].map((arm) => [...new Set(arm)]);
    this.steps = [0, 1].map((k) => ({
      line: k ? this.flatCreases[0] ?? [[0, 0], [0, w]] : [[0, w], [side, w]],
      angle: Math.PI,
      foldBehind: true,
      weight: 1,
      window: k ? [PLEAT_SHARE, 1] : [0, PLEAT_SHARE],
      wave: k,
    }));

    this.shell = this.finals.flatMap((_, k) =>
      [...new Set([0, this.plies - 1])].flatMap((j) => this.faceAt(k, j) ?? []),
    );
    const legs = new Map(this.standing.map((s) => [s.piece, s.legs]));
    this.pressed = this.shell.map(({ sheetPoly }, face) => ({ face, poly: sheetPoly }));
    this.unpressed = this.shell.flatMap(({ ply, piece, sheetPoly }, face) => {
      if (!plan.wall[piece]) return { face, poly: sheetPoly };
      const count = legs.get(piece);
      if (!count) return [];
      return {
        face,
        poly: this.panel(piece, piece + count, ply),
        crease: piece < this.root && count > 1 ? this.rail(piece + count, ply) : undefined,
      };
    });
  }

  /** Eased progress of the pleats, of the turns and of pressing the walls. */
  private progress(u: number): [number, number, number] {
    const share = (from: number, to: number) => smoothStep(Math.min(1, Math.max(0, (u - from) / (to - from))));
    return [share(0, PLEAT_SHARE), share(PLEAT_SHARE, this.turnsEnd), this.turnsEnd < 1 ? share(this.turnsEnd, 1) : 0];
  }

  /**
   * The outside of the strip. A wall is a single panel until it is pressed. After that every leg
   * shows, as each one carries the paper a little further towards the next part.
   */
  private outer(press: number): { face: number; poly: Point[]; crease?: Joint }[] {
    return press > 0 ? this.pressed : this.unpressed;
  }

  /** Whether the paper reaches across the whole band. A short, wide route asks for more than a slim strip has. */
  get full(): boolean {
    return this.height >= this.band * (1 - 1e-6);
  }

  private onSheet(p: Point): Point {
    return applyIso(this.frame, p);
  }

  /** Where cut `c` crosses ply `j`, shared exactly with the plies above and below. */
  private rail(c: number, j: number): Joint {
    const w = this.band;
    const { x0, x1 } = this.cuts[c];
    const [lo, hi] = [this.rows[j], this.rows[j + 1]];
    const x = (row: number) => {
      const y = this.rises[j] + (j % 2 ? lo - row : row - lo);
      if (y <= 1e-12 * w) return x0;
      if (y >= w * (1 - 1e-12)) return x1;
      return x0 + ((x1 - x0) * y) / w;
    };
    return [
      this.onSheet([x(lo), lo]),
      this.onSheet([x(hi), hi]),
    ];
  }

  /** The paper of ply `j` between two cuts. */
  private panel(first: number, last: number, j: number): Point[] {
    const [from, to] = [this.rail(first, j), this.rail(last, j)];
    const quad = [from[0], to[0], to[1], from[1]];
    return quad.filter((p, i) => dist(p, quad[(i + 3) % 4]) > 1e-9);
  }

  /** The paper of ply `j` in piece `k`; null when the last, partial ply misses the piece. */
  private faceAt(k: number, j: number): BandFace | null {
    const { plies, turned, depth, plan } = this;
    const poly = this.panel(k, k + 1, j);
    if (poly.length < 3) return null;
    const pose = mulPose(this.settled[k], isoToFlatPose(this.plyIso(j)));
    return {
      id: k * plies + j,
      ply: j,
      piece: k,
      sheetPoly: poly,
      curPoly: poly.map((p) => {
        const [x, y] = map(pose, p);
        return [x, y];
      }),
      iso: composeIso(this.finals[k], this.plyIso(j)),
      pose,
      edgeOn: plan.wall[k],
      covered: j > 0 && j < plies - 1,
      layer: -(depth[k] * plies + (turned[k] ? plies - 1 - j : j)),
      flipped: (j + turned[k]) % 2 === 1,
      history: [...(j ? [0] : []), ...(k ? [1] : [])],
    };
  }

  override get faces(): SheetFace[] {
    return this.all();
  }
  /** The band builds its own faces; the single face of the plain sheet is not kept. */
  override set faces(_: SheetFace[]) {}

  private all(): BandFace[] {
    if (!this.made) {
      const color = new Map(this.shell.map((f) => [f.piece, f.color]));
      this.made = this.finals.flatMap((_, k) =>
        Array.from({ length: this.plies }, (_, j) => this.faceAt(k, j)).flatMap((f) =>
          f ? { ...f, color: color.get(k) } : [],
        ),
      );
    }
    return this.made;
  }

  override get outside(): SheetFace[] {
    return this.shell;
  }

  override get faceCount(): number {
    return this.plies * this.finals.length;
  }

  /** Links along the band, from the root piece outwards. */
  override outsideTree() {
    const index = new Map(this.shell.map((f, i) => [`${f.piece},${f.ply}`, i]));
    const link = this.shell.map((f): { parent: number; crease: Joint; depth: number } => {
      const step = Math.sign(this.root - f.piece);
      const parent = step ? index.get(`${f.piece + step},${f.ply}`) : f.ply ? index.get(`${f.piece},0`) : -1;
      const crease: Joint = step
        ? this.rail(step > 0 ? f.piece + 1 : f.piece, f.ply)
        : [f.sheetPoly[0], f.sheetPoly[1]];
      return { parent: parent ?? -1, crease, depth: Math.abs(this.root - f.piece) + (f.ply ? 1 : 0) };
    });
    return {
      parent: link.map((l) => l.parent),
      crease: link.map((l) => l.crease),
      depth: link.map((l) => l.depth),
    };
  }

  /** Sheet -> pleated strip for ply `j`. */
  private plyIso(j: number): Iso2 {
    // Even plies run up across the band, odd ones run back down.
    const [row, rise] = [this.rows[j], this.rises[j]];
    const lift: Iso2 = j % 2 ? [1, 0, 0, -1, 0, rise + row] : [1, 0, 0, 1, 0, rise - row];
    return composeIso(lift, this.unframe);
  }

  override assignStepWindows(): void {
    // Timing is analytic: pleat first, then every turn together.
  }

  /** The pleats all at once, then every turn along the strip. */
  override folds(): SheetFold[] {
    const across = (y: number): Joint => [this.onSheet([0, y]), this.onSheet([this.side, y])];
    const folds: SheetFold[] = [];
    if (this.plies > 1)
      folds.push({ kind: "pleat", creases: this.rows.slice(1, -1).map(across), start: 0, length: PLEAT_SHARE });
    this.turnOf.forEach((at, k) => {
      if (this.plan.wall[k] && this.plan.wall[k + 1]) return;
      const wall = this.plan.wall[k] || this.plan.wall[k + 1];
      folds[at] ??= { kind: wall ? "wall" : "turn", creases: [], start: PLEAT_SHARE, length: this.turnsEnd - PLEAT_SHARE };
      for (let j = 0; j < this.plies; j++) folds[at].creases.push(this.rail(k + 1, j));
    });
    return folds;
  }

  /** Whether no piece of the strip passes through another at this moment. */
  isClear({ t, turns }: PaperTime): boolean {
    const [p, q, press] = this.progress(t);
    if (q <= 0) return true;
    const { plies, pieces } = this.motion(p, q, press, 1, turns);
    const poses = pieces.map((piece) => mulPose(piece, plies[0]));
    const panels = this.outer(press).flatMap(({ face, poly }) => {
      const { ply, piece } = this.shell[face];
      const area = Math.abs(signedArea(poly));
      return ply || area < SPECK ? [] : [sheetOf(poly, poses[piece], Math.sqrt(2 * area))];
    });
    return panels.every((a, i) => panels.slice(0, i).every((b) => !pierces(a, b)));
  }

  /** How far a piece has turned over the crease that leads to it. */
  private turnedBy(piece: number, q: number, turns?: number[]) {
    if (piece === this.root) return 0;
    return turns ? turns[piece > this.root ? piece - 1 : piece] : q;
  }

  /** The fold angle setting opens the turns only: the pleats are what makes the band, so they always press flat. */
  override evaluatePoses(t: number, angleScale = 1, turns?: number[]) {
    const u = Math.min(1, Math.max(0, t));
    const faces = this.all();
    if (u <= 0)
      return {
        poses: faces.map(() => flat),
        foldAmounts: faces.map(() => 0),
        layers: faces.map(() => 0),
      };
    const [p, q, press] = this.progress(u);
    const layers = faces.map((f) => (q > 0 ? f.layer : -f.ply));
    const foldAmounts = faces.map(({ ply, piece }) =>
      Math.max(ply ? p : 0, this.turnedBy(piece, q, turns) * angleScale),
    );
    if (u >= 1 && Math.abs(angleScale - 1) < 1e-9)
      return { poses: faces.map((f) => f.pose), foldAmounts, layers };
    const { plies, pieces } = this.motion(p, q, press, angleScale, turns);
    return {
      poses: faces.map(({ ply, piece }) => mulPose(pieces[piece], plies[ply])),
      foldAmounts,
      layers,
    };
  }

  /**
   * The paper a viewer can see at `t`. While pleating every ply is one flat rectangle; once the
   * band is pressed flat only its two outer plies show.
   */
  override evaluateShown(t: number, angleScale = 1, turns?: number[]): ShownFace[] {
    const u = Math.min(1, Math.max(0, t));
    const [p, q, press] = this.progress(u);
    if (q <= 0) {
      const { plies, pieces } = this.motion(p, q, press, 1);
      const row = (y: number): Joint => {
        const at = this.rows[y];
        return [this.onSheet([0, at]), this.onSheet([this.side, at])];
      };
      const inner = Math.max(0, this.shell.findIndex((f) => f.ply > 0));
      return plies.map((ply, j) => ({
        face: j ? inner : 0,
        poly: [...row(j), ...(row(j + 1).reverse() as Joint)],
        pose: u <= 0 ? flat : mulPose(pieces[this.root], ply),
        crease: row(j),
        foldAmount: j ? p : 0,
        layer: u <= 0 ? 0 : -j,
        pleat: true,
      }));
    }
    const still = u >= 1 && Math.abs(angleScale - 1) < 1e-9;
    const { plies, pieces } = still ? { plies: [], pieces: [] } : this.motion(p, q, press, angleScale, turns);
    // A pressed piece is a closed packet: its top ply shows from above only, its bottom ply from
    // below only. They lie in one plane, so painting both would let the wrong one through.
    const last = this.plies - 1;
    const closed = last > 0 && this.rows[last + 1] - this.rows[last] > this.band * (1 - 1e-6);
    const outward = (ply: number) => (closed ? (ply && ply % 2 === 0 ? -1 : 1) : undefined);
    return this.outer(press * angleScale).map(({ face, poly, crease }) => {
      const { ply, piece, pose, layer, flipped } = this.shell[face];
      return {
        face,
        poly,
        pose: still ? pose : mulPose(pieces[piece], plies[ply]),
        crease,
        foldAmount: Math.max(ply ? 1 : 0, this.turnedBy(piece, q, turns) * angleScale),
        layer,
        outward: outward(ply),
        stack: flipped ? -1 : 1,
      };
    });
  }

  /**
   * Poses of every ply in the strip and of every piece of the strip on the table. `turns` says how
   * far each crease has turned when they do not all turn together.
   */
  private motion(
    p: number,
    q: number,
    press: number,
    angleScale: number,
    turns?: number[],
  ): { plies: Pose[]; pieces: Pose[] } {
    // Accordion: even plies stay parallel to the table, odd plies swing over.
    const swing = Math.PI * p;
    const plies: Pose[] = [];
    if (p >= 1) {
      for (let j = 0; j < this.plies; j++) plies.push(isoToFlatPose(this.plyIso(j)));
    } else {
      let pose = isoToFlatPose(this.unframe);
      for (let j = 0; j < this.plies; j++) {
        plies.push(pose);
        const y = this.rows[j + 1];
        pose = rotateAboutEdge(pose, [this.onSheet([0, y]), this.onSheet([1, y])], j % 2 ? swing : -swing);
      }
    }

    // Turns: each piece folds down behind the one before it, or in front of it where `front` has it.
    // Chained outward from the root so rounding never builds up along the whole band.
    const angles = this.bends.map((bend, k) => bend * (turns ? turns[k] : q) * angleScale);
    // Pressing turns every second leg of a wall half over. The legs between lean the other way just
    // enough to keep the far part from moving sideways, so it only comes straight up. The legs never
    // leave the space between the two parts, where there is no other paper.
    for (const { piece, legs } of this.standing) {
      if (legs < 2) continue;
      const over = Math.sign(this.bends[piece]) * Math.PI * press * angleScale;
      const lean = -Math.asin((Math.sin(over) * (legs - 1)) / (legs + 1));
      angles[piece - 1] += lean;
      for (let leg = 1; leg < legs; leg++) angles[piece + leg - 1] = leg % 2 ? over - lean : lean - over;
      angles[piece + legs - 1] -= lean;
    }
    const a = this.tilt + this.heading * q;
    const pieces: Pose[] = [];
    pieces[this.root] = [
      [Math.cos(a), Math.sin(a), 0],
      [-Math.sin(a), Math.cos(a), 0],
      [0, 0, 1],
      [0, 0, 0],
    ];
    for (let k = this.root; k < this.flatCreases.length; k++)
      pieces[k + 1] = angles[k] ? rotateAboutEdge(pieces[k], this.flatCreases[k], angles[k]) : pieces[k];
    for (let k = this.root - 1; k >= 0; k--)
      pieces[k] = angles[k] ? rotateAboutEdge(pieces[k + 1], this.flatCreases[k], -angles[k]) : pieces[k + 1];

    // Keep the paper centred and under the table top. The turns start once the band is pressed
    // flat, so before that every ply is one rectangle and after it all plies coincide.
    let [x0, y0, x1, y1, top] = [Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const reach = (pose: Pose, poly: Point[], xy = true) => {
      for (const pt of poly) {
        const [x, y, z] = map(pose, pt);
        if (xy) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
        top = Math.max(top, z);
      }
    };
    if (q > 0) {
      for (const { face, poly } of this.outer(press * angleScale)) {
        const { ply, piece } = this.shell[face];
        if (!ply) reach(mulPose(pieces[piece], plies[0]), poly, !(q >= 1 && this.plan.wall[piece]));
      }
    } else
      plies.forEach((ply, j) => {
        const [lo, hi] = [this.rows[j], this.rows[j + 1]];
        const corners: Point[] = [[0, lo], [this.side, lo], [this.side, hi], [0, hi]];
        reach(mulPose(pieces[this.root], ply), corners.map((p) => this.onSheet(p)));
      });
    const dx = this.start[0] + (this.finish[0] - this.start[0]) * q - (x0 + x1) / 2;
    const dy = this.start[1] + (this.finish[1] - this.start[1]) * q - (y0 + y1) / 2;
    return {
      plies,
      pieces: pieces.map(([r, s, m, o]): Pose => [r, s, m, [o[0] + dx, o[1] + dy, o[2] - top]]),
    };
  }
}

export type Rect = { side: number; height: number; centre: Point; frame: Iso2 };

/** Size, centre and direction of a rectangular sheet at any angle; null for other outlines. */
export function rectOf(poly: Point[]): Rect | null {
  if (poly.length !== 4) return null;
  const edges = poly.map((p, i) => sub(poly[(i + 1) % 4], p));
  const lengths = edges.map((e) => Math.hypot(...e));
  const longest = Math.max(...lengths);
  if (!(Math.min(...lengths) > 1e-6)) return null;
  const near = (a: Point, b: Point) => Math.hypot(a[0] + b[0], a[1] + b[1]) < 1e-9 * longest;
  const upright = Math.abs(edges[0][0] * edges[1][0] + edges[0][1] * edges[1][1]) < 1e-9 * longest ** 2;
  if (!upright || !near(edges[0], edges[2]) || !near(edges[1], edges[3])) return null;
  // The band runs along a longest edge, the one that points most to the right.
  let at = -1;
  edges.forEach((e, i) => {
    if (lengths[i] > longest * (1 - 1e-9) && (at < 0 || e[0] > edges[at][0] + 1e-9)) at = i;
  });
  const clockwise = edges[0][0] * edges[1][1] - edges[0][1] * edges[1][0] < 0;
  const [c, s] = unit(edges[at]);
  // Rows of pleats stack up to the left of that edge, so start from the far side of a clockwise sheet.
  const corner = clockwise ? poly[(at + 3) % 4] : poly[at];
  return {
    side: lengths[at],
    height: lengths[(at + 1) % 4],
    centre: [(poly[0][0] + poly[2][0]) / 2, (poly[0][1] + poly[2][1]) / 2],
    frame: [c, s, -s, c, ...corner],
  };
}
