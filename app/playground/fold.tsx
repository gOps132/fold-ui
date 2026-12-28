"use client";

import * as React from "react";
import { renderer } from "@/registry/fold-ui/lib/fold-ui/origami/canvas";
import type { ChainReport } from "@/registry/fold-ui/lib/fold-ui/origami/chain";
import { OrigamiEngine } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import type { Fold as PaperFold, FoldMark, FoldTiming } from "@/registry/fold-ui/lib/fold-ui/origami/fold-timing";
import { createOrigami, type OrigamiController, type OrigamiOptions } from "@/registry/fold-ui/lib/fold-ui/origami/sdk";
import { useFonts } from "@/registry/fold-ui/lib/fold-ui/origami/use-fonts";
import type { Fold } from "@/lib/fold-word";
import { canvasFoldOptions, isWords, sceneOf, targetsOf, type Colours, type Item } from "@/lib/playground-canvas";
import type { Player } from "@/lib/save-fold";

/** What the toolbar and the panel can ask of one fold on the canvas. */
export type Handle = {
  canvas: HTMLCanvasElement;
  at(): Fold;
  ready(): boolean;
  report(): ChainReport | undefined;
  player(): Player;
  seek(progress: number): void;
  play(): void;
  pause(): void;
  replay(): void;
  fold(): void;
  flatten(): void;
  toggle(): void;
  stepTo(step: number): void;
  /** Shows either end at once, for paper nobody can see. */
  jump(folded: boolean): void;
  /** Draws the present frame again, as a saved picture needs it. */
  repaint(): void;
  /** The separate folds of one target, in order. Empty for paper that folds all at once. */
  folds(target: number): PaperFold[];
  /** The timing nearest to `wanted` that keeps paper out of paper. */
  limit(target: number, fold: string, wanted: FoldTiming): FoldTiming;
  /** Points out one fold on the paper, or none. */
  mark(fold: FoldMark | undefined): void;
  /** Follows progress changes without re-rendering the canvas. */
  watch(fn: (progress: number, max: number) => void): () => void;
  /** Follows ready and chain report updates without re-rendering the canvas. */
  watchReport(fn: (ready: boolean, report: ChainReport | undefined) => void): () => void;
};

type Props = {
  item: Item;
  paper: Colours;
  fresh: boolean;
  active: boolean;
  selected?: boolean;
  onViewChange?: (view: { tilt: number; turn: number }) => void;
  onItemViewChange?: (id: string, view: { tilt: number; turn: number }) => void;
  register: (id: string, handle: Handle | null) => void;
};

/** Keeps the canvas at the size it is shown at, so the paper stays sharp at any zoom. */
function fit(el: HTMLCanvasElement) {
  const w = Math.round(el.clientWidth * devicePixelRatio);
  const h = Math.round(el.clientHeight * devicePixelRatio);
  if (w <= 0 || h <= 0) return false;
  if (el.width !== w || el.height !== h) {
    el.width = w;
    el.height = h;
  }
  return true;
}

