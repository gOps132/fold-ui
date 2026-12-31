/** The shapes a drawing is made of, as plain data: the player reads them without the solver. */
import type { Point } from "./geometry";

export type PaintLayer = {
  /** Closed rings in user space (for filled layers). */
  rings: Point[][];
  evenodd: boolean;
  color?: string;
};

export type PolygonRegion = {
  outer: Point[];
  holes: Point[][];
  color?: string;
};
