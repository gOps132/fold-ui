"use client";

import * as React from "react";
import { presets, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import { type Textile } from "@/registry/fold-ui/lib/fold-ui/origami/textile";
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
  /**
   * Print a woven or dyed cloth across the whole word, as one sheet that
   * stays continuous over every crease: `true` (default) uses the theme's
   * (`--fold-textile`), a name picks one (`shippo`, `sashiko`, `kasuri`,
   * `yagasuri`, `waves`, `flower`, `tie`), `false` keeps the paper plain.
   * Colours follow the theme and stay AA against the block behind the word.
   */
  texture?: boolean | Textile;
  /**
   * Share (0 to 1) of the canvas the formed word may fill on its tighter
   * side. Unset keeps a fixed margin of paper around the word.
   */
  fill?: number;
  /**
   * Shown beside the fold toggle. Pass `null` to drop the caption row; the
   * canvas itself then becomes the toggle (a focusable button, Enter or
   * Space to fold), named by `label`.
   */
  caption?: React.ReactNode;
  /** Unfold and fold once after the intro, to show the word can be moved. */
  demo?: boolean;
  /** Fold in from a flat strip on first view. Pass `false` to start already formed. Default true. */
  intro?: boolean;
  canvasClassName?: string;
  toggleClassName?: string;
};

/**
 * Text folded from strips of two-sided paper on a canvas. Folds in the first
 * time it is on screen; drag sideways or flick to fold and unfold, or use the
 * toggle (or, with `caption={null}`, tap or press Enter on the word). Reduced motion turns every change into a short cross-fade.
 */
export function OrigamiText({
  text,
  label,
  preset = "crisp",
  scene,
  themed = true,
  texture = true,
  fill,
  caption,
  demo = false,
  intro = true,
  className,
  canvasClassName,
  toggleClassName,
  ...props
}: OrigamiTextProps) {
  // Compare the scene by value, so an inline object does not rebuild the fold.
  const sceneKey = JSON.stringify(scene ?? {});
  const value = React.useMemo<Scene>(
    () => ({ ...presets[preset], ...JSON.parse(sceneKey), text: text || " " }),
    [preset, text, sceneKey],
  );
  const { canvas, formed, toggle } = useOrigami(value, { themed, demo, intro, texture, fill });
  const bare = caption === null;
  return (
    <figure data-slot="origami-text" className={className} {...props}>
      <canvas
        ref={canvas}
        role={bare ? "button" : "img"}
        aria-label={label ?? `${text}, folded from paper strips`}
        aria-pressed={bare ? formed : undefined}
        tabIndex={bare ? 0 : undefined}
        onKeyDown={
          bare
            ? (event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                toggle();
              }
            : undefined
        }
        className={
          canvasClassName ??
          "block h-48 w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        }
      />
      {!bare && (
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
