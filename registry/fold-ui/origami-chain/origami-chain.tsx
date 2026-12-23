"use client";

import * as React from "react";
import {
  OrigamiChainEngine,
  chainRenderer,
  compileChain,
  type ChainReport,
} from "@/registry/fold-ui/lib/fold-ui/origami/chain";
import { presets, type MorphMode, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import {
  type OrigamiTarget,
  type StandardShapeId,
} from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import type { SvgOptions } from "@/registry/fold-ui/lib/fold-ui/origami/svg";
import {
  bindOrbit,
  lookAround,
  orbitProps,
} from "@/registry/fold-ui/lib/fold-ui/origami/orbit";
import { stepView, type FoldStep } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import type { Surface } from "@/registry/fold-ui/lib/fold-ui/origami/table";
import { viewOf, type View } from "@/registry/fold-ui/lib/fold-ui/origami/view";
import { useFonts } from "@/registry/fold-ui/lib/fold-ui/origami/use-fonts";
import { themePaper } from "@/registry/fold-ui/lib/fold-ui/paper";

export type OrigamiChainProps = Omit<React.ComponentProps<"figure">, "children"> & {
  /** Ordered chain of targets `A -> B -> C -> ...` (letters, SVGs, or standard shapes). */
  targets: readonly OrigamiTarget[];
  /** Accessible name for the folding canvas. */
  label: string;
  /** Shared standard start shape in fold mode (default "square"). */
  startShape?: StandardShapeId;
  /** "fold" conserves paper area via 3D creases; "cut" allows edge cuts (default "fold"). */
  morphMode?: MorphMode;
  /** "table" folds on a flat table the paper never passes through (default "none"). Fold mode only. */
  surface?: Surface;
  preset?: keyof typeof presets;
  scene?: Partial<Omit<Scene, "text" | "mode">>;
  themed?: boolean;
  fidelity?: Omit<SvgOptions, "preserveColors">;
  preserveColors?: boolean;
  /** Controlled progress in `0 .. targets.length - 1`. Omit for uncontrolled interactive play. */
  progress?: number;
  caption?: React.ReactNode;
  canvasClassName?: string;
  toggleClassName?: string;
  /** Where the paper is seen from, in degrees; straight above when left out. */
  view?: Partial<View>;
  /** Style and view at moments of the fold, blended in between like CSS keyframes. */
  steps?: readonly FoldStep[];
  /** Dragging looks around the paper instead of folding it; a tap still folds. */
  orbit?: boolean;
  /** The view after each change made by dragging or with the arrow keys. */
  onViewChange?: (view: View) => void;
  onReport?: (report: ChainReport) => void;
};

function subscribeTheme(change: () => void) {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/**
 * Morphs paper through an ordered chain of letters, SVGs, and standard shapes
 * (`progress` 0 .. n - 1). Drag sideways, flick, or use the controls; with
 * `prefers-reduced-motion`, transitions become short cross-fades.
 */
export function OrigamiChain({
  targets,
  label,
  startShape = "square",
  morphMode = "fold",
  surface = "none",
  preset = "crisp",
  scene,
  themed = true,
  fidelity,
  preserveColors = false,
  progress: controlled,
  caption,
  className,
  canvasClassName,
  toggleClassName,
  view,
  steps,
  orbit = false,
  onViewChange,
  onReport,
  ...props
}: OrigamiChainProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const engineRef = React.useRef<OrigamiChainEngine | null>(null);
  const [step, setStep] = React.useState(0);
  const { tilt, turn } = viewOf(view);
  const [look] = React.useState(() => lookAround({ tilt, turn }));
  const viewChange = React.useRef(onViewChange);
  React.useEffect(() => {
    viewChange.current = onViewChange;
  });
  /** Draws the paper again from a new view; while it moves, its next frame does that. */
  const redraw = React.useCallback(() => {
    const e = engineRef.current;
    if (e && !e.animating) e.setProgress(e.progress);
  }, []);

  const theme = React.useSyncExternalStore(
    subscribeTheme,
    () => (themed ? document.documentElement.dataset.theme ?? "" : ""),
    () => "",
  );

  const targetsKey = JSON.stringify(targets);
  const fonts = useFonts(targets.flatMap((t) => (t.type === "text" ? [t] : [])));
  const tolerance = fidelity?.tolerance;
  const maxPanels = fidelity?.maxPanels;
  const compiled = React.useMemo(
    () => {
      // Text traced before its font arrived has to be traced again.
      void fonts;
      return compileChain(JSON.parse(targetsKey) as OrigamiTarget[], {
        startShape,
        morphMode,
        surface,
        fidelity: { tolerance, maxPanels },
        preserveColors,
      });
    },
    [targetsKey, startShape, morphMode, surface, tolerance, maxPanels, preserveColors, fonts],
  );

  const reportRef = React.useRef(onReport);
  React.useEffect(() => {
    reportRef.current = onReport;
  });
  React.useEffect(() => reportRef.current?.(compiled.report), [compiled]);

  const sceneKey = JSON.stringify(scene ?? {});
  const stepsKey = JSON.stringify(steps ?? []);
  const stepList = React.useMemo(() => JSON.parse(stepsKey) as FoldStep[], [stepsKey]);
  const viewAt = React.useMemo(() => stepView(compiled, stepList), [compiled, stepList]);
  const baseScene = React.useMemo<Scene>(
    () => ({ ...presets[preset], ...JSON.parse(sceneKey), mode: "strip", morphMode }),
    [preset, sceneKey, morphMode],
  );

  React.useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const prev = engineRef.current?.progress;
    let activeScene = baseScene;
    if (themed) {
      const { face, back } = themePaper(el);
      activeScene = { ...baseScene, paper: face, back };
    }
    const e = new OrigamiChainEngine(compiled.maxProgress, {
      damping: activeScene.damping,
      response: activeScene.response,
    });
    const draw = chainRenderer(el, compiled, activeScene, stepList);
    let shownStep = -1;
    e.onFrame = (p, fade) => {
      draw(p, fade, look.home(), look.dragged());
      const rounded = Math.round(Math.min(compiled.maxProgress, Math.max(0, p)));
      if (rounded !== shownStep) setStep((shownStep = rounded));
    };

    const resize = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      const w = Math.round(width * devicePixelRatio);
      const h = Math.round(height * devicePixelRatio);
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      if (!e.animating) e.setProgress(e.progress);
    });
    resize.observe(el);

    engineRef.current = e;
    e.seek(controlled ?? Math.min(compiled.maxProgress, prev ?? 0));

    return () => {
      resize.disconnect();
      e.pause();
    };
  }, [compiled, baseScene, stepList, look, themed, theme, controlled]);

  React.useEffect(() => {
    if (look.place({ tilt, turn })) redraw();
  }, [look, tilt, turn, redraw]);

  React.useEffect(() => {
    const el = canvasRef.current;
    const e = engineRef.current;
    if (!el || !e) return;
    if (!orbit && controlled !== undefined) return;
    if (!orbit) return e.bind(el, { span: () => Math.min(el.clientWidth * 0.6, 520) });
    return bindOrbit(el, {
      ...look.steer(
        (home) => viewAt(e.progress, home),
        (next) => {
          redraw();
          viewChange.current?.(next);
        },
      ),
      onTap: () => {
        if (controlled === undefined) e.advance();
      },
    });
  }, [compiled, baseScene, stepList, viewAt, look, themed, theme, controlled, orbit, redraw]);

  React.useEffect(() => {
    if (controlled !== undefined && engineRef.current) {
      engineRef.current.seek(controlled);
    }
  }, [controlled]);

  const atEnd = step >= compiled.maxProgress;

  return (
    <figure data-slot="origami-chain" className={className} {...props}>
      <canvas
        ref={canvasRef}
        {...(orbit ? orbitProps(label) : { role: "img", "aria-label": label })}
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
            onClick={() => (atEnd ? engineRef.current?.reverse() : engineRef.current?.play())}
            data-slot="origami-chain-toggle"
            className={toggleClassName ?? "min-h-9 border px-3 font-medium"}
          >
            {atEnd ? "Reverse" : "Play"}
          </button>
        </figcaption>
      )}
    </figure>
  );
}
