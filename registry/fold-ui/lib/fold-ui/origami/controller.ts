/**
 * What a fold on a canvas does once there is a chain of folds to show: progress, playing, steps,
 * scrolling, looking around, CSS style and drawing. Where the chains come from is up to the caller,
 * so nothing here solves anything.
 */
import { paper as defaultPaper } from "../paper";
import { OrigamiChainEngine, chainRenderer, type ChainEngineOptions, type ChainReport, type CompiledChain } from "./chain-play";
import { cssStyle } from "./css-style";
import { presets, type MorphMode, type Scene } from "./engine";
import type { Fold, FoldMark, FoldTiming } from "./fold-timing";
import { bindOrbit, lookAround, orbitProps } from "./orbit";
import { STYLE, stepView, usable, type FoldStep } from "./steps";
import { scrolled, watchScroll } from "./scroll";
import type { Surface } from "./table";
import type { View } from "./view";

/** The options that only say how a fold is shown and played. */
export type PlaybackOptions = {
  /** "table" folds on a flat table the paper never passes through (default "none"). Fold mode only. */
  surface?: Surface;
  /** Points out the creases of one fold on the paper, by the `id` that `folds()` gives. */
  mark?: FoldMark;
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
  /** The base view (before steps) plus what dragging or the arrow keys added. */
  onBaseViewChange?: (view: View) => void;
} & Pick<ChainEngineOptions, "clock" | "reducedMotion">;

