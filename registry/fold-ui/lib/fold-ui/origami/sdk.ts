/**
 * Folds paper on any canvas, without a framework: `createOrigami(canvas, options)`. The React
 * components and `<fold-origami>` are thin layers on it.
 */
import type { ChainOptions } from "./chain-play";
import { controlOrigami, type OrigamiController as Controller, type PlaybackOptions } from "./controller";
import type { MorphMode } from "./engine";
import { fontReady, loadFont } from "./glyph";
import { standardTarget, svgTarget, textTarget, type OrigamiTarget } from "./morph";
import type { StandardShapeId } from "./program";
import { chainLater, chainNow, flatChain } from "./solver";
import type { SvgOptions } from "./svg";

export { optimize, type OptimizeOptions } from "./solver";

/** A shape to fold: SVG markup, text, or a target with its own settings. */
export type FoldInput = string | OrigamiTarget;

export type OrigamiOptions = {
  /** One shape folds from the start sheet. A list folds from each into the next, beginning at the first. */
  targets: FoldInput | readonly FoldInput[];
  /** The sheet a fold starts from (default "square"). */
  startShape?: StandardShapeId;
  /** "fold" keeps one uncut sheet; "cut" may cut it (default "fold"). */
  morphMode?: MorphMode;
  /** How closely drawings are followed. */
  fidelity?: Omit<SvgOptions, "preserveColors">;
  /** Prints a drawing's own colours on the paper that shows (default false). */
  preserveColors?: boolean;
} & PlaybackOptions;

export type OrigamiController = Controller<OrigamiOptions>;

const COMPILED = [
  "targets", "startShape", "morphMode", "surface", "fidelity", "preserveColors",
] as const satisfies readonly (keyof OrigamiOptions)[];

const targetOf = (input: FoldInput): OrigamiTarget =>
  typeof input !== "string" ? input : /^\s*</.test(input) ? svgTarget(input) : textTarget(input);

/** The chain some options describe: a single shape folds from the start sheet. */
export function targetsOf({ targets, startShape = "square" }: Pick<OrigamiOptions, "targets" | "startShape">) {
  return Array.isArray(targets)
    ? (targets as readonly FoldInput[]).map(targetOf)
    : [standardTarget(startShape), targetOf(targets as FoldInput)];
}

const chainOptions = (options: OrigamiOptions): ChainOptions => ({
  startShape: options.startShape ?? "square",
  morphMode: options.morphMode ?? "fold",
  surface: options.surface ?? "none",
  fidelity: options.fidelity,
  preserveColors: options.preserveColors ?? false,
});

const missingFonts = (options: OrigamiOptions) =>
  targetsOf(options).flatMap((target) =>
    target.type === "text" && target.font && !fontReady(target.font, target.text)
      ? [{ font: target.font, text: target.text }]
      : [],
  );

const work = (options: OrigamiOptions) => [targetsOf(options), chainOptions(options)] as const;

/** Folds paper on `canvas`, which keeps the size CSS gives it. */
export function createOrigami(canvas: HTMLCanvasElement, initial: OrigamiOptions): OrigamiController {
  return controlOrigami(canvas, initial, {
    compiled: COMPILED,
    styled: ["morphMode"],
    now: (options) => chainNow(...work(options)),
    later: (options, done) => chainLater(...work(options), done),
    standIn: (options) => flatChain(...work(options)),
    fonts: (options) => {
      const missing = missingFonts(options);
      return missing.length ? Promise.all(missing.map(({ font, text }) => loadFont(font, text))) : undefined;
    },
  });
}
