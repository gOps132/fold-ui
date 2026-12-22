"use client";

import * as React from "react";
import type { MorphMode, Scene, presets } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import {
  standardTarget,
  svgTarget,
  type StandardShapeId,
} from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import { orbitProps } from "@/registry/fold-ui/lib/fold-ui/origami/orbit";
import type { FoldStep } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import {
  foldSvg,
  type SvgOptions,
  type SvgReport,
} from "@/registry/fold-ui/lib/fold-ui/origami/svg";
import type { Surface } from "@/registry/fold-ui/lib/fold-ui/origami/table";
import { useFold } from "@/registry/fold-ui/lib/fold-ui/origami/use-fold";
import type { View } from "@/registry/fold-ui/lib/fold-ui/origami/view";

export type OrigamiSvgProps = Omit<React.ComponentProps<"figure">, "children"> & {
  /** SVG markup. Paths, basic shapes, transforms and holes are folded. */
  svg: string;
  /** Accessible name for the drawing. */
  label: string;
  /** Shared standard start shape at progress 0 ("square", "strip", "diamond", or custom). */
  startShape?: StandardShapeId;
  /** "fold" conserves paper area via 3D creases; "cut" allows edge cuts (default "fold"). */
  morphMode?: MorphMode;
  /** "table" folds on a flat table the paper never passes through (default "none"). Fold mode only. */
  surface?: Surface;
  preset?: keyof typeof presets;
  scene?: Partial<Omit<Scene, "text" | "mode">>;
  themed?: boolean;
  /** Curve flattening tolerance & panel budget. */
  fidelity?: Omit<SvgOptions, "preserveColors">;
  /** Keep the SVG's own fill/stroke colours instead of the active palette. */
  preserveColors?: boolean;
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
  /** What was read, simplified or ignored; `fallback` is set if nothing could fold. */
  onReport?: (report: SvgReport) => void;
};

/**
 * An SVG folded out of a standard start shape (a flat square sheet or letter
 * strip at progress 0, identical across all targets) into the SVG silhouette
 * at progress 1. Bad input never throws: it simplifies or falls back cleanly,
 * and `onReport` reports everything honestly.
 */
export function OrigamiSvg({
  svg,
  label,
  startShape = "square",
  morphMode = "fold",
  surface = "none",
  preset = "crisp",
  scene,
  themed = true,
  fidelity,
  preserveColors = false,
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
}: OrigamiSvgProps) {
  const tolerance = fidelity?.tolerance;
  const maxPanels = fidelity?.maxPanels;
  const targets = React.useMemo(
    () => [
      standardTarget(startShape),
      svgTarget(svg, { tolerance, maxPanels, preserveColors }, label),
    ],
    [svg, startShape, tolerance, maxPanels, preserveColors, label],
  );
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
    view,
    steps,
    orbit,
    scroll,
    autoplay: !scroll,
    onViewChange,
    onReport: ({ warnings }) => {
      if (!onReport) return;
      const { report } = foldSvg(svg, { tolerance, maxPanels, preserveColors });
      onReport({ ...report, warnings: [...new Set([...report.warnings, ...warnings])] });
    },
  });

  return (
    <figure data-slot="origami-svg" className={className} {...props}>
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
              onClick={() => fold.current?.toggle()}
              data-slot="origami-svg-toggle"
              className={toggleClassName ?? "min-h-9 border px-3 font-medium"}
            >
              {step >= 1 ? "Unfold" : "Fold"}
            </button>
          )}
        </figcaption>
      )}
    </figure>
  );
}
