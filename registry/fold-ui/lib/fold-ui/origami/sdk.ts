/**
 * Folds paper on any canvas, without a framework: `createOrigami(canvas, options)`. The React
 * components and `<fold-origami>` are thin layers on it.
 */
import { paper as defaultPaper } from "../paper";
import {
  OrigamiChainEngine,
  chainRenderer,
  compileChain,
  type ChainEngineOptions,
  type ChainReport,
  type CompiledChain,
} from "./chain";
import { cssStyle } from "./css-style";
import { presets, type MorphMode, type Scene } from "./engine";
import { fontReady, loadFont } from "./glyph";
import { standardTarget, svgTarget, textTarget, type OrigamiTarget, type StandardShapeId } from "./morph";
import { bindOrbit, lookAround, orbitProps } from "./orbit";
import { STYLE, stepView, usable, type FoldStep } from "./steps";
import { scrolled, watchScroll } from "./scroll";
import type { SvgOptions } from "./svg";
import type { Surface } from "./table";
import type { View } from "./view";

/** A shape to fold: SVG markup, text, or a target with its own settings. */
export type FoldInput = string | OrigamiTarget;

export type OrigamiOptions = {
  /** One shape folds from the start sheet. A list folds from each into the next, beginning at the first. */
  targets: FoldInput | readonly FoldInput[];
  /** The sheet a fold starts from (default "square"). */
  startShape?: StandardShapeId;
  /** "fold" keeps one uncut sheet; "cut" may cut it (default "fold"). */
  morphMode?: MorphMode;
  /** "table" folds on a flat table the paper never passes through (default "none"). Fold mode only. */
  surface?: Surface;
  /** How closely drawings are followed. */
  fidelity?: Omit<SvgOptions, "preserveColors">;
  /** Prints a drawing's own colours on the paper that shows (default false). */
  preserveColors?: boolean;
  /** The style to start from (default "crisp"). */
  preset?: keyof typeof presets;
  /** Style settings on top of the preset. */
  scene?: Partial<Omit<Scene, "text" | "mode">>;
  /** Reads the `--fold-*` custom properties, which win over `scene` (default true). */
  themed?: boolean;
  /** Style and view at moments of the fold, blended in between. They win over everything else. */
  steps?: readonly FoldStep[];
  /** Where the paper is seen from, in degrees; straight above when left out. */
  view?: Partial<View>;
  /** Dragging looks around the paper instead of folding it (default false). */
  orbit?: boolean;
  /** Folds once by itself when the canvas is first seen (default false). */
  autoplay?: boolean;
  /** Progress the canvas is created with, 0 to the number of shapes to fold into (default 0). */
  start?: number;
  /** Progress set from outside. Dragging and tapping then no longer fold. */
  progress?: number;
  /**
   * Folds as the page scrolls: on the way up to the middle of the view, or, given a selector, while
   * the closest ancestor that matches passes by (default false). `progress` wins over it.
   */
  scroll?: boolean | string;
  /**
   * Accessible name. With it the canvas gets a role and keyboard control; without it both are left
   * to the page.
   */
  label?: string;
  /** The nearest shape's number, on creation and whenever it changes. */
  onStep?: (step: number) => void;
  /** Progress after every frame that folds. */
  onProgress?: (progress: number) => void;
  /** How well the shapes could be folded, after each time they are worked out. */
  onReport?: (report: ChainReport) => void;
  /** The view after each change made by dragging or with the arrow keys. */
  onViewChange?: (view: View) => void;
} & Pick<ChainEngineOptions, "clock" | "reducedMotion">;

export type OrigamiController = {
  /** Live progress, 0 to `maxProgress`. */
  readonly progress: number;
  readonly maxProgress: number;
  readonly animating: boolean;
  readonly report: ChainReport;
  /** Changes the options named; one set to undefined goes back to its default. Motion carries on. */
  update(change: Partial<OrigamiOptions>): void;
  /** Folds to the last shape. */
  play(): void;
  /** Folds back to the start. */
  reverse(): void;
  /** Turns round while moving; at rest, back from the last shape and on to it from anywhere else. */
  toggle(): void;
  /** Folds to one shape by number. */
  stepTo(step: number): void;
  /** Shows a moment at once, without moving there. */
  seek(progress: number): void;
  /** Stops where the paper is. */
  pause(): void;
  /** Reads CSS and size again, for changes the page's root and the canvas do not show. */
  refresh(): void;
  /** Stops everything and gives the canvas back. */
  destroy(): void;
};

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

const compile = (options: OrigamiOptions) =>
  compileChain(targetsOf(options), {
    startShape: options.startShape ?? "square",
    morphMode: options.morphMode ?? "fold",
    surface: options.surface ?? "none",
    fidelity: options.fidelity,
    preserveColors: options.preserveColors ?? false,
  });

