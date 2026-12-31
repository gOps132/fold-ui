"use client";

import * as React from "react";
import {
  OrigamiStage,
  useStageController,
  useStageOptions,
  type OrigamiStageHandle,
  type OrigamiStageProps,
} from "@/registry/fold-ui/lib/fold-ui/origami-stage";
import { checkFold } from "@/registry/fold-ui/lib/fold-ui/origami/saved";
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
    checkFold(fold);
  } catch (error) {
    return error;
  }
};

/**
 * `<SavedOrigami>`: plays a fold that was worked out ahead of time, with the props of
 * `<OrigamiFigure>` and without the solver. A fold this player cannot read or draw is reported
 * once and leaves the fallback drawing in view.
 */
export const SavedOrigami = React.forwardRef<SavedOrigamiHandle, SavedOrigamiProps>(
  function SavedOrigami({ fold, themed = false, ...props }, ref) {
    const stage = useStageOptions(props, themed);
    /** What the player threw for a fold that passed the check. */
    const [failed, setFailed] = React.useState<{ fold: SavedFold; error: unknown }>();
    const unreadable = React.useMemo(() => problemWith(fold), [fold]);
    const problem = unreadable ?? (failed?.fold === fold ? failed.error : undefined);
    const logged = React.useRef<unknown>(undefined);
    const options = React.useMemo<SavedOrigamiOptions>(() => ({ ...stage.options, fold }), [stage.options, fold]);
    const canvasRef = useStageController(ref, options, stage, createSavedOrigami, !problem, (error) =>
      setFailed({ fold, error }),
    );
    React.useEffect(() => {
      if (!problem) return;
      // The player is gone by now; what it drew would show through the fallback.
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      ctx?.setTransform(1, 0, 0, 1, 0, 0);
      ctx?.clearRect(0, 0, canvas!.width, canvas!.height);
      if (logged.current === problem) return;
      logged.current = problem;
      console.error(problem);
    }, [problem, canvasRef]);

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