/** Words, folded from strips or a sheet by the text engine. */
function Words({ item, paper, fresh, active, register }: Props) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const at = React.useRef(fresh ? 0 : 1);
  const started = React.useRef(!fresh);
  const goal = React.useRef<number | undefined>(undefined);
  const watchers = React.useRef(new Set<(progress: number, max: number) => void>());
  const scene = React.useMemo(() => sceneOf(item, paper), [item, paper]);
  const key = React.useMemo(() => JSON.stringify(scene), [scene]);
  const fonts = useFonts([scene]);

  React.useEffect(() => {
    if (!active) return;
    const el = ref.current!;
    const words = { ...scene, text: scene.text.trim() || " " };
    const engine = new OrigamiEngine(words);
    const draw = renderer(el, engine.glyphs, words, 0.45);
    let mounted = false;
    let pausedByVisibility: number | undefined;
    const resume = goal.current;
    engine.onFrame = (values, progress, fade) => {
      const p = Math.min(1, Math.max(0, progress));
      // Keep the starting position during the first synchronous frame of a reduced-motion cross-fade
      // so an immediate preset rebuild still replays from flat.
      if (!fade || fade.amount > 0) at.current = p;
      if (mounted && !engine.animating && !fade) goal.current = undefined;
      draw(values, progress, fade);
      watchers.current.forEach((fn) => fn(p, 1));
    };
    const size = () => {
      if (!fit(el)) return;
      if (!engine.animating) engine.setProgress(engine.progress);
    };
    const observer = new ResizeObserver(size);
    fit(el);
    engine.seek(at.current);
    mounted = true;
    observer.observe(el);
    const go = (target: number) => {
      pausedByVisibility = undefined;
      goal.current = target;
      if (typeof document !== "undefined" && document.hidden) {
        pausedByVisibility = target;
        engine.pause();
        return;
      }
      engine.animateTo(target);
    };
    const onVisibility = () => {
      if (document.hidden) {
        if (engine.animating) {
          pausedByVisibility = engine.goal ?? goal.current ?? (engine.progress >= 0.5 ? 1 : 0);
          engine.pause();
        }
      } else if (pausedByVisibility !== undefined) {
        const target = pausedByVisibility;
        pausedByVisibility = undefined;
        goal.current = target;
        engine.animateTo(target);
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }
    // A rebuild (new words, a preset or a loaded font) finishes the fold it interrupts.
    if (resume !== undefined) go(resume);
    else if (!started.current && at.current === 0) {
      started.current = true;
      go(1);
    }
    register(item.id, {
      canvas: el,
      at: () => ({ progress: engine.progress, max: 1, animating: engine.animating }),
      ready: () => true,
      report: () => undefined,
      player: () => engine,
      seek: (progress) => {
        pausedByVisibility = undefined;
        goal.current = undefined;
        at.current = Math.min(1, Math.max(0, progress));
        engine.seek(at.current);
      },
      play: () => {
        if (engine.progress >= 0.995) {
          at.current = 0;
          engine.seek(0);
        }
        go(1);
      },
      pause: () => {
        pausedByVisibility = undefined;
        goal.current = undefined;
        engine.pause();
      },
      replay: () => {
        at.current = 0;
        engine.seek(0);
        go(1);
      },
      fold: () => go(1),
      flatten: () => go(0),
      toggle: () => go((engine.goal ?? pausedByVisibility ?? goal.current ?? engine.progress) >= 0.5 ? 0 : 1),
      stepTo: (step) => go(step <= 0 ? 0 : 1),
      jump: (folded) => {
        pausedByVisibility = undefined;
        goal.current = undefined;
        at.current = folded ? 1 : 0;
        engine.seek(at.current);
      },
      repaint: () => engine.setProgress(engine.progress),
      folds: () => [],
      limit: (_target, _fold, wanted) => wanted,
      mark: () => {},
      watch: (fn) => {
        watchers.current.add(fn);
        fn(at.current, 1);
        return () => {
          watchers.current.delete(fn);
        };
      },
      watchReport: (fn) => {
        fn(true, undefined);
        return () => {};
      },
    });
    return () => {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      observer.disconnect();
      goal.current = engine.goal ?? pausedByVisibility ?? (engine.animating ? goal.current : undefined);
      engine.onFrame = undefined;
      engine.pause();
      register(item.id, null);
    };
    // The scene is compared by value: moving a fold must not rebuild its paper.
  }, [key, fonts, register, active]); // eslint-disable-line react-hooks/exhaustive-deps

  return <canvas ref={ref} aria-hidden="true" />;
}

