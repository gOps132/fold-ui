/**
 * Where folded paper is seen from. The paper lies on a table seen straight from above; `turn` spins
 * the table under a fixed lamp and `tilt` lowers the eye towards its near edge.
 */
import type { Point, Pose } from "./geometry";

export type View = {
  /** Degrees from straight above (0) towards the table's edge, at most `MAX_TILT`. */
  tilt: number;
  /** Degrees the paper is turned clockwise on the table. */
  turn: number;
};

export const OVERHEAD: View = { tilt: 0, turn: 0 };
export const MAX_TILT = 75;

/** The same direction, above -180 and up to 180. */
const halfTurns = (turn: number) => turn - 360 * Math.ceil(turn / 360 - 0.5);

/** Any input as a usable view: missing or broken angles are 0 and tilt stays above the table. */
export const viewOf = (view: Partial<View> = {}): View => {
  const degrees = (v?: number) => (Number.isFinite(v) ? v! : 0);
  return {
    tilt: Math.min(MAX_TILT, Math.max(0, degrees(view.tilt))),
    turn: halfTurns(degrees(view.turn)),
  };
};

/** A view with a change on top of it. */
export const addView = (view: View, change: Partial<View> = {}): View => {
  const { tilt = 0, turn = 0 } = change;
  return tilt || turn ? viewOf({ tilt: view.tilt + tilt, turn: view.turn + turn }) : view;
};

type Vector = Pose[number];
const RAD = Math.PI / 180;

/** Turns paper about the point `pivot` on the table, as the lamp and as the eye see it. */
export function lookFrom({ tilt, turn }: View, [px, py]: Point) {
  const [c, s] = [Math.cos(turn * RAD), Math.sin(turn * RAD)];
  const [ct, st] = [Math.cos(tilt * RAD), Math.sin(tilt * RAD)];
  const spin = ([x, y, z]: Vector): Vector => [x * c - y * s, x * s + y * c, z];
  const lean = ([x, y, z]: Vector): Vector => [x, y * ct - z * st, z * ct + y * st];
  const about = (rotate: (v: Vector) => Vector, [u, v, n, o]: Pose): Pose => {
    const [x, y, z] = rotate([o[0] - px, o[1] - py, o[2]]);
    return [rotate(u), rotate(v), rotate(n), [x + px, y + py, z]];
  };
  return {
    /** The lamp stands still while the table turns, and does not care where the eye is. */
    lamp: (pose: Pose): Pose => (turn ? about(spin, pose) : pose),
    eye: (pose: Pose): Pose =>
      tilt || turn ? about((v) => lean(spin(v)), pose) : pose,
  };
}
