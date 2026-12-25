"use client";

import * as React from "react";
import { presets, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import type { FontSpec } from "@/registry/fold-ui/lib/fold-ui/origami/glyph";
import { useOrigami } from "@/registry/fold-ui/lib/fold-ui/origami/use-origami";

export type OrigamiTextProps = Omit<React.ComponentProps<"figure">, "children"> & {
  /** Any Unicode text; each grapheme is folded from its own strips. */
  text: string;
  /**
   * Any font the page can use: `{ family: "Georgia", weight: 700 }`, or
   * `{ family: "var(--font-name)" }`. Left out, letters use the built-in
   * alphabet of strips. Emoji keep their own colours either way.
   */
  font?: FontSpec;
  /** Accessible name for the canvas. Defaults to the text. */
  label?: string;
  /** A named look from `presets`, or a full scene. Defaults to `crisp`. */
  preset?: keyof typeof presets;
  /** Overrides on top of the preset (springs, shading, order, angle...). */
  scene?: Partial<Omit<Scene, "text">>;
  /** Take the paper faces from `--fold-face` and `--fold-back`. On by default. */
  themed?: boolean;
  /**
   * Shown beside the fold toggle. Pass `null` to drop the caption row; the
   * canvas itself then becomes the toggle (a focusable button, Enter or
   * Space to fold), named by `label`.
   */
  caption?: React.ReactNode;
  /** Unfold and fold once after the intro, to show the word can be moved. */
  demo?: boolean;
  /**
   * How text changes animate: `"swap"` (default) updates in place, while
   * `"refold"` unfolds the current paper to flat before folding the new text.
   */
  transition?: "swap" | "refold";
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
  font,
  label,
  preset = "crisp",
  scene,
  themed = true,
  caption,
  demo = false,
  transition = "swap",
  className,
  canvasClassName,
  toggleClassName,
  ...props
}: OrigamiTextProps) {
  // Compare the scene by value, so an inline object does not rebuild the fold.
  const sceneKey = JSON.stringify(scene ?? {});
  const fontKey = JSON.stringify(font ?? null);
  const value = React.useMemo<Scene>(
    () => {
      const own = JSON.parse(fontKey) as FontSpec | null;
      return {
        ...presets[preset],
        ...JSON.parse(sceneKey),
        text: transition === "refold" ? text : text || " ",
        ...(own ? { font: own } : {}),
      };
    },
    [preset, text, sceneKey, fontKey, transition],
  );
  const { canvas, formed, toggle, shownText, empty } = useOrigami(value, {
    themed,
    demo,
    refold: transition === "refold",
  });
  const bare = caption === null;
  return (
    <figure
      data-slot="origami-text"
      data-shown-text={shownText}
      data-empty={empty ? "true" : "false"}
      className={className}
      {...props}
    >
      <canvas
        ref={canvas}
        role={bare ? "button" : "img"}
        aria-label={
          label ??
          (empty
            ? "Unfolded paper strip"
            : `${shownText}, folded from paper strips`)
        }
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
