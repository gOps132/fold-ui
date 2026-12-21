"use client";

import * as React from "react";
import { defineShape } from "@/registry/fold-ui/lib/fold-ui/origami/canvas";
import { presets, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import { type Textile } from "@/registry/fold-ui/lib/fold-ui/origami/textile";
import { foldSvg, type SvgReport } from "@/registry/fold-ui/lib/fold-ui/origami/svg";
import { useOrigami } from "@/registry/fold-ui/lib/fold-ui/origami/use-origami";

export type OrigamiSvgProps = Omit<React.ComponentProps<"figure">, "children"> & {
  /** SVG markup. Paths, basic shapes, transforms and holes are folded. */
  svg: string;
  /** Accessible name for the drawing. */
  label: string;
  preset?: keyof typeof presets;
  scene?: Partial<Omit<Scene, "text" | "mode">>;
  themed?: boolean;
  /** Print the theme's cloth across the drawing as one sheet (default), a named textile, or `false` for plain paper. */
  texture?: boolean | Textile;
  /** Share (0 to 1) of the canvas the folded drawing may fill on its tighter side. */
  fill?: number;
  caption?: React.ReactNode;
  canvasClassName?: string;
  toggleClassName?: string;
  /** What was read, simplified or ignored; `fallback` is set if nothing could fold. */
  onReport?: (report: SvgReport) => void;
};

/**
 * An SVG folded from strips of paper. Lies flat as straight strips at
 * progress 0 and folds into the drawing at 1. Bad input never throws: it is
 * simplified, or becomes a folded square, and `onReport` says which.
 */
export function OrigamiSvg({
  svg,
  label,
  preset = "crisp",
  scene,
  themed = true,
  texture = true,
  fill,
  caption,
  className,
  canvasClassName,
  toggleClassName,
  onReport,
  ...props
}: OrigamiSvgProps) {
  const folded = React.useMemo(() => foldSvg(svg), [svg]);
  const key = React.useMemo(() => defineShape(folded.glyph), [folded]);
  const report = React.useRef(onReport);
  React.useEffect(() => {
    report.current = onReport;
  });
  React.useEffect(() => report.current?.(folded.report), [folded]);
  // Compare the scene by value, so an inline object does not rebuild the fold.
  const sceneKey = JSON.stringify(scene ?? {});
  const value = React.useMemo<Scene>(
    () => ({ ...presets[preset], ...JSON.parse(sceneKey), mode: "strip", text: key }),
    [preset, key, sceneKey],
  );
  const { canvas, formed, toggle } = useOrigami(value, { themed, texture, fill });
  return (
    <figure data-slot="origami-svg" className={className} {...props}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        className={
          canvasClassName ??
          "block h-56 w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        }
      />
      {caption !== null && (
        <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {caption}
          <button
            type="button"
            onClick={toggle}
            data-slot="origami-svg-toggle"
            className={toggleClassName ?? "min-h-9 border px-3 font-medium"}
          >
            {formed ? "Unfold" : "Fold"}
          </button>
        </figcaption>
      )}
    </figure>
  );
}
