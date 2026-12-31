"use client";

/**
 * What the React origami components share: the props that say how a fold looks and plays, the
 * canvas with its fallback drawing, and the life of the controller on it. It solves nothing.
 */
import * as React from "react";
import { cn } from "@/lib/utils";
import type { OrigamiController, PlaybackOptions } from "@/registry/fold-ui/lib/fold-ui/origami/controller";
import type { ChainReport } from "@/registry/fold-ui/lib/fold-ui/origami/chain-play";
import type { FoldStep } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import type { View } from "@/registry/fold-ui/lib/fold-ui/origami/view";
import { paper } from "@/registry/fold-ui/lib/fold-ui/paper";
import { useSheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { clampSpeed } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type OrigamiStageHandle = {
  play(): void;
  reverse(): void;
  toggle(): void;
  stepTo(step: number): void;
  seek(progress: number): void;
};

export type OrigamiStageProps = {
  label: string;
  surface?: PlaybackOptions["surface"];
  preset?: PlaybackOptions["preset"];
  view?: Partial<View>;
  steps?: readonly FoldStep[];
  scroll?: boolean | string;
  progress?: number;
  start?: number;
  autoplay?: boolean;
  orbit?: boolean;
  /** Override paper colours; otherwise inherits from enclosing `<Sheet>`. */
  face?: string;
  back?: string;
  /** Canvas paper grain intensity (0 to 1); defaults to subtle washi (`0.12`). */
  grain?: number;
  light?: number;
  shading?: number;
  shadow?: number;
  lines?: boolean;
  lineWidth?: number;
  damping?: number;
  response?: number;
  /** Optional speed multiplier (0.25 to 4); inherits from `<Sheet>`. */
  speed?: number;
  /** Fallback SVG markup shown during SSR and while the worker compiles. */
  fallbackSvg?: string;
  onStep?: (step: number) => void;
  onProgress?: (progress: number) => void;
  onReport?: (report: ChainReport, compileMs: number) => void;
  className?: string;
  style?: React.CSSProperties;
};

/**
 * The options of a controller, from the props of a component. `themed` leaves the look to the CSS
 * `--fold-*` properties, as `<fold-origami>` does: only the props actually given are passed on.
 */
export function useStageOptions(
  {
    label,
    surface = "table",
    preset,
    view,
    steps,
    scroll = false,
    progress,
    start = 0,
    autoplay = false,
    orbit = false,
    face,
    back,
    grain,
    light,
    shading,
    shadow,
    lines,
    lineWidth,
    damping,
    response,
    speed,
    onStep,
    onProgress,
    onReport,
  }: OrigamiStageProps,
  themed = false,
) {
  const [ready, setReady] = React.useState(false);
  const startedAtRef = React.useRef<number>(0);
  const sheet = useSheet();

  const callbacksRef = React.useRef({ onStep, onProgress, onReport });
  React.useLayoutEffect(() => {
    callbacksRef.current = { onStep, onProgress, onReport };
  });

  const own = <T,>(value: T | undefined, otherwise: T) => value ?? (themed ? undefined : otherwise);
  const paperFace = face ?? paper.face;
  const sceneFace = own(face, paper.face);
  const paperBack = own(back, sheet.back);
  const paperGrain = own(grain, Number((sheet.grain * 0.12).toFixed(3)));
  const paperLight = own(light, sheet.light);
  const paperShading = own(shading, 0.72);
  const paperShadow = own(shadow, 0.44);
  const paperLines = own(lines, true);
  const paperLineWidth = own(lineWidth, 0.45);
  const paperDamping = own(damping, 1);
  const given = response ?? (themed && speed === undefined ? undefined : 0.75);
  const effectiveResponse = given === undefined ? undefined : given / clampSpeed(speed ?? sheet.speed);
  const paperPreset = own(preset, "crisp");

  const options = React.useMemo<PlaybackOptions & { label: string }>(() => {
    const scene = {
      paper: sceneFace,
      back: paperBack,
      grain: paperGrain,
      light: paperLight,
      shading: paperShading,
      shadow: paperShadow,
      lines: paperLines,
      lineWidth: paperLineWidth,
      damping: paperDamping,
      response: effectiveResponse,
    };
    return {
      label,
      surface,
      preset: paperPreset,
      view,
      steps,
      scroll,
      progress,
      start,
      autoplay,
      orbit,
      themed,
      // An option that is not given must be absent, or it would blank the preset's own value.
      scene: Object.fromEntries(Object.entries(scene).filter(([, value]) => value !== undefined)),
      onStep: (s) => callbacksRef.current.onStep?.(s),
      onProgress: (p) => callbacksRef.current.onProgress?.(p),
      onReport: (report) => {
        setReady(true);
        const ms = Math.round(performance.now() - startedAtRef.current);
        callbacksRef.current.onReport?.(report, ms);
      },
    };
  }, [
    label,
    surface,
    paperPreset,
    view,
    steps,
    scroll,
    progress,
    start,
    autoplay,
    orbit,
    themed,
    sceneFace,
    paperBack,
    paperGrain,
    paperLight,
    paperShading,
    paperShadow,
    paperLines,
    paperLineWidth,
    paperDamping,
    effectiveResponse,
  ]);

  return { options, ready, setReady, startedAtRef, paperFace };
}

/** A controller on a canvas of the component's own, kept in step with `options`. */
export function useStageController<Options extends PlaybackOptions>(
  ref: React.ForwardedRef<OrigamiStageHandle>,
  options: Options,
  stage: Pick<ReturnType<typeof useStageOptions>, "setReady" | "startedAtRef">,
  create: (canvas: HTMLCanvasElement, options: Options) => OrigamiController<Options>,
  /** False leaves the canvas alone, and the fallback drawing in view. */
  enabled = true,
  /** Takes over what creating or updating the controller throws. Without it, that is thrown on. */
  onError?: (error: unknown) => void,
) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const ctrlRef = React.useRef<OrigamiController<Options> | null>(null);
  const { setReady, startedAtRef } = stage;
  const guarded = (act: () => void) => {
    try {
      act();
    } catch (error) {
      if (!onError) throw error;
      setReady(false);
      onError(error);
    }
  };

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled) return;
    startedAtRef.current = performance.now();
    guarded(() => {
      ctrlRef.current = create(canvas, options);
      if (ctrlRef.current.ready) setReady(true);
    });
    return () => {
      ctrlRef.current?.destroy();
      ctrlRef.current = null;
      setReady(false);
    };
    // Mount once; subsequent option changes call `update()`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  React.useEffect(() => {
    if (enabled) guarded(() => ctrlRef.current?.update(options));
    // A new `onError` or `guarded` alone is nothing to update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, enabled]);

  React.useImperativeHandle(
    ref,
    () => ({
      play: () => ctrlRef.current?.play(),
      reverse: () => ctrlRef.current?.reverse(),
      toggle: () => ctrlRef.current?.toggle(),
      stepTo: (step) => ctrlRef.current?.stepTo(step),
      seek: (p) => ctrlRef.current?.seek(p),
    }),
    [],
  );

  return canvasRef;
}

export function OrigamiStage({
  primitive,
  canvasRef,
  ready,
  face,
  draggable,
  fallbackSvg,
  className,
  style,
}: {
  primitive: string;
  canvasRef: React.Ref<HTMLCanvasElement>;
  ready: boolean;
  face: string;
  draggable: boolean;
  fallbackSvg?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      data-fold-primitive={primitive}
      data-ready={ready ? "true" : "false"}
      className={cn("relative h-full w-full", className)}
      style={style}
    >
      {fallbackSvg && !ready && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center p-8 opacity-80"
          style={{ color: face }}
          dangerouslySetInnerHTML={{ __html: fallbackSvg }}
        />
      )}
      <canvas
        ref={canvasRef}
        className={cn(
          "block h-full w-full select-none",
          draggable && "cursor-grab active:cursor-grabbing",
        )}
      />
    </div>
  );
}
