"use client";

import * as React from "react";
import { OrigamiChain } from "@/registry/fold-ui/origami-chain/origami-chain";
import {
  standardTarget,
  textTarget,
  type OrigamiTarget,
} from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import { chainLater } from "@/registry/fold-ui/lib/fold-ui/origami/solver";
import type { FoldStep } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import { scrolled, watchScroll } from "@/registry/fold-ui/lib/fold-ui/origami/scroll";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import {
  buildActiveChainTargets,
  createChainScrollController,
  selectRestingStop,
} from "./chain-scroll";

const SQUARE = standardTarget("square");

/**
 * Targets folded from one uncut square sheet in order of appearance:
 * plain square -> fox -> turtle -> onigiri -> plain square.
 * Turtle replaced "HI" after visual comparison of "Fold", turtle, and blossom
 * through OrigamiChain (clean silhouette, zero connecting strand, strong fill).
 */
const SEQUENCE: readonly { label: string; target: OrigamiTarget }[] = [
  { label: "fox", target: textTarget("🦊") },
  { label: "turtle", target: textTarget("🐢") },
  { label: "onigiri", target: textTarget("🍙") },
];

/**
 * `surface: "none"` avoids the wide blurred cast halo drawn by `surface: "table"`
 * while keeping the tight per-panel contact shadow (`material.shadow`).
 */
const CHAIN_OPTIONS = {
  startShape: "square" as const,
  morphMode: "fold" as const,
  surface: "none" as const,
  preserveColors: true,
};

/**
 * The flat square rests tilted on the table; intermediate strips angle to show
 * both coloured sides of the paper; every finished figure faces the visitor.
 */
const STAGE_STEPS: readonly FoldStep[] = [
  { at: "sheet", view: { tilt: 48, turn: -24 }, scene: { shadow: 0.34 } },
  {
    at: "strip",
    view: { tilt: 44, turn: -28 },
    scene: { thickness: 0.82, shadow: 0.38 },
  },
  {
    at: "figure",
    view: { tilt: 0, turn: 0 },
    scene: { thickness: 0.32, shadow: 0.32 },
  },
];

export type MomentChainStageProps = {
  grain: number;
  onSolvedCountChange: (count: number) => void;
};

export function MomentChainStage({
  grain,
  onSolvedCountChange,
}: MomentChainStageProps) {
  const [solvedFlags, setSolvedFlags] = React.useState<readonly boolean[]>([
    false,
    false,
    false,
  ]);
  const [liveProgress, setLiveProgress] = React.useState(0);
  const [activeStop, setActiveStop] = React.useState(0);

  const reduced = useReducedMotion();
  const reducedRef = React.useRef(reduced);
  React.useEffect(() => {
    reducedRef.current = reduced;
  }, [reduced]);

  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const controllerRef = React.useRef(createChainScrollController(0));
  const rafRef = React.useRef<number | null>(null);
  const lastScrollRef = React.useRef(0);
  const prevStopCountRef = React.useRef(1);

  // Solve each non-square target off the main thread in order of appearance.
  // Unsolved targets are omitted from `targets` until ready (never replaced by
  // unexplained duplicate squares).
  React.useEffect(() => {
    let cancelled = false;
    let activeCancel: (() => void) | undefined;

    const run = async () => {
      for (let i = 0; i < SEQUENCE.length; i++) {
        if (cancelled) return;
        const item = SEQUENCE[i];
        const startMark = `fold-solve-start:${item.label}`;
        performance.mark(startMark);

        await new Promise<void>((resolve) => {
          activeCancel = chainLater([SQUARE, item.target], CHAIN_OPTIONS, () => {
            resolve();
          });
        });
        activeCancel = undefined;
        if (cancelled) return;

        try {
          performance.measure(`fold-solve:${item.label}`, startMark);
        } catch {
          // Ignore if performance marks were cleared.
        }

        setSolvedFlags((prev) => {
          const next = [...prev];
          next[i] = true;
          return next;
        });
        onSolvedCountChange(i + 1);
      }
    };

    void run();
    return () => {
      cancelled = true;
      activeCancel?.();
    };
  }, [onSolvedCountChange]);

  const targets = React.useMemo<readonly OrigamiTarget[]>(() => {
    return buildActiveChainTargets(
      SQUARE,
      SEQUENCE.map((item, idx) => ({
        target: item.target,
        solved: Boolean(solvedFlags[idx]),
      })),
    );
  }, [solvedFlags]);

  const stopCount = targets.length;
  const stopCountRef = React.useRef(stopCount);

  const pump = React.useCallback(() => {
    if (rafRef.current !== null) return;
    const stepFrame = () => {
      rafRef.current = null;
      const ctrl = controllerRef.current;
      const next = ctrl.sample(performance.now());
      setLiveProgress(next);
      if (ctrl.isAnimating()) {
        rafRef.current = window.requestAnimationFrame(stepFrame);
      }
    };
    rafRef.current = window.requestAnimationFrame(stepFrame);
  }, []);

  React.useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  // Keep stop count synchronized as background targets finish solving
  React.useEffect(() => {
    const prevCount = prevStopCountRef.current;
    stopCountRef.current = stopCount;
    if (prevCount !== stopCount) {
      controllerRef.current.remapStopCount(prevCount, stopCount);
      prevStopCountRef.current = stopCount;
      const nextStop = selectRestingStop(lastScrollRef.current, stopCount);
      setActiveStop(nextStop);
      controllerRef.current.setTarget(nextStop, performance.now(), reducedRef.current);
      if (reducedRef.current) {
        setLiveProgress(controllerRef.current.sample(performance.now()));
      } else {
        pump();
      }
    }
  }, [stopCount, pump]);

  // Watch scroll along the Moment 2 track; crossing a stop boundary triggers
  // a smooth timed fold (or immediate swap under reduced motion).
  React.useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const syncFromScroll = () => {
      const frac = scrolled(el, '[data-testid="moment-2-track"]');
      lastScrollRef.current = frac;
      const nextStop = selectRestingStop(frac, stopCountRef.current);
      setActiveStop(nextStop);
      const ctrl = controllerRef.current;
      ctrl.setTarget(nextStop, performance.now(), reducedRef.current);
      if (reducedRef.current || !ctrl.isAnimating()) {
        setLiveProgress(ctrl.sample(performance.now()));
      } else {
        pump();
      }
    };

    syncFromScroll();
    return watchScroll(el, syncFromScroll);
  }, [pump]);

  const scene = React.useMemo(
    () => ({
      shading: 0.56,
      shadow: 0.34,
      ambient: 0.58,
      light: 320,
      lines: true,
      grain: Math.min(0.18, grain * 0.14),
    }),
    [grain],
  );

  return (
    <div
      ref={wrapperRef}
      data-testid="moment-2-controller"
      data-active-stop={String(activeStop)}
      data-stop-count={String(stopCount)}
      data-live-progress={liveProgress.toFixed(3)}
      className="flex h-full w-full items-center justify-center overflow-hidden"
    >
      <OrigamiChain
        targets={targets}
        startShape="square"
        morphMode="fold"
        surface="none"
        preserveColors
        themed
        scene={scene}
        steps={STAGE_STEPS}
        progress={liveProgress}
        caption={null}
        label="One uncut sheet folding from square to fox, turtle, onigiri, and back to square as you scroll"
        className="h-[144%] w-[140%] shrink-0 sm:h-[146%] sm:w-[146%]"
        canvasClassName="block h-full w-full"
      />
    </div>
  );
}