export type OrigamiController<Options = PlaybackOptions> = {
  /** Live progress, 0 to `maxProgress`. */
  readonly progress: number;
  readonly maxProgress: number;
  readonly animating: boolean;
  /**
   * False while shapes are worked out in the background. Until then a flat sheet, or the paper from
   * before a change, is shown; what is asked of it meanwhile is done as soon as the shapes are there.
   */
  readonly ready: boolean;
  /** How well the shapes on show could be folded. Undefined while the first are being worked out. */
  readonly report: ChainReport | undefined;
  /**
   * The folds that make a shape, in order, each with its creases and when it happens. Without a
   * number they are those of the last shape. Empty while shapes are worked out, and for shapes
   * without separate folds. Give a target `folds` to change when they happen.
   */
  folds(target?: number): Fold[];
  /** The timing nearest to `wanted` that a fold can have without paper running into paper. */
  limit(target: number, fold: string, wanted: FoldTiming): FoldTiming;
  /** Changes the options named; one set to undefined goes back to its default. Motion carries on. */
  update(change: Partial<Options>): void;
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

/** Where a controller gets its chains. */
export type ChainSource<Options> = {
  /** The options that, when changed, call for another chain. */
  compiled: readonly (keyof Options)[];
  /** Options beyond the style ones that change the style. */
  styled?: readonly (keyof Options)[];
  /** The chain, or undefined when working it out would hold up the page: `later` then gives it. */
  now(options: Options): CompiledChain | undefined;
  later?(options: Options, done: (chain: CompiledChain) => void): () => void;
  /** What to show until `later` is done. */
  standIn?(options: Options): CompiledChain;
  /** Settles once fonts the chain needs have arrived. Undefined when it needs none. */
  fonts?(options: Options): Promise<unknown> | undefined;
};

/** The style before any step: preset, then `scene`, then CSS. Settings that cannot be used are left out. */
function sceneOf(
  canvas: Element,
  { preset, scene, themed = true, morphMode = "fold" }: PlaybackOptions & { morphMode?: MorphMode },
): Scene {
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

/** Plays the chains `source` gives on `canvas`, which keeps the size CSS gives it. */
export function controlOrigami<Options extends PlaybackOptions>(
  canvas: HTMLCanvasElement,
  initial: Options,
  source: ChainSource<Options>,
): OrigamiController<Options> {
  let options: Options = { ...initial };
  let compiled: CompiledChain;
  /** Whether `compiled` is what the options ask for, and whether it only stands in for the first shapes. */
  let ready = false;
  let blank = false;
  /** Where the paper was sent while the shapes were being worked out. */
  let wish: number | "last" | undefined;
  /** Set from a press on the stand-in until its click, as the shapes may arrive in between. */
  let tapping = false;
  let callOff = () => {};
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
  /** Whether a drag folds the paper, so a new engine has to be bound. */
  const held = () => !options.orbit && !controlled();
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
  const paint = () => draw(shown[0], shown[1], look.home(), look.dragged(), options.mark);
  /** Shows a change of style, view or size; while the paper moves, its next frame does that. */
  const redraw = () => {
    if (!engine.animating) paint();
  };
  const touched = () => {
    introduced = true;
  };
  const stopOf = (to: number | "last") => (to === "last" ? compiled.maxProgress : to);
  /** Folds to a shape. Shapes still being worked out are folded to once they are there. */
  const go = (to: number | "last") => {
    if (!ready) wish = to;
    if (!blank) engine.animateTo(stopOf(to));
  };
  /** What a tap does. */
  const advance = () => {
    if (!blank) {
      wish = undefined;
      return engine.advance();
    }
    const at = wish === undefined ? engine.progress : stopOf(wish);
    go((Math.round(at) + 1) % (compiled.maxProgress + 1));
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

  /** Gets the shapes the options ask for, at once if it can be done without holding up the page. */
  function build() {
    // Worked out first: if that fails, what was being worked out before carries on.
    const chain = source.now(options);
    const pending = callOff;
    callOff = () => {};
    if (chain) {
      show(chain);
      return pending();
    }
    pending();
    ready = false;
    callOff = source.later!(options, (late) => {
      show(late);
      if (held()) bind();
    });
    if (!engine || blank) show(source.standIn!(options), true);
  }

  /** Puts `chain` on the canvas. If that fails, the one that was there stays. */
  function show(chain: CompiledChain, standIn = false) {
    const before = engine as OrigamiChainEngine | undefined;
    const kept = { compiled, blank, ready, draw, viewAt, shown, step, wish };
    const goal = before?.goal;
    const speed = before?.velocity;
    try {
      swap(chain, before, standIn);
    } catch (error) {
      if (before) {
        if (engine !== before) engine.pause();
        engine = before;
        ({ compiled, blank, ready, draw, viewAt, shown, step, wish } = kept);
        if (goal !== before.progress) before.animateTo(goal!, { velocity: speed });
        else paint();
      }
      throw error;
    }
  }

  function swap(chain: CompiledChain, before: OrigamiChainEngine | undefined, standIn: boolean) {
    compiled = chain;
    blank = standIn;
    ready = !standIn;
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
    const goal = standIn || wish === undefined ? before?.goal : stopOf(wish);
    const at = options.progress ?? (scrolls() ? scrolledTo() : undefined) ?? options.start ?? 0;
    if (before && !controlled()) engine.take(before, goal);
    else {
      before?.pause();
      engine.seek(Number.isFinite(at) ? at : 0);
    }
    if (standIn) return;
    wish = undefined;
    options.onReport?.(compiled.report);
  }

  /** Text traced before its font arrived has to be traced again. */
  function awaitFonts() {
    const fonts = source.fonts?.(options);
    if (!fonts) return;
    const wanted = compileKey;
    void fonts.then(() => {
      if (gone || wanted !== compileKey) return;
      build();
      if (held()) bind();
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
            (next, base) => {
              redraw();
              options.onViewChange?.(next);
              options.onBaseViewChange?.(base);
            },
          ),
          onTap: () => {
            if (!controlled()) advance();
          },
        }),
      );
    } else if (!controlled()) {
      const click = () => {
        if (blank || tapping) advance();
        tapping = false;
      };
      canvas.addEventListener("click", click);
      undo.push(() => canvas.removeEventListener("click", click));
    }
    if (held() && !blank) {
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
      advance();
    };
    canvas.addEventListener("keydown", key);
    undo.push(() => canvas.removeEventListener("keydown", key));
  }

  function measure() {
    // Layout size, not the on-screen box: a parent may be mid-turn in 3D.
    const [w, h] = [canvas.clientWidth, canvas.clientHeight].map((v) => Math.round(v * devicePixelRatio));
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
      if (engine.progress === 0 && !engine.animating) go("last");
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

  const keyOf = () => JSON.stringify(source.compiled.map((key) => options[key]));

  compileKey = keyOf();
  readStyle();
  build();
  bind();
  awaitFonts();
  const pressed = () => {
    touched();
    tapping = blank;
    // Taken in hand, the paper goes where the hand leaves it.
    if (!blank && !options.orbit && !controlled()) wish = undefined;
  };
  canvas.addEventListener("pointerdown", pressed);
  cleanups.push(() => canvas.removeEventListener("pointerdown", pressed));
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

  const move = (act: () => void) => {
    if (gone) return;
    touched();
    act();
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
    get ready() {
      return ready;
    },
    get report() {
      return blank ? undefined : compiled.report;
    },
    folds(target = compiled.maxProgress) {
      return blank ? [] : compiled.folds(target, scene);
    },
    limit(target, fold, wanted) {
      return blank ? wanted : compiled.limit(target, fold, wanted);
    },
    update(change) {
      if (gone) return;
      const before = options;
      const kept = { compileKey, styleKey, scene, steps, draw, viewAt };
      const spring = { damping: engine.damping, response: engine.response };
      const lookBack = look.mark();
      options = { ...options, ...change };
      const differs = (...keys: readonly (keyof Options)[]) =>
        keys.some((key) => !Object.is(options[key], before[key]));

      let restyled = false;
      let rebuilt = false;
      try {
        restyled = differs("preset", "scene", "themed", "steps", ...(source.styled ?? [])) && readStyle();
        if (differs(...source.compiled)) {
          const key = keyOf();
          rebuilt = key !== compileKey;
          compileKey = key;
        }
        const placed = look.place(options.view, Boolean(options.onBaseViewChange));
        if (rebuilt) {
          build();
          awaitFonts();
        } else {
          if (restyled) restyle();
          if (differs("progress") && Number.isFinite(options.progress)) engine.seek(options.progress!);
          else if (restyled || placed || differs("mark")) redraw();
        }
      } catch (error) {
        // As if the call had not been made.
        options = before;
        ({ compileKey, styleKey, scene, steps, draw, viewAt } = kept);
        Object.assign(engine, spring);
        lookBack();
        paint();
        throw error;
      }
      if ((rebuilt && held()) || differs("orbit", "label", "scroll") || (before.progress === undefined) !== (options.progress === undefined)) {
        bind();
      }
      if (options.autoplay && !before.autoplay && !introduced) introduce();
    },
    play: () => move(() => go("last")),
    reverse: () => move(() => go(0)),
    toggle: () =>
      move(() => {
        const heading =
          wish !== undefined ? stopOf(wish) - engine.progress : engine.animating ? engine.velocity : 0;
        go((heading === 0 ? step >= compiled.maxProgress : heading > 0) ? 0 : "last");
      }),
    stepTo: (to) => move(() => go(Math.round(to))),
    seek: (to) =>
      move(() => {
        wish = undefined;
        engine.seek(to);
      }),
    pause: () =>
      move(() => {
        wish = undefined;
        engine.pause();
      }),
    refresh() {
      if (gone) return;
      refreshStyle();
      measure();
    },
    destroy() {
      if (gone) return;
      gone = true;
      callOff();
      unbind();
      cleanups.splice(0).forEach((fn) => fn());
      engine.pause();
    },
  };
}
