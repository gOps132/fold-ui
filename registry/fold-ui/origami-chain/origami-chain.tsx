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
  onReport,
  ...props
}: OrigamiChainProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const engineRef = React.useRef<OrigamiChainEngine | null>(null);
  const [step, setStep] = React.useState(0);

  const theme = React.useSyncExternalStore(
    subscribeTheme,
    () => (themed ? document.documentElement.dataset.theme ?? "" : ""),
    () => "",
  );

  const targetsKey = JSON.stringify(targets);
  const tolerance = fidelity?.tolerance;
  const maxPanels = fidelity?.maxPanels;
  const compiled = React.useMemo(
    () =>
      compileChain(JSON.parse(targetsKey) as OrigamiTarget[], {
        startShape,
        morphMode,
        fidelity: { tolerance, maxPanels },
        preserveColors,
      }),
    [targetsKey, startShape, morphMode, tolerance, maxPanels, preserveColors],
  );

  const reportRef = React.useRef(onReport);
  React.useEffect(() => {
    reportRef.current = onReport;
  });
  React.useEffect(() => reportRef.current?.(compiled.report), [compiled]);

  const sceneKey = JSON.stringify(scene ?? {});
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
    const draw = chainRenderer(el, compiled, activeScene);
    let shownStep = -1;
    e.onFrame = (p, fade) => {
      draw(p, fade);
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

    const unbind =
      controlled === undefined
        ? e.bind(el, { span: () => Math.min(el.clientWidth * 0.6, 520) })
        : () => {};
    engineRef.current = e;
    e.seek(controlled ?? Math.min(compiled.maxProgress, prev ?? 0));

    return () => {
      unbind();
      resize.disconnect();
      e.pause();
    };
  }, [compiled, baseScene, themed, theme, controlled]);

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
        role="img"
        aria-label={label}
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
