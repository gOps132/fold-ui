"use client";

import * as React from "react";
import { createOrigami, type OrigamiController, type OrigamiOptions } from "./sdk";

/**
 * Folds paper on a canvas from React. Give `canvas` to a `<canvas ref>`; `fold` holds the controller
 * while that is on the page, and `step` is the number of the nearest shape. New options change the
 * paper in place.
 */
export function useFold(options: OrigamiOptions) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const fold = React.useRef<OrigamiController | null>(null);
  const rest = React.useRef(0);
  // Something that folds by itself is on its way to its shape, whatever it starts as.
  const [step, setStep] = React.useState(options.autoplay ? 1 : 0);

  const follow = (): OrigamiOptions => ({
    ...options,
    onStep: (next) => {
      setStep(next);
      options.onStep?.(next);
    },
  });
  const latest = React.useRef(follow);
  React.useEffect(() => {
    latest.current = follow;
  });

  React.useEffect(() => {
    if (!canvas.current) return;
    const own = latest.current();
    const made = createOrigami(canvas.current, { ...own, start: rest.current || own.start });
    fold.current = made;
    return () => {
      rest.current = made.progress;
      made.destroy();
      fold.current = null;
    };
  }, []);

  React.useEffect(() => {
    fold.current?.update(latest.current());
  });

  return { canvas, fold, step };
}