/** The style before any step: preset, then `scene`, then CSS. Settings that cannot be used are left out. */
function sceneOf(canvas: Element, { preset, scene, themed = true, morphMode = "fold" }: OrigamiOptions): Scene {
  const base = presets[preset ?? "crisp"] ?? presets.crisp;
  const own = Object.fromEntries(
    Object.entries(scene ?? {}).filter(([key, value]) => {
      if (typeof value !== typeof base[key as keyof typeof base]) return false;
      const style = STYLE.find((name) => name === key);
      return !style || usable(style, value) !== undefined;
    }),
  );
  const theme = themed ? { paper: defaultPaper.face, back: defaultPaper.back } : {};
  const css = themed ? cssStyle(canvas) : {};
  return { ...base, ...theme, ...own, ...css, mode: "strip", morphMode } as Scene;
}

const missingFonts = (options: OrigamiOptions) =>
  targetsOf(options).flatMap((target) =>
    target.type === "text" && target.font && !fontReady(target.font, target.text)
      ? [{ font: target.font, text: target.text }]
      : [],
  );

/** Folds paper on `canvas`, which keeps the size CSS gives it. */
export function createOrigami(canvas: HTMLCanvasElement, initial: OrigamiOptions): OrigamiController {
  let options: OrigamiOptions = { ...initial };
  let compiled: CompiledChain;
  let engine: OrigamiChainEngine;
  let scene: Scene;
  let steps: readonly FoldStep[] = [];
  let draw: ReturnType<typeof chainRenderer>;
  let viewAt: ReturnType<typeof stepView>;
  let shown: Parameters<NonNullable<OrigamiChainEngine["onFrame"]>> = [0];
  let step = -1;
  let introduced = false;
  let gone = false;
  let unbind = () => {};
  let compileKey = "";
  let styleKey = "";
  const look = lookAround(options.view);
  const cleanups: (() => void)[] = [];

  const scrolls = () => options.progress === undefined && !!options.scroll;
  const controlled = () => options.progress !== undefined || scrolls();
  /** The progress the page is scrolled to. Without motion only whole shapes are shown. */
  const scrolledTo = () => {
    const at = scrolled(canvas, typeof options.scroll === "string" ? options.scroll : undefined) * compiled.maxProgress;
    const still = options.reducedMotion?.() ?? !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    return still ? Math.round(at) : at;
  };
  const followScroll = () => {
    if (gone || !scrolls()) return;
    const at = scrolledTo();
    if (at !== engine.progress) engine.seek(at);
  };
  const paint = () => draw(shown[0], shown[1], look.home(), look.dragged());
  /** Shows a change of style, view or size; while the paper moves, its next frame does that. */
  const redraw = () => {
    if (!engine.animating) paint();
  };
  const touched = () => {
    introduced = true;
  };

  function restyle() {
    draw = chainRenderer(canvas, compiled, scene, steps);
    viewAt = stepView(compiled, steps);
    engine.damping = scene.damping;
    engine.response = scene.response;
  }

  /** Works out the style again. True when it changed. */
  function readStyle() {
    const next = sceneOf(canvas, options);
    const key = JSON.stringify([next, options.steps ?? []]);
    if (key === styleKey) return false;
    styleKey = key;
    scene = next;
    // A copy, so a list the page changes later does not change half of what is drawn.
    steps = JSON.parse(JSON.stringify(options.steps ?? []));
    return true;
  }

  function build() {
    const before = engine as OrigamiChainEngine | undefined;
    compiled = compile(options);
    engine = new OrigamiChainEngine(compiled.maxProgress, {
      damping: scene.damping,
      response: scene.response,
      clock: options.clock,
      reducedMotion: options.reducedMotion,
    });
    restyle();
    engine.onFrame = (progress, fade) => {
      shown = [progress, fade];
      paint();
      const next = Math.round(Math.min(compiled.maxProgress, Math.max(0, progress)));
      if (next !== step) {
        step = next;
        options.onStep?.(step);
      }
      options.onProgress?.(progress);
    };
    const at = options.progress ?? (scrolls() ? scrolledTo() : undefined) ?? before?.progress ?? options.start ?? 0;
    const [goal, velocity] = [before?.goal, before?.velocity];
    before?.pause();
    engine.seek(Number.isFinite(at) ? at : 0);
    // Still on its way somewhere: carry on from here.
    if (before && goal !== undefined && goal !== before.progress && !controlled()) {
      engine.animateTo(goal, { velocity });
    }
    options.onReport?.(compiled.report);
  }

  /** Text traced before its font arrived has to be traced again. */
  function awaitFonts() {
    const missing = missingFonts(options);
    if (!missing.length) return;
    const wanted = compileKey;
    void Promise.all(missing.map(({ font, text }) => loadFont(font, text))).then(() => {
      if (gone || wanted !== compileKey) return;
      build();
      bind();
    });
  }

  function bind() {
    unbind();
    const { orbit = false, label } = options;
    const undo: (() => void)[] = [];
    unbind = () => undo.splice(0).forEach((fn) => fn());
    if (scrolls()) {
      undo.push(watchScroll(canvas, followScroll));
      followScroll();
    }
    if (orbit) {
      undo.push(
        bindOrbit(canvas, {
          ...look.steer(
            (home) => viewAt(engine.progress, home),
            (next) => {
              redraw();
              options.onViewChange?.(next);
            },
          ),
          onTap: () => {
            if (!controlled()) engine.advance();
          },
        }),
      );
    } else if (!controlled()) {
      undo.push(engine.bind(canvas, { span: () => Math.min(canvas.clientWidth * 0.6, 520) }));
      // Without this a finger moving sideways scrolls the page and the browser ends the drag.
      if (globalThis.getComputedStyle?.(canvas).touchAction === "auto") {
        canvas.style.touchAction = "pan-y";
        undo.push(() => canvas.style.removeProperty("touch-action"));
      }
    }
    if (label === undefined) return;

    const folds = !orbit && !controlled();
    const attributes: Record<string, string | number> = orbit
      ? orbitProps(label)
      : folds
        ? { role: "button", tabIndex: 0, "aria-label": label }
        : { role: "img", "aria-label": label };
    for (const [key, value] of Object.entries(attributes)) {
      const name = key.toLowerCase();
      const old = canvas.getAttribute(name);
      canvas.setAttribute(name, String(value));
      undo.push(() => (old === null ? canvas.removeAttribute(name) : canvas.setAttribute(name, old)));
    }
    if (!folds) return;
    const key = (e: KeyboardEvent) => {
      if ((e.key !== "Enter" && e.key !== " ") || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (e.repeat) return;
      touched();
      engine.advance();
    };
    canvas.addEventListener("keydown", key);
    undo.push(() => canvas.removeEventListener("keydown", key));
  }

  function measure() {
    const { width, height } = canvas.getBoundingClientRect();
    const [w, h] = [width, height].map((v) => Math.round(v * devicePixelRatio));
    if (canvas.width === w && canvas.height === h) return redraw();
    // A new size wipes the canvas, so this frame is drawn even while the paper moves.
    canvas.width = w;
    canvas.height = h;
    paint();
  }

  function refreshStyle() {
    if (gone || !readStyle()) return;
    restyle();
    redraw();
  }

  /** Folds once by itself when most of the canvas is first in view. */
  function introduce() {
    const begin = () => {
      if (introduced || gone || !options.autoplay || controlled()) return;
      touched();
      if (engine.progress === 0 && !engine.animating) engine.play();
    };
    if (typeof IntersectionObserver === "undefined") return begin();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        begin();
      },
      { threshold: 0.6 },
    );
    observer.observe(canvas);
    cleanups.push(() => observer.disconnect());
  }

  const keyOf = () => JSON.stringify(COMPILED.map((key) => options[key]));

  compileKey = keyOf();
  readStyle();
  build();
  bind();
  awaitFonts();
  canvas.addEventListener("pointerdown", touched);
  cleanups.push(() => canvas.removeEventListener("pointerdown", touched));
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    cleanups.push(() => observer.disconnect());
  }
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    const observer = new MutationObserver(refreshStyle);
    observer.observe(document.documentElement, { attributeFilter: ["data-theme", "class", "style"] });
    cleanups.push(() => observer.disconnect());
  }
  const dark = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
  dark?.addEventListener("change", refreshStyle);
  cleanups.push(() => dark?.removeEventListener("change", refreshStyle));
  if (options.autoplay) introduce();

  const move = (go: () => void) => {
    if (gone) return;
    touched();
    go();
  };

  return {
    get progress() {
      return engine.progress;
    },
    get maxProgress() {
      return compiled.maxProgress;
    },
    get animating() {
      return engine.animating;
    },
    get report() {
      return compiled.report;
    },
    update(change) {
      if (gone) return;
      const before = options;
      options = { ...options, ...change };
      const differs = (...keys: readonly (keyof OrigamiOptions)[]) =>
        keys.some((key) => !Object.is(options[key], before[key]));

      const restyled = differs("preset", "scene", "themed", "steps", "morphMode") && readStyle();
      let rebuilt = false;
      if (differs(...COMPILED)) {
        const key = keyOf();
        rebuilt = key !== compileKey;
        compileKey = key;
      }
      const placed = look.place(options.view);
      if (rebuilt) {
        build();
        awaitFonts();
      } else {
        if (restyled) restyle();
        if (differs("progress") && Number.isFinite(options.progress)) engine.seek(options.progress!);
        else if (restyled || placed) redraw();
      }
      if (rebuilt || differs("orbit", "label", "scroll") || (before.progress === undefined) !== (options.progress === undefined)) {
        bind();
      }
      if (options.autoplay && !before.autoplay && !introduced) introduce();
    },
    play: () => move(() => engine.play()),
    reverse: () => move(() => engine.reverse()),
    toggle: () =>
      move(() => {
        const forward =
          engine.animating && engine.velocity !== 0 ? engine.velocity > 0 : step >= compiled.maxProgress;
        engine.animateTo(forward ? 0 : compiled.maxProgress);
      }),
    stepTo: (to) => move(() => engine.stepTo(to)),
    seek: (to) => move(() => engine.seek(to)),
    pause: () => move(() => engine.pause()),
    refresh() {
      if (gone) return;
      refreshStyle();
      measure();
    },
    destroy() {
      if (gone) return;
      gone = true;
      unbind();
      cleanups.splice(0).forEach((fn) => fn());
      engine.pause();
    },
  };
}
