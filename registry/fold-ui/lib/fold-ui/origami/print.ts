/**
 * Colours printed on the sheet.
 *
 * Real paper needs no crease where its print changes colour. So a target with several colours is
 * folded from its outline alone, and each colour is then transferred to the paper that ends up
 * under it. On the flat sheet the print is scattered in pieces; folding brings them together.
 */
import {
  EndType,
  FillRule,
  JoinType,
  differenceD,
  inflatePathsD,
  intersectD,
  unionD,
  type PathD,
  type PathsD,
} from "clipper2-ts";
import { map, type Point } from "./geometry";
import { ringSignedArea, type PolygonRegion } from "./mesh";
import type { FoldableSheet } from "./uncut";

/** One patch of colour on the sheet. Rings are in flat sheet coordinates, filled even-odd. */
export type Print = {
  rings: Point[][];
  /** Unset: bare paper. */
  color?: string;
  /** The side of the sheet it is printed on: 1 for its own upper side, -1 for the lower. */
  side: 1 | -1;
  box: [number, number, number, number];
};

const PRECISION = 5;
const toPath = (ring: Point[]): PathD => ring.map(([x, y]) => ({ x, y }));
const toRing = (path: PathD): Point[] => path.map(({ x, y }) => [x, y]);

function boxOf(rings: Point[][]): Print["box"] {
  const box: Print["box"] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const ring of rings)
    for (const [x, y] of ring) {
      if (x < box[0]) box[0] = x;
      if (y < box[1]) box[1] = y;
      if (x > box[2]) box[2] = x;
      if (y > box[3]) box[3] = y;
    }
  return box;
}

const apart = (a: Print["box"], b: Print["box"]) =>
  a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1];

const solid = (r: PolygonRegion): PathsD =>
  differenceD([toPath(r.outer)], r.holes.map(toPath), FillRule.NonZero, PRECISION);

function inside([x, y]: Point, ring: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

export const manyColours = (regions: PolygonRegion[]): boolean =>
  new Set(regions.map((r) => r.color)).size > 1;

/** What the regions cover together, without colours. Hairline gaps between neighbours are closed. */
export function outlineOf(regions: PolygonRegion[]): PolygonRegion[] {
  const box = boxOf(regions.map((r) => r.outer));
  const gap = Math.max(box[2] - box[0], box[3] - box[1]) * 0.002;
  const grow = (paths: PathsD, by: number) =>
    inflatePathsD(paths, by, JoinType.Miter, EndType.Polygon, 3, PRECISION);
  const joined = unionD(regions.flatMap(solid), FillRule.NonZero, PRECISION);
  const rings = grow(grow(joined, gap), -gap).map(toRing).filter((r) => r.length > 2);
  const total = Math.abs(rings.reduce((sum, r) => sum + ringSignedArea(r), 0));
  const kept = rings.filter((r) => Math.abs(ringSignedArea(r)) > total * 1e-4);
  const largest = kept.reduce<Point[] | undefined>(
    (a, b) => (!a || Math.abs(ringSignedArea(b)) > Math.abs(ringSignedArea(a)) ? b : a),
    undefined,
  );
  if (!largest) return regions.map(({ outer, holes }) => ({ outer, holes }));
  const way = Math.sign(ringSignedArea(largest));
  const outers = kept.filter((r) => Math.sign(ringSignedArea(r)) === way);
  const result: PolygonRegion[] = outers.map((outer) => ({ outer, holes: [] }));
  // An island inside a hole is an outline of its own, so a hole goes to the smallest one around it.
  const bySize = [...result].sort(
    (a, b) => Math.abs(ringSignedArea(a.outer)) - Math.abs(ringSignedArea(b.outer)),
  );
  for (const hole of kept)
    if (Math.sign(ringSignedArea(hole)) !== way)
      bySize
        .find(
          (r) =>
            Math.abs(ringSignedArea(r.outer)) > Math.abs(ringSignedArea(hole)) &&
            inside(hole[0], r.outer),
        )
        ?.holes.push(hole);
  return result;
}

/** The scale and shift that took `from` to `to`, ring for ring. */
export function placement(from: PolygonRegion[], to: PolygonRegion[]): (p: Point) => Point {
  const [a, b] = [boxOf(from.map((r) => r.outer)), boxOf(to.map((r) => r.outer))];
  const k = Math.max(b[2] - b[0], b[3] - b[1]) / Math.max(a[2] - a[0], a[3] - a[1], 1e-9);
  return ([x, y]) => [b[0] + (x - a[0]) * k, b[1] + (y - a[1]) * k];
}

export const placed = (regions: PolygonRegion[], at: (p: Point) => Point): PolygonRegion[] =>
  regions.map((r) => ({ outer: r.outer.map(at), holes: r.holes.map((h) => h.map(at)), color: r.color }));

/** Transfer `regions`, lying over the folded figure, onto the paper that shows there. */
export function printOn(sheet: FoldableSheet, regions: PolygonRegion[]): Print[] {
  const inks = regions.map((r) => ({ paths: solid(r), color: r.color, box: boxOf([r.outer]) }));
  const prints: Print[] = [];
  for (const face of sheet.outside) {
    if (face.edgeOn || face.covered) continue;
    const over = (p: Point): Point => {
      const [x, y] = map(face.pose, p);
      return sheet.toAligned([x, y]);
    };
    const [o, u, v] = [over([0, 0]), over([1, 0]), over([0, 1])];
    const [a, b, c, d] = [u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1]];
    // The fold only turns and mirrors a flat face, so its inverse is the transpose.
    const back = ([x, y]: Point): Point => [
      (x - o[0]) * a + (y - o[1]) * b,
      (x - o[0]) * c + (y - o[1]) * d,
    ];
    const shape = face.sheetPoly.map(over);
    const box = boxOf([shape]);
    for (const ink of inks) {
      if (apart(ink.box, box)) continue;
      const rings = intersectD(ink.paths, [toPath(shape)], FillRule.NonZero, PRECISION)
        .map((path) => toRing(path).map(back))
        .filter((r) => r.length > 2);
      if (!rings.length) continue;
      prints.push({ rings, color: ink.color, side: face.pose[2][2] < 0 ? -1 : 1, box: boxOf(rings) });
    }
  }
  return prints;
}

/** Prints that can lie on `poly`, a piece of the flat sheet showing `side`. */
export function printsOn(prints: readonly Print[], poly: Point[], side: 1 | -1): Print[] {
  const box = boxOf([poly]);
  return prints.filter((p) => p.side === side && !apart(p.box, box));
}

/** `poly` (convex) with every edge moved out by `by`, so that prints meet without a crack. */
export function swell(poly: Point[], by: number): Point[] {
  const turn = Math.sign(ringSignedArea(poly)) || 1;
  const n = poly.length;
  const out = poly.map((p, i): Point => {
    const q = poly[(i + 1) % n];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [((q[1] - p[1]) / len) * turn * by, ((p[0] - q[0]) / len) * turn * by];
  });
  return poly.flatMap((p, i): Point[] => {
    const [a, b] = [out[(i + n - 1) % n], out[i]];
    return [
      [p[0] + a[0], p[1] + a[1]],
      [p[0] + b[0], p[1] + b[1]],
    ];
  });
}

/** Colours on paper that already lies where they belong, face up. */
export const printed = (regions: PolygonRegion[]): Print[] =>
  regions.map(({ outer, holes, color }) => ({
    rings: [outer, ...holes],
    color,
    side: 1,
    box: boxOf([outer]),
  }));
