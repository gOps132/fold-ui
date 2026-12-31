import { type Point, ringSignedArea } from "./geometry";

/** One patch of colour on the sheet. Rings are in flat sheet coordinates, filled even-odd. */
export type Print = {
  rings: Point[][];
  /** Unset: bare paper. */
  color?: string;
  /** The side of the sheet it is printed on: 1 for its own upper side, -1 for the lower. */
  side: 1 | -1;
  box: [number, number, number, number];
};

export function boxOf(rings: Point[][]): Print["box"] {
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

export const apart = (a: Print["box"], b: Print["box"]) =>
  a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1];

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
