"use client";

import * as React from "react";
import {
  OrigamiStage,
  useStageController,
  useStageOptions,
  type OrigamiStageHandle,
  type OrigamiStageProps,
} from "@/registry/fold-ui/lib/fold-ui/origami-stage";
import {
  createOrigami,
  type FoldInput,
  type OrigamiOptions,
} from "@/registry/fold-ui/lib/fold-ui/origami/sdk";

export type OrigamiFigureHandle = OrigamiStageHandle;

export type OrigamiFigureProps = OrigamiStageProps & {
  targets: FoldInput | readonly FoldInput[];
  startShape?: OrigamiOptions["startShape"];
};

/**
 * `<OrigamiFigure>`: Standalone escape hatch into the uncut-sheet origami
 * canvas engine (`createOrigami`). Inherits two-sided colours, light angle,
 * and fold speed from any enclosing `<Sheet>`, while keeping the plain CSS 3D
 * building blocks free of the geometry solver.
 */
export const OrigamiFigure = React.forwardRef<OrigamiFigureHandle, OrigamiFigureProps>(
  function OrigamiFigure({ targets, startShape = "square", ...props }, ref) {
    const stage = useStageOptions(props);
    const options = React.useMemo<OrigamiOptions>(
      () => ({ ...stage.options, targets, startShape }),
      [stage.options, targets, startShape],
    );
    const canvasRef = useStageController(ref, options, stage, createOrigami);

    return (
      <OrigamiStage
        primitive="origami-figure"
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
