"use client";

import * as React from "react";
import type { ChainReport } from "@/registry/fold-ui/lib/fold-ui/origami/chain";
import type { MorphMode, Scene, presets } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import type { OrigamiTarget, StandardShapeId } from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import { orbitProps } from "@/registry/fold-ui/lib/fold-ui/origami/orbit";
import type { FoldStep } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import type { SvgOptions } from "@/registry/fold-ui/lib/fold-ui/origami/svg";
import type { Surface } from "@/registry/fold-ui/lib/fold-ui/origami/table";
import { useFold } from "@/registry/fold-ui/lib/fold-ui/origami/use-fold";
import type { View } from "@/registry/fold-ui/lib/fold-ui/origami/view";

export type OrigamiChainProps = Omit<React.ComponentProps<"figure">, "children"> & {
  /** Ordered chain of targets `A -> B -> C -> ...` (letters, SVGs, or standard shapes). */
  targets: readonly OrigamiTarget[];
  /** Accessible name for the folding canvas. */
  label: string;
  /** Shared standard start shape in fold mode (default "square"). */
  startShape?: StandardShapeId;
  /** "fold" conserves paper area via 3D creases; "cut" allows edge cuts (default "fold"). */
  morphMode?: MorphMode;
  /** "table" folds on a flat table the paper never passes through (default "none"). Fold mode only. */
  surface?: Surface;
  preset?: keyof typeof presets;
  scene?: Partial<Omit<Scene, "text" | "mode">>;
  themed?: boolean;
  fidelity?: Omit<SvgOptions, "preserveColors">;
  preserveColors?: boolean;
  /** Controlled progress in `0 .. targets.length - 1`. Omit for uncontrolled interactive play. */
  progress?: number;
  /** Folds as the page scrolls; a CSS selector names the ancestor whose passing drives it. */
  scroll?: boolean | string;
  caption?: React.ReactNode;
  canvasClassName?: string;
  toggleClassName?: string;
  /** Where the paper is seen from, in degrees; straight above when left out. */
  view?: Partial<View>;
  /** Style and view at moments of the fold, blended in between like CSS keyframes. */
  steps?: readonly FoldStep[];
  /** Dragging looks around the paper instead of folding it; a tap still folds. */
  orbit?: boolean;
  /** The view after each change made by dragging or with the arrow keys. */
  onViewChange?: (view: View) => void;
  onReport?: (report: ChainReport) => void;
};

/**
 * Morphs paper through an ordered chain of letters, SVGs, and standard shapes
 * (`progress` 0 .. n - 1). Drag sideways, flick, or use the controls; with
 * `prefers-reduced-motion`, transitions become short cross-fades.
 */
export function OrigamiChain({
  targets,
  label,
  startShape = "square",
  morphMode = "fold",
  surface = "none",
  preset = "crisp",
  scene,
  themed = true,
  fidelity,
  preserveColors = false,
  progress,
  scroll = false,
  caption,
  className,
  canvasClassName,
  toggleClassName,
  view,
  steps,
  orbit = false,
  onViewChange,
  onReport,
  ...props
}: OrigamiChainProps) {
  const { canvas, fold, step } = useFold({
    targets,
    startShape,
    morphMode,
    surface,
    preset,
    scene,
    themed,
    fidelity,
    preserveColors,
    progress,
    view,
    steps,
    orbit,
    scroll,
    onViewChange,
    onReport,
  });
  const atEnd = step >= Math.max(0, targets.length - 1);

  return (
    <figure data-slot="origami-chain" className={className} {...props}>
      <canvas
        ref={canvas}
        {...(orbit ? orbitProps(label) : { role: "img", "aria-label": label })}
        className={
          canvasClassName ??
          (scroll && !orbit
            ? "block h-56 w-full"
            : "block h-56 w-full cursor-grab touch-pan-y select-none active:cursor-grabbing")
        }
      />
      {caption !== null && !(scroll && !caption) && (
        <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {caption}
          {!scroll && (
            <button
              type="button"
              onClick={() => (atEnd ? fold.current?.reverse() : fold.current?.play())}
              data-slot="origami-chain-toggle"
              className={toggleClassName ?? "min-h-9 border px-3 font-medium"}
            >
              {atEnd ? "Reverse" : "Play"}
            </button>
          )}
        </figcaption>
      )}
    </figure>
  );
}
