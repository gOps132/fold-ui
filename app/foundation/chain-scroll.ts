/**
 * Pure resting-shape selection and timed fold transition controller for the
 * Moment 2 scroll-driven OrigamiChain.
 *
 * Scroll position chooses a resting shape (each owning an equal share of the
 * track). Crossing a boundary animates `progress` smoothly over ~1.35s while
 * accelerating rapidly through the narrow pleated strip in the middle of each
 * step. Direction changes and fast scrolls continue from the live progress
 * with zero jump, and stopping anywhere always settles on an integer shape.
 */

export type ChainMiddleEntry<T> = {
  target: T;
  solved: boolean;
};

/**
 * Build the active target chain from solved entries only. Unsolved middle
 * targets are omitted rather than replaced by duplicate squares.
 */
export function buildActiveChainTargets<T>(
  square: T,
  middle: readonly ChainMiddleEntry<T>[],
): T[] {
  const ready = middle.filter((item) => item.solved).map((item) => item.target);
  if (ready.length === 0) return [square];
  return [square, ...ready, square];
}

/**
 * Map a normalized scroll fraction in `[0, 1]` onto equal bands for each
 * resting stop `0 .. stopCount - 1`.
 */
export function selectRestingStop(scrollFraction: number, stopCount: number): number {
  if (stopCount <= 1) return 0;
  const u = Math.max(0, Math.min(1, Number.isFinite(scrollFraction) ? scrollFraction : 0));
  return Math.min(stopCount - 1, Math.floor(u * stopCount));
}

/**
 * Quartic/quintic S-curve: leaves the starting shape deliberately, passes
 * quickly through the narrow pleated strip around the midpoint (`[0.3..0.7]`
 * takes ~24% of total duration), and settles gently into the resting shape.
 */
export function easeFastMiddle(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  if (u < 0.5) {
    return 16 * u * u * u * u * u;
  }
  const f = -2 * u + 2;
  return 1 - (f * f * f * f * f) / 2;
}

const SINGLE_STEP_MS = 1380;
const MIN_DURATION_MS = 320;
const MAX_DURATION_MS = 1560;

export type ChainScrollController = {
  setTarget(nextStop: number, nowMs: number, reduced: boolean): void;
  sample(nowMs: number): number;
  remapStopCount(prevCount: number, nextCount: number): void;
  durationMs(): number;
  isAnimating(): boolean;
  target(): number;
  current(): number;
};

export function createChainScrollController(initialStop = 0): ChainScrollController {
  let live = initialStop;
  let from = initialStop;
  let to = initialStop;
  let startMs = 0;
  let durMs = 0;
  let animating = false;

  const sample = (nowMs: number): number => {
    if (!animating || durMs <= 0) {
      live = to;
      animating = false;
      return live;
    }
    const elapsed = Math.max(0, nowMs - startMs);
    if (elapsed >= durMs) {
      live = to;
      from = to;
      animating = false;
      return live;
    }
    const k = easeFastMiddle(elapsed / durMs);
    live = from + (to - from) * k;
    return live;
  };

  return {
    setTarget(nextStop: number, nowMs: number, reduced: boolean) {
      const clampedTarget = Math.max(0, Math.round(nextStop));
      const currentPos = sample(nowMs);

      if (reduced) {
        live = clampedTarget;
        from = clampedTarget;
        to = clampedTarget;
        startMs = nowMs;
        durMs = 0;
        animating = false;
        return;
      }

      if (clampedTarget === to && (animating || Math.abs(currentPos - clampedTarget) < 1e-6)) {
        return;
      }

      const dist = Math.abs(clampedTarget - currentPos);
      if (dist < 1e-6) {
        live = clampedTarget;
        from = clampedTarget;
        to = clampedTarget;
        durMs = 0;
        animating = false;
        return;
      }

      from = currentPos;
      to = clampedTarget;
      startMs = nowMs;
      // Single step: ~1.38s (inside 1.2..1.6s). Partial reversal scales down smoothly;
      // multi-stop fast scroll caps at 1.56s so every stop settles comfortably under 2s.
      durMs = Math.round(
        Math.max(
          MIN_DURATION_MS,
          Math.min(MAX_DURATION_MS, SINGLE_STEP_MS * Math.pow(dist, 0.55)),
        ),
      );
      animating = true;
    },

    sample,

    remapStopCount(prevCount: number, nextCount: number) {
      if (prevCount === nextCount || nextCount <= 0) return;
      const prevMax = Math.max(0, prevCount - 1);
      const nextMax = Math.max(0, nextCount - 1);
      // If resting on the trailing square, keep it pinned to the new trailing square index.
      if (prevCount > 1 && to === prevMax && !animating) {
        live = nextMax;
        from = nextMax;
        to = nextMax;
        return;
      }
      live = Math.max(0, Math.min(nextMax, live));
      from = Math.max(0, Math.min(nextMax, from));
      to = Math.max(0, Math.min(nextMax, to));
    },

    durationMs: () => durMs,
    isAnimating: () => animating,
    target: () => to,
    current: () => live,
  };
}
