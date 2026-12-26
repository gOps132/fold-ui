/** Where a fold is now: 0 is flat, `max` is folded (a chain has more than one stop). */
export type Fold = { progress: number; max: number; animating: boolean };

/**
 * Whether a fold button should read "Unfold". The engines do not all say where
 * paper is heading, so it is read off the way the paper moves, which also covers
 * a press on the paper, "Fold all" and scrubbing.
 */
export function offersUnfold({ progress, max, animating }: Fold, before: number | undefined, offered: boolean): boolean {
  if (progress >= max - 0.005) return true;
  if (progress <= 0.005) return false;
  if (before !== undefined && progress !== before) return progress > before;
  return animating && offered;
}
