"use client";

import * as React from "react";
import { presets, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import { useOrigami } from "@/registry/fold-ui/lib/fold-ui/origami/use-origami";

export type OrigamiTextProps = Omit<React.ComponentProps<"figure">, "children"> & {
  /** Any Unicode text; each grapheme is folded from its own strips. */
  text: string;
  /** Accessible name for the canvas. Defaults to the text. */
  label?: string;
  /** A named look from `presets`, or a full scene. Defaults to `crisp`. */
  preset?: keyof typeof presets;
  /** Overrides on top of the preset (springs, shading, order, angle...). */
  scene?: Partial<Omit<Scene, "text">>;
  /** Take the paper faces from `--fold-face` and `--fold-back`. On by default. */
  themed?: boolean;
  /** Shown beside the fold toggle. Pass `null` to hide the caption row. */
  caption?: React.ReactNode;
  canvasClassName?: string;
  toggleClassName?: string;
};

/**
 * Text folded from strips of two-sided paper on a canvas. Folds in the first
 * time it is on screen; drag sideways or flick to fold and unfold, or use the
 * toggle. Reduced motion turns every change into a short cross-fade.
 */
export function OrigamiText({
  text,
  label,
  preset = "crisp",
  scene,
  themed = true,
  caption,
  className,
  canvasClassName,
  toggleClassName,
  ...props
}: OrigamiTextProps) {
  const value = React.useMemo<Scene>(
    () => ({ ...presets[preset], ...scene, text: text || " " }),
    // Scenes are small; compare by value so inline objects do not rebuild it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preset, text, JSON.stringify(scene)],
  );
  const { canvas, formed, toggle } = useOrigami(value, { themed });
  return (
    <figure data-slot="origami-text" className={className} {...props}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={label ?? `${text}, folded from paper strips`}
        className={
          canvasClassName ??
          "block h-48 w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        }
      />
      {caption !== null && (
        <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {caption}
          <button
            type="button"
            onClick={toggle}
            data-slot="origami-text-toggle"
            className={toggleClassName ?? "min-h-9 border px-3 font-medium"}
          >
            {formed ? "Unfold" : "Fold"}
          </button>
        </figcaption>
      )}
    </figure>
  );
}