/** A shape, a chain or words that fold like pictures, by the SDK. */
function Shapes({ item, paper, fresh, active, selected = false, onViewChange, onItemViewChange, register }: Props) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const fold = React.useRef<OrigamiController | null>(null);
  const rest = React.useRef<number | undefined>(undefined);
  // The end a fold under way is heading for, true when folded: the SDK does not tell.
  const goal = React.useRef<boolean | undefined>(undefined);
  const onViewRef = React.useRef(onViewChange);
  const onItemViewRef = React.useRef(onItemViewChange);
  const mark = React.useRef<FoldMark | undefined>(undefined);
  const watchers = React.useRef(new Set<(progress: number, max: number) => void>());
  const reportWatchers = React.useRef(new Set<(ready: boolean, report: ChainReport | undefined) => void>());
  const orbiting = Boolean(selected && item.orbit);
  const label = orbiting
    ? item.kind === "text"
      ? `Text piece: ${item.text || "empty"}`
      : item.kind === "shape"
        ? "Shape piece"
        : `Sequence of ${item.chain.length} shapes`
    : undefined;
  const options: OrigamiOptions = React.useMemo(
    () => ({
      ...canvasFoldOptions(item, paper),
      autoplay: undefined,
      scroll: undefined,
      orbit: orbiting,
      label,
    }),
    [item, paper, orbiting, label],
  );
  const key = React.useMemo(() => JSON.stringify(options), [options]);
  const endCount = React.useMemo(() => targetsOf(item).length - 1, [item]);
  const latest = React.useRef(options);
  const latestKey = React.useRef(key);
  const appliedKey = React.useRef<string | null>(null);
  const ends = React.useRef(endCount);
  React.useLayoutEffect(() => {
    latest.current = options;
    latestKey.current = key;
    ends.current = endCount;
    onViewRef.current = onViewChange;
    onItemViewRef.current = onItemViewChange;
  }, [options, key, endCount, onViewChange, onItemViewChange]);

  React.useEffect(() => {
    if (!active) return;
    const el = ref.current!;
    let pausedByVisibility: boolean | undefined;
    const emitView = (view: { tilt: number; turn: number }) => {
      onViewRef.current?.(view);
      onItemViewRef.current?.(item.id, view);
    };
    const notify = (progress: number) => {
      const max = fold.current?.maxProgress || ends.current || 1;
      const clamped = Math.min(max, Math.max(0, progress));
      watchers.current.forEach((fn) => fn(clamped, max));
    };
    const notifyReport = (report?: ChainReport) => {
      const current = fold.current;
      const readyNow = current ? current.ready : true;
      const reportNow = report ?? current?.report;
      reportWatchers.current.forEach((fn) => fn(readyNow, reportNow));
    };
    const made = createOrigami(el, {
      ...latest.current,
      mark: mark.current,
      start: rest.current ?? (fresh ? 0 : ends.current),
      onBaseViewChange: emitView,
      onProgress: notify,
      onReport: (report) => notifyReport(report),
    });
    fold.current = made;
    appliedKey.current = latestKey.current;
    const head = (folded: boolean) => {
      pausedByVisibility = undefined;
      goal.current = folded;
      if (typeof document !== "undefined" && document.hidden) {
        pausedByVisibility = folded;
        made.pause();
        return;
      }
      if (folded) made.play();
      else made.reverse();
    };
    const onVisibility = () => {
      if (document.hidden) {
        if (made.animating) {
          pausedByVisibility = goal.current ?? Math.round(made.progress) < made.maxProgress;
          made.pause();
        }
      } else if (pausedByVisibility !== undefined) {
        const folded = pausedByVisibility;
        pausedByVisibility = undefined;
        goal.current = folded;
        if (folded) made.play();
        else made.reverse();
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }
    // Paper left mid-fold goes on to where it was going.
    if (goal.current !== undefined) head(goal.current);
    else if (rest.current === undefined && fresh) head(true);
    const player: Player = {
      get progress() { return made.progress; },
      get animating() { return made.animating; },
      seek: (progress) => {
        pausedByVisibility = undefined;
        goal.current = undefined;
        made.seek(progress);
      },
      setProgress: (progress) => made.seek(progress),
      play: () => head(true),
      pause: () => {
        pausedByVisibility = undefined;
        goal.current = undefined;
        made.pause();
      },
    };
    register(item.id, {
      canvas: el,
      at: () => ({ progress: made.progress, max: made.maxProgress || 1, animating: made.animating }),
      ready: () => made.ready,
      report: () => made.report,
      player: () => player,
      seek: (progress) => {
        pausedByVisibility = undefined;
        goal.current = undefined;
        const max = made.maxProgress || 1;
        made.seek(Math.min(max, Math.max(0, progress)));
      },
      play: () => {
        const max = made.maxProgress || 1;
        if (made.progress >= max - 0.005) made.seek(0);
        head(true);
      },
      pause: () => {
        pausedByVisibility = undefined;
        goal.current = undefined;
        made.pause();
      },
      replay: () => {
        rest.current = 0;
        made.seek(0);
        head(true);
      },
      fold: () => head(true),
      flatten: () => head(false),
      toggle: () => head((made.animating || pausedByVisibility !== undefined) && goal.current !== undefined ? !goal.current : Math.round(made.progress) < made.maxProgress),
      stepTo: (step) => {
        pausedByVisibility = undefined;
        goal.current = undefined;
        made.stepTo(step);
      },
      jump: (folded) => {
        pausedByVisibility = undefined;
        goal.current = undefined;
        made.seek(folded ? made.maxProgress : 0);
      },
      repaint: () => made.seek(made.progress),
      folds: (target) => made.folds(target),
      limit: (target, id, wanted) => made.limit(target, id, wanted),
      mark: (fold) => {
        mark.current = fold;
        made.update({ mark: fold });
      },
      watch: (fn) => {
        watchers.current.add(fn);
        const max = made.maxProgress || ends.current || 1;
        fn(Math.min(max, Math.max(0, made.progress)), max);
        return () => {
          watchers.current.delete(fn);
        };
      },
      watchReport: (fn) => {
        reportWatchers.current.add(fn);
        fn(made.ready, made.report);
        return () => {
          reportWatchers.current.delete(fn);
        };
      },
    });
    return () => {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
      rest.current = made.progress;
      // Arrived: nothing left to head for.
      if (made.ready && !made.animating && pausedByVisibility === undefined) goal.current = undefined;
      made.destroy();
      fold.current = null;
      appliedKey.current = null;
      register(item.id, null);
    };
  }, [item.id, fresh, register, active]);

  React.useEffect(() => {
    if (!active || !fold.current || appliedKey.current === key) return;
    appliedKey.current = key;
    fold.current.update({
      ...latest.current,
      mark: mark.current,
      onBaseViewChange: (view) => {
        onViewRef.current?.(view);
        onItemViewRef.current?.(item.id, view);
      },
      onProgress: (progress) => {
        const max = fold.current?.maxProgress || ends.current || 1;
        const clamped = Math.min(max, Math.max(0, progress));
        watchers.current.forEach((fn) => fn(clamped, max));
      },
      onReport: (report) => {
        const current = fold.current;
        reportWatchers.current.forEach((fn) => fn(current ? current.ready : true, report));
      },
    });
    const current = fold.current;
    reportWatchers.current.forEach((fn) => fn(current.ready, current.report));
  }, [key, active, item.id]);

  // Home in the playground also drops the angle set with the sliders, back to straight above.
  const onKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (!orbiting || e.key !== "Home" || e.altKey || e.ctrlKey || e.metaKey) return;
    e.stopPropagation();
    onViewRef.current?.({ tilt: 0, turn: 0 });
    onItemViewRef.current?.(item.id, { tilt: 0, turn: 0 });
  };

  return <canvas ref={ref} aria-hidden={!orbiting || undefined} onKeyDown={onKeyDown} />;
}

export const Paper = React.memo(function Paper(props: Props) {
  return isWords(props.item) ? <Words {...props} /> : <Shapes {...props} />;
});
