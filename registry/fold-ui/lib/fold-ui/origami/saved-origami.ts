/**
 * Plays a fold that was saved ahead of time: `createSavedOrigami(canvas, { fold })`. It gives the
 * same controller as `createOrigami`, without the solver.
 */
import { controlOrigami, type OrigamiController, type PlaybackOptions } from "./controller";
import { chainOfSaved, checkFormat, type SavedFold } from "./saved";

export type { SavedFold } from "./saved";
export type { OrigamiController } from "./controller";

export type SavedOrigamiOptions = {
  /** What `saveFold` returned, usually imported from a `.fold.json` file. */
  fold: SavedFold;
} & PlaybackOptions;

export function createSavedOrigami(
  canvas: HTMLCanvasElement,
  initial: SavedOrigamiOptions,
): OrigamiController<SavedOrigamiOptions> {
  // Said before anything touches the canvas, so that whatever was there stays.
  checkFormat(initial.fold);
  return controlOrigami(canvas, initial, {
    compiled: ["fold", "surface"],
    now: (options) => chainOfSaved(options.fold, { surface: options.surface ?? "none" }),
  });
}
