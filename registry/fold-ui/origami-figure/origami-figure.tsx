"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import {
  createOrigami,
  type FoldInput,
  type OrigamiController,
  type OrigamiOptions,
} from "@/registry/fold-ui/lib/fold-ui/origami/sdk";
import type { ChainReport } from "@/registry/fold-ui/lib/fold-ui/origami/chain";
import type { FoldStep } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import type { View } from "@/registry/fold-ui/lib/fold-ui/origami/view";
import { paper } from "@/registry/fold-ui/lib/fold-ui/paper";
import { useSheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { clampSpeed } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type OrigamiFigureHandle = {
  play(): void;
  reverse(): void;
  toggle(): void;
  stepTo(step: number): void;
  seek(progress: number): void;
};

export type OrigamiFigureProps = {
  targets: FoldInput | readonly FoldInput[];
  label: string;
  startShape?: OrigamiOptions["startShape"];
  surface?: OrigamiOptions["surface"];
  preset?: OrigamiOptions["preset"];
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
 * `<OrigamiFigure>`: Standalone escape hatch into the uncut-sheet origami
 * canvas engine (`createOrigami`). Inherits two-sided colours, light angle,
 * and fold speed from any enclosing `<Sheet>`, while keeping the plain CSS 3D
 * building blocks free of the geometry solver.
 */
export const OrigamiFigure = React.forwardRef<OrigamiFigureHandle, OrigamiFigureProps>(
  function OrigamiFigure(
    {
      targets,
      label,
      startShape = "square",
      surface = "table",
      preset = "crisp",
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
      shading = 0.72,
      shadow = 0.44,
      lines = true,
      lineWidth = 0.45,
      damping = 1,
      response = 0.75,
      speed,
      fallbackSvg,
      onStep,
      onProgress,
      onReport,
      className,
      style,
    },
    ref,
  ) {
    const sheet = useSheet();
    const canvasRef = React.useRef<HTMLCanvasElement>(null);
    const ctrlRef = React.useRef<OrigamiController | null>(null);
    const startedAtRef = React.useRef<number>(0);
    const [ready, setReady] = React.useState(false);

    const callbacksRef = React.useRef({ onStep, onProgress, onReport });
    React.useLayoutEffect(() => {
      callbacksRef.current = { onStep, onProgress, onReport };
    });

    const paperFace = face ?? paper.face;
    const paperBack = back ?? sheet.back;
    const paperGrain = grain ?? Number((sheet.grain * 0.12).toFixed(3));
    const paperLight = light ?? sheet.light;
    const effectiveResponse = response / clampSpeed(speed ?? sheet.speed);

    const options = React.useMemo<OrigamiOptions>(
      () => ({
        targets,
        label,
        startShape,
        surface,
        preset,
        view,
        steps,
        scroll,
        progress,
        start,
        autoplay,
        orbit,
        themed: false,
        scene: {
          paper: paperFace,
          back: paperBack,
          grain: paperGrain,
          light: paperLight,
          shading,
          shadow,
          lines,
          lineWidth,
          damping,
          response: effectiveResponse,
        },
        onStep: (s) => callbacksRef.current.onStep?.(s),
        onProgress: (p) => callbacksRef.current.onProgress?.(p),
        onReport: (report) => {
          setReady(true);
          const ms = Math.round(performance.now() - startedAtRef.current);
          callbacksRef.current.onReport?.(report, ms);
        },
      }),
      [
        targets,
        label,
        startShape,
        surface,
        preset,
        view,
        steps,
        scroll,
        progress,
        start,
        autoplay,
        orbit,
        paperFace,
        paperBack,
        paperGrain,
        paperLight,
        shading,
        shadow,
        lines,
        lineWidth,
        damping,
        effectiveResponse,
      ],
    );

    React.useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      startedAtRef.current = performance.now();
      const ctrl = createOrigami(canvas, options);
      ctrlRef.current = ctrl;
      if (ctrl.ready) setReady(true);
      return () => {
        ctrl.destroy();
        ctrlRef.current = null;
      };
      // Mount once; subsequent option changes call `update()`.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    React.useEffect(() => {
      ctrlRef.current?.update(options);
    }, [options]);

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

    return (
      <div
        data-fold-primitive="origami-figure"
        data-ready={ready ? "true" : "false"}
        className={cn("relative h-full w-full", className)}
        style={style}
      >
        {fallbackSvg && !ready && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center p-8 opacity-80"
            style={{ color: paperFace }}
            dangerouslySetInnerHTML={{ __html: fallbackSvg }}
          />
        )}
        <canvas
          ref={canvasRef}
          className={cn(
            "block h-full w-full select-none",
            !scroll && progress === undefined && "cursor-grab active:cursor-grabbing",
          )}
        />
      </div>
    );
  },
);
