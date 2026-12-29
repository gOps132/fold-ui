"use client";

import * as React from "react";
import {
  OrigamiStage,
  useStageController,
  useStageOptions,
  type OrigamiStageHandle,
  type OrigamiStageProps,
} from "@/registry/fold-ui/lib/fold-ui/origami-stage";
import { checkFormat } from "@/registry/fold-ui/lib/fold-ui/origami/saved";
import {
  createSavedOrigami,
  type SavedFold,
  type SavedOrigamiOptions,
} from "@/registry/fold-ui/lib/fold-ui/origami/saved-origami";

export type SavedOrigamiHandle = OrigamiStageHandle;

export type SavedOrigamiProps = OrigamiStageProps & {
  /** What the save command wrote, imported from its `.fold.json` file. */
  fold: SavedFold;
  /** Leave the look to the CSS `--fold-*` properties, as `<fold-origami>` does. */
  themed?: boolean;
};

const problemWith = (fold: SavedFold) => {
  try {
    checkFormat(fold);
  } catch (error) {
    return error;
  }
};

/**
 * `<SavedOrigami>`: plays a fold that was worked out ahead of time, with the props of
 * `<OrigamiFigure>` and without the solver. A fold this player cannot read is reported once and
 * leaves the fallback drawing in place.
 */
export const SavedOrigami = React.forwardRef<SavedOrigamiHandle, SavedOrigamiProps>(
  function SavedOrigami({ fold, themed = false, ...props }, ref) {
    const stage = useStageOptions(props, themed);
    const problem = React.useMemo(() => problemWith(fold), [fold]);
    React.useEffect(() => {
      if (problem) console.error(problem);
    }, [problem]);
    const options = React.useMemo<SavedOrigamiOptions>(() => ({ ...stage.options, fold }), [stage.options, fold]);
    const canvasRef = useStageController(ref, options, stage, createSavedOrigami, !problem);

    return (
      <OrigamiStage
        primitive="saved-origami"
        canvasRef={canvasRef}
        ready={stage.ready}
        face={stage.paperFace}
        draggable={!props.scroll && props.progress === undefined}
        fallbackSvg={props.fallbackSvg}
        className={props.className}
        style={props.style}
      />
    );
  },
);
