/**
 * The sheet method: one piece of paper in the shape of a letter, creased in a grid like a map.
 *
 * It opens from a small packet. The bands unfold first, outwards from the middle one, then the
 * left side swings out and the right one after it. The long straight edges are hemmed: turned
 * over once before the sheet is creased, so the other side of the paper shows along them.
 */
import { FillRule, differenceD, intersectD, type PathsD } from "clipper2-ts";
import type { Scene } from "./engine";
import { silhouette } from "./fill";
import { flat, rotateAboutEdge, type Joint, type Point, type Pose } from "./geometry";
import type { PolygonRegion } from "./mesh";

/** Colour on the front of a cell. Rings are filled even-odd. */
type Patch = { color: string; rings: Point[][] };

export type SheetCell = {
  row: number;
  /** -1 left, 0 middle, 1 right. */
  side: -1 | 0 | 1;
  /** The whole cell of the grid; the paper in it is `rings`. */
  frame: Point[];
  /** Filled even-odd. */
  rings: Point[][];
  print: Patch[];
  /** Hems lying on the front, showing the back of the paper. */
  hems: Point[][];
};

export type CreasedSheet = {
  cells: SheetCell[];
  rows: number;
  box: { x0: number; y0: number; x1: number; y1: number };
};

const PRECISION = 5;
/** Width of a hem, and the shortest edge that gets one (caps are 100 tall). */
const HEM = 8;
const HEMMED_EDGE = 26;
/** Pressed creases never open all the way: how far each stays bent, in radians. */
const SPRING_BACK = 0.12;
/** Each side turns for this share of the last step, the left one first, so they never meet. */
const TURN = 0.6;

const toPaths = (rings: Point[][]): PathsD => rings.map((r) => r.map(([x, y]) => ({ x, y })));
const toRings = (paths: PathsD): Point[][] => paths.map((p) => p.map(({ x, y }): Point => [x, y]));
const areaOf = (rings: Point[][]) =>
  Math.abs(
    rings.reduce(
      (sum, r) =>
        sum +
        r.reduce((s, [x, y], i) => {
          const [u, v] = r[(i + 1) % r.length];
          return s + (x * v - u * y) / 2;
        }, 0),
      0,
    ),
  );
const both = (a: Point[][], b: Point[][]) =>
  toRings(intersectD(toPaths(a), toPaths(b), FillRule.NonZero, PRECISION));
const without = (a: Point[][], b: Point[][]) =>
  b.length ? toRings(differenceD(toPaths(a), toPaths(b), FillRule.NonZero, PRECISION)) : a;

/** Mitred hems along the long straight edges that face up or to the right. */
function hemsOf(outline: Point[][]): Point[][] {
  const hems: Point[][] = [];
  for (const ring of outline)
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (long < HEMMED_EDGE) return;
      const [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      // The outline runs with the paper on its left as x turns to y.
      const [nx, ny] = [-uy, ux];
      if (ny - nx < 0.6) return;
      const inner = (p: Point, along: number): Point => [
        p[0] + nx * HEM + ux * along,
        p[1] + ny * HEM + uy * along,
      ];
      const hem = [a, b, inner(b, -HEM), inner(a, HEM)];
      if (areaOf(both([hem], outline)) < areaOf([hem]) * 0.995) return;
      hems.push(...without([hem], hems));
    });
  return hems;
}

/** Crease the paper these regions cover into bands about `band` high and three columns. */
export function creaseSheet(regions: PolygonRegion[], band: number, printed = false): CreasedSheet {
  const outline = silhouette(regions);
  const points = outline.flat();
  if (!points.length) return { cells: [], rows: 0, box: { x0: 0, y0: 0, x1: 0, y1: 0 } };
  const range = (axis: 0 | 1) =>
    points.reduce(([lo, hi], p) => [Math.min(lo, p[axis]), Math.max(hi, p[axis])], [Infinity, -Infinity]);
  const [[x0, x1], [y0, y1]] = [range(0), range(1)];
  const rows = Math.max(1, Math.round((y1 - y0) / band));
  const hems = printed ? [] : hemsOf(outline);
  const cells: SheetCell[] = [];
  for (let row = 0; row < rows; row++)
    for (const side of [-1, 0, 1] as const) {
      const [left, right] = [side + 1, side + 2].map((k) => x0 + ((x1 - x0) * k) / 3);
      const [top, bottom] = [row, row + 1].map((k) => y0 + ((y1 - y0) * k) / rows);
      const frame: Point[] = [[left, top], [right, top], [right, bottom], [left, bottom]];
      const rings = both(outline, [frame]);
      if (areaOf(rings) < 1e-3) continue;
      const print = printed
        ? regions.flatMap(({ outer, holes, color }) => {
            const part = color ? both(without([outer], holes), [frame]) : [];
            return color && part.length ? [{ color, rings: part }] : [];
          })
        : [];
      cells.push({ row, side, frame, rings, print, hems: hems.length ? both(hems, [frame]) : [] });
    }
  return { cells, rows, box: { x0, y0, x1, y1 } };
}

/** Turn paper about a crease that is `t` open. */
function bend(p: Pose, crease: Joint, t: number, way: 1 | -1, scene: Scene): Pose {
  const f = Math.min(1, Math.max(0, t));
  const shut = 1 - f * f * (3 - 2 * f);
  const most = (scene.angle * Math.PI) / 180;
  return rotateAboutEdge(p, crease, way * (SPRING_BACK + shut * (most - SPRING_BACK)));
}

/** Where every cell is at progress `t`, and its place in the pile where cells are pressed together. */
export function poseSheet({ cells, rows, box }: CreasedSheet, t: number, scene: Scene) {
  const { x0, x1, y0, y1 } = box;
  const mid = Math.floor(rows / 2);
  const opened = Math.min(1, Math.max(0, t)) * (mid + 1);
  const high = (y1 - y0) / rows;
  const bands: Pose[] = [];
  bands[mid] = flat;
  for (const dir of [1, -1])
    for (let i = mid + dir; i >= 0 && i < rows; i += dir) {
      const y = y0 + high * (dir > 0 ? i : i + 1);
      const k = Math.abs(i - mid);
      bands[i] = bend(bands[i - dir], [[x0, y], [x1, y]], opened - k + 1, k % 2 ? -1 : 1, scene);
    }
  return cells.map(({ row, side }) => {
    const band = bands[row];
    if (!side) return { pose: band, layer: -row * 5 };
    const x = x0 + ((x1 - x0) * (side < 0 ? 1 : 2)) / 3;
    const own = (opened - mid - (side < 0 ? 0 : 1 - TURN)) / TURN;
    const pose = bend(band, [[x, y0], [x, y1]], own, side < 0 ? 1 : -1, scene);
    // Both sides lie on the front of their band, the left one on top.
    return { pose, layer: -row * 5 + Math.sign(band[2][2]) * (side < 0 ? 2 : 1) };
  });
}
