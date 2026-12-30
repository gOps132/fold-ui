/**
 * What can be folded, as types only. The player names these without loading the
 * modules that draw, trace and solve them.
 */
import type { FoldTiming } from "./fold-timing";
import type { PaintLayer } from "./regions";
import type { StandardShapeId } from "./program";

/** An SVG to fold in place of text. */
export type DrawingSpec = {
  /** SVG markup. */
  svg: string;
  /** Print the drawing's own colours on the paper. */
  preserveColors?: boolean;
};

/** A font to draw with, as in CSS. `family` takes a list or a `var(--name)`. */
export type FontSpec = {
  family: string;
  weight?: number | string;
  style?: "normal" | "italic" | "oblique";
};

/** A drawn string in layout units: capitals are EM tall and stand on y = EM. */
export type Drawing = {
  /** Bottom to top. A layer without a colour takes the colour of the paper. */
  layers: PaintLayer[];
  /** How far the next letter starts from this one. */
  width: number;
  /** Whether the font brought its own colours. */
  coloured: boolean;
};

export type DrawText = (text: string, font?: FontSpec) => Drawing | undefined;

export type SvgOptions = {
  /** Curve flattening tolerance as a fraction of shape size (default 0.0025 = 0.25%). */
  tolerance?: number;
  /** Maximum panel budget before simplifying contours (default 180). */
  maxPanels?: number;
  /** Keep the SVG's own fill/stroke colours instead of mapping to the active palette. */
  preserveColors?: boolean;
};

/** Unified target for both letters, SVGs, and standard shapes. */
export type OrigamiTarget = (
  | { type: "standard"; shape: StandardShapeId; label?: string }
  | {
      type: "text";
      text: string;
      /** Draw the text with this font. Without one, the built-in letters are used. */
      font?: FontSpec;
      /** Keep the colours of emoji and colour fonts (default true). */
      preserveColors?: boolean;
      /** Fold every letter and emoji from a sheet of its own, instead of the whole text from one. */
      perLetter?: boolean;
      label?: string;
    }
  | { type: "svg"; svg: string; options?: SvgOptions; label?: string }
) & {
  /** When single folds happen, by the ids `folds()` gives. Every other fold keeps its own time. */
  folds?: Record<string, FoldTiming>;
};

export type ResolveOptions = {
  fidelity?: SvgOptions;
  preserveColors?: boolean;
  /** Draws text the built-in letters do not cover. The browser's canvas unless given. */
  drawText?: DrawText;
};
