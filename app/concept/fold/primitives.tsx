"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import {
  angleForLength,
  clamp01,
  shade,
  type SpringConfig,
} from "@/registry/fold-ui/lib/fold-ui/paper";
import {
  createOrigami,
  type FoldInput,
  type OrigamiController,
  type OrigamiOptions,
} from "@/registry/fold-ui/lib/fold-ui/origami/sdk";
import type { ChainReport } from "@/registry/fold-ui/lib/fold-ui/origami/chain";
import type { FoldStep } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import type { View } from "@/registry/fold-ui/lib/fold-ui/origami/view";
import { useFoldMotion, useReducedMotion, type FoldAxis } from "./motion";

/* -------------------------------------------------------------------------- */
/* 1. <Sheet> — Material, two-sided paper palette & unified light coordinate  */
/* -------------------------------------------------------------------------- */

export type SheetTone = "cream" | "stage" | "indigo" | "vermilion" | "cypress" | "celadon" | "ochre";

export type SheetMaterial = {
  face: string;
  back: string;
  light: number;
  grain: number;
  perspective: number;
  creaseColor: string;
};

const DEFAULT_MATERIAL: SheetMaterial = {
  face: "#b83b2a",
  back: "#a8c2b9",
  light: 55,
  grain: 0.12,
  perspective: 1000,
  creaseColor: "22 32 42",
};

const SheetContext = React.createContext<SheetMaterial>(DEFAULT_MATERIAL);

export function useSheet(): SheetMaterial {
  return React.useContext(SheetContext);
}

export type SheetProps<T extends React.ElementType = "div"> = {
  as?: T;
  tone?: SheetTone;
  face?: string;
  back?: string;
  light?: number;
  grain?: number;
  perspective?: number;
  creaseColor?: string;
  padded?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
} & Omit<React.ComponentPropsWithoutRef<T>, "as" | "children" | "className" | "style">;

/**
 * Primitive 1: `<Sheet>`.
 * One cut-paper plane establishing two-sided colours (`face` / `back`),
 * unified light direction, paper grain, and 3D perspective for every child
 * `<Crease>` and `<OrigamiFigure>`.
 */
export function Sheet<T extends React.ElementType = "div">({
  as,
  tone = "cream",
  face,
  back,
  light,
  grain,
  perspective,
  creaseColor,
  padded = false,
  className,
  style,
  children,
  ...rest
}: SheetProps<T>) {
  const parent = useSheet();
  const material = React.useMemo<SheetMaterial>(
    () => ({
      face: face ?? parent.face,
      back: back ?? parent.back,
      light: light ?? parent.light,
      grain: grain ?? parent.grain,
      perspective: perspective ?? parent.perspective,
      creaseColor: creaseColor ?? parent.creaseColor,
    }),
    [face, back, light, grain, perspective, creaseColor, parent],
  );

  const Comp = (as ?? "div") as React.ElementType;
  const cssVars = {
    "--paper-face": material.face,
    "--paper-back": material.back,
    "--fold-face": material.face,
    "--fold-back": material.back,
    ...style,
  } as React.CSSProperties;

  return (
    <SheetContext.Provider value={material}>
      <Comp
        data-fold-primitive="sheet"
        data-tone={tone}
        className={cn("fold-sheet", padded && "p-[var(--orihon-pad)]", className)}
        style={cssVars}
        {...rest}
      >
        {children}
      </Comp>
    </SheetContext.Provider>
  );
}

/* -------------------------------------------------------------------------- */
/* 2 & 3. <Crease> & <Face> — Layout-coupled hinge & two-sided turning leaf   */
/* -------------------------------------------------------------------------- */

export type HingeEdge = "top" | "bottom" | "left" | "right";

const HINGE_ORIGIN: Record<HingeEdge, string> = {
  top: "50% 0%",
  bottom: "50% 100%",
  left: "0% 50%",
  right: "100% 50%",
};

const HINGE_ROTATE: Record<HingeEdge, (deg: number) => string> = {
  top: (a) => `rotateX(${-a}deg)`,
  bottom: (a) => `rotateX(${a}deg)`,
  left: (a) => `rotateY(${a}deg)`,
  right: (a) => `rotateY(${-a}deg)`,
};

const SHADE_DIRECTION: Record<HingeEdge, string> = {
  top: "to bottom",
  bottom: "to top",
  left: "to right",
  right: "to left",
};

type TurnContextValue = {
  axis: FoldAxis;
  showingBack: boolean;
};

const TurnContext = React.createContext<TurnContextValue | null>(null);

export type CreaseHingeProps = {
  mode?: "hinge";
  /** Open state: `true` lies flat (0deg), `false` folds shut (90deg). */
  open: boolean;
  /** Optional continuous progress override (e.g. from scroll). */
  progress?: number;
  edge?: HingeEdge;
  perspective?: number;
  spring?: Partial<SpringConfig>;
  creaseOpacity?: number;
  /** Allow dragging along the fold axis to open/close directly. */
  draggable?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  flapClassName?: string;
  children?: React.ReactNode;
};

export type CreaseTurnProps = {
  mode: "turn";
  /** `false` shows `<Face side="front">`, `true` turns 180deg to `<Face side="back">`. */
  flipped: boolean;
  axis?: FoldAxis;
  perspective?: number;
  spring?: Partial<SpringConfig>;
  /** Enable 1:1 pointer dragging across the leaf to turn it over. */
  draggable?: boolean;
  onFlippedChange?: (flipped: boolean) => void;
  className?: string;
  children?: React.ReactNode;
};

export type CreaseProps = CreaseHingeProps | CreaseTurnProps;

/**
 * Primitive 2: `<Crease>`.
 * - `mode="hinge"`: A single layout-coupled hinge (`top | bottom | left | right`).
 *   Computes exact foreshortening via `angleForLength` so neighbouring elements
 *   glide with the paper edge with zero gap and zero 2D scaling.
 * - `mode="turn"`: A reversible two-sided leaf carrying `<Face side="front">`
 *   and `<Face side="back">`, supporting 1:1 pointer drag, momentum flick,
 *   crease lighting across 0°→90°→180°, and automatic `inert` handoff at 90°.
 */
export function Crease(props: CreaseProps) {
  if (props.mode === "turn") {
    return <TurnCrease {...props} />;
  }
  return <HingeCrease {...props} />;
}

function HingeCrease({
  open,
  progress,
  edge = "top",
  perspective,
  spring,
  creaseOpacity = 0.36,
  draggable = false,
  onOpenChange,
  className,
  flapClassName,
  children,
}: CreaseHingeProps) {
  const sheet = useSheet();
  const persp = perspective ?? sheet.perspective;
  const horizontal = edge === "left" || edge === "right";
  const initialProgress = progress ?? (open ? 1 : 0);

  const boxRef = React.useRef<HTMLDivElement>(null);
  const flapRef = React.useRef<HTMLDivElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const shadeRef = React.useRef<HTMLDivElement>(null);
  const fullSizeRef = React.useRef(0);
  const [initialOpen] = React.useState(initialProgress > 0.5);

  const paint = React.useCallback(
    (p: number, reduced: boolean) => {
      const box = boxRef.current;
      const flap = flapRef.current;
      const content = contentRef.current;
      if (!box || !flap || !content) return;

      const clamped = clamp01(p);
      const full = fullSizeRef.current;
      const isFlatOpen = clamped >= 1 - 1e-4;
      const isShut = clamped <= 1e-4;

      if (reduced) {
        box.style[horizontal ? "width" : "height"] = isShut ? "0px" : "";
        box.style.visibility = isShut ? "hidden" : "";
        box.style.overflow = isShut ? "hidden" : "visible";
        flap.style.transform = "";
        flap.style.willChange = "";
        content.style.opacity = String(clamped);
        if (shadeRef.current) shadeRef.current.style.opacity = "0";
        box.dataset.foldAngle = "0";
        return;
      }

      const shown = clamped * full;
      const angle = isFlatOpen ? 0 : angleForLength(full, shown, persp);
      box.style[horizontal ? "width" : "height"] = isFlatOpen ? "" : `${shown}px`;
      box.style.visibility = isShut ? "hidden" : "";
      box.style.overflow = isShut ? "hidden" : "visible";
      // Strip transform completely when flat so text selection & subpixel AA stay native.
      flap.style.transform = isFlatOpen ? "" : HINGE_ROTATE[edge](angle);
      flap.style.willChange = isFlatOpen || isShut ? "" : "transform";
      content.style.opacity = "";
      if (shadeRef.current) {
        shadeRef.current.style.opacity = isFlatOpen ? "0" : String(shade(angle));
      }
      box.dataset.foldAngle = angle.toFixed(1);
    },
    [edge, horizontal, persp],
  );

  const motion = useFoldMotion({
    initial: initialProgress,
    spring,
    onFrame: paint,
  });

  // Keep layout measurement fresh across resizes without restarting springs.
  React.useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const measure = () => {
      fullSizeRef.current = horizontal ? content.offsetWidth : content.offsetHeight;
      paint(motion.get(), window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(content);
    return () => ro.disconnect();
  }, [horizontal, motion, paint]);

  React.useLayoutEffect(() => {
    if (open && boxRef.current) {
      boxRef.current.style.visibility = "";
    }
  }, [open]);

  React.useEffect(() => {
    if (progress !== undefined) {
      motion.seek(progress);
    } else {
      motion.to(open ? 1 : 0);
    }
  }, [open, progress, motion]);

  React.useEffect(() => {
    if (!draggable || !boxRef.current) return;
    const axis: FoldAxis = horizontal ? "x" : "y";
    const inverted = edge === "bottom" || edge === "right";
    return motion.bindDrag(boxRef.current, {
      axis,
      inverted,
      span: () => Math.max(80, fullSizeRef.current || 180),
      onCommit: (target) => onOpenChange?.(target === 1),
    });
  }, [draggable, edge, horizontal, motion, onOpenChange]);

  const hidden = progress !== undefined ? progress <= 0.01 : !open;

  return (
    <div
      ref={boxRef}
      data-fold-primitive="crease"
      data-fold-mode="hinge"
      data-fold-edge={edge}
      data-state={hidden ? "closed" : "open"}
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      className={cn("relative", className)}
      style={{
        perspective: `${persp}px`,
        perspectiveOrigin: HINGE_ORIGIN[edge],
        ...(initialOpen
          ? {}
          : { [horizontal ? "width" : "height"]: 0, visibility: "hidden", overflow: "hidden" }),
      }}
    >
      <div
        ref={flapRef}
        className={cn(
          "relative [backface-visibility:hidden]",
          horizontal ? "h-full w-max" : "w-full",
          edge === "bottom" && "absolute inset-x-0 bottom-0",
          edge === "right" && "absolute inset-y-0 right-0",
          flapClassName,
        )}
        style={{ transformOrigin: HINGE_ORIGIN[edge] }}
      >
        <div ref={contentRef} className={cn("relative", horizontal ? "h-full w-max" : "min-w-0")}>
          {children}
        </div>
        {creaseOpacity > 0 && (
          <div
            ref={shadeRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              opacity: initialOpen ? 0 : 1,
              background: `linear-gradient(${SHADE_DIRECTION[edge]}, rgb(${sheet.creaseColor} / ${creaseOpacity}), rgb(${sheet.creaseColor} / ${(creaseOpacity * 0.55).toFixed(3)}))`,
            }}
          />
        )}
      </div>
    </div>
  );
}

function TurnCrease({
  flipped,
  axis = "y",
  perspective,
  spring,
  draggable = true,
  onFlippedChange,
  className,
  children,
}: CreaseTurnProps) {
  const sheet = useSheet();
  const persp = perspective ?? sheet.perspective;
  const reduced = useReducedMotion();

  const stageRef = React.useRef<HTMLDivElement>(null);
  const leafRef = React.useRef<HTMLDivElement>(null);
  const sheenRef = React.useRef<HTMLDivElement>(null);
  const [showingBack, setShowingBack] = React.useState(flipped);
  const showingBackRef = React.useRef(flipped);

  const paint = React.useCallback(
    (p: number, isReduced: boolean) => {
      const leaf = leafRef.current;
      const sheen = sheenRef.current;
      if (!leaf) return;

      const overBack = p >= 0.5;
      if (overBack !== showingBackRef.current) {
        showingBackRef.current = overBack;
        setShowingBack(overBack);
      }

      if (isReduced) {
        leaf.style.transform = "";
        leaf.style.willChange = "";
        if (sheen) sheen.style.opacity = "0";
        return;
      }

      const angle = p * 180;
      const resting = Math.abs(p) < 1e-4 || Math.abs(p - 1) < 1e-4;
      if (resting && p < 0.5) {
        // Perfectly flat front: remove transform so text stays razor sharp.
        leaf.style.transform = "";
        leaf.style.willChange = "";
      } else {
        leaf.style.transform = axis === "y" ? `rotateY(${angle.toFixed(2)}deg)` : `rotateX(${angle.toFixed(2)}deg)`;
        leaf.style.willChange = resting ? "" : "transform";
      }

      if (sheen) {
        // Darkest near 90° edge-on turn, bright when flat.
        const edgeFactor = Math.sin(Math.min(Math.PI, Math.max(0, p * Math.PI)));
        sheen.style.opacity = (edgeFactor * 0.34).toFixed(3);
      }
    },
    [axis],
  );

  const motion = useFoldMotion({
    initial: flipped ? 1 : 0,
    spring: { damping: 1, response: 0.44, ...spring },
    onFrame: paint,
  });

  React.useEffect(() => {
    motion.to(flipped ? 1 : 0);
  }, [flipped, motion]);

  React.useEffect(() => {
    if (!draggable || !stageRef.current) return;
    // Rotating around Y is a horizontal page turn (drag X); around X is vertical (drag Y).
    const dragAxis: FoldAxis = axis === "y" ? "x" : "y";
    return motion.bindDrag(stageRef.current, {
      axis: dragAxis,
      span: () =>
        Math.max(
          120,
          (dragAxis === "x" ? stageRef.current?.clientWidth : stageRef.current?.clientHeight) ?? 260,
        ) * 0.72,
      onCommit: (target) => {
        const next = target === 1;
        onFlippedChange?.(next);
      },
    });
  }, [axis, draggable, motion, onFlippedChange]);

  const contextValue = React.useMemo<TurnContextValue>(
    () => ({ axis, showingBack }),
    [axis, showingBack],
  );

  return (
    <TurnContext.Provider value={contextValue}>
      <div
        ref={stageRef}
        data-fold-primitive="crease"
        data-fold-mode="turn"
        data-flipped={flipped ? "true" : "false"}
        className={cn(
          "fold-turn-stage select-none sm:select-text",
          draggable && (axis === "y" ? "touch-pan-y cursor-grab active:cursor-grabbing" : "touch-pan-x cursor-grab active:cursor-grabbing"),
          className,
        )}
        style={{ perspective: `${persp}px` }}
      >
        <div
          ref={leafRef}
          className="fold-turn-leaf"
          style={
            reduced
              ? undefined
              : flipped
                ? { transform: axis === "y" ? "rotateY(180deg)" : "rotateX(180deg)" }
                : undefined
          }
        >
          {children}
          <div
            ref={sheenRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20"
            style={{
              opacity: 0,
              background: `linear-gradient(125deg, rgb(${sheet.creaseColor} / 0.55), transparent 55%, rgb(${sheet.creaseColor} / 0.35))`,
            }}
          />
        </div>
      </div>
    </TurnContext.Provider>
  );
}

export type FaceProps = React.HTMLAttributes<HTMLDivElement> & {
  side: "front" | "back";
};

/**
 * Primitive 3: `<Face>`.
 * One side of a turning `<Crease mode="turn">`. Holds real interactive HTML,
 * selectable copy, and focusable controls. Automatically becomes `inert` and
 * `aria-hidden` when turned away past 90°, and cross-fades cleanly under
 * `prefers-reduced-motion`.
 */
export function Face({ side, className, style, children, ...rest }: FaceProps) {
  const turn = React.useContext(TurnContext);
  const reduced = useReducedMotion();
  const axis = turn?.axis ?? "y";
  const isActive = turn ? (side === "back" ? turn.showingBack : !turn.showingBack) : side === "front";

  return (
    <div
      data-fold-primitive="face"
      data-side={side}
      data-axis={axis}
      data-active={isActive ? "true" : "false"}
      aria-hidden={!isActive || undefined}
      inert={!isActive || undefined}
      className={cn("fold-face", className)}
      style={{
        ...(reduced
          ? {
              transform: "none",
              opacity: isActive ? 1 : 0,
              transition: "opacity 180ms ease",
              pointerEvents: isActive ? "auto" : "none",
            }
          : {}),
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. <OrigamiFigure> — Bridge to the uncut-sheet canvas origami engine       */
/* -------------------------------------------------------------------------- */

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
  grain?: number;
  light?: number;
  shading?: number;
  shadow?: number;
  lines?: boolean;
  lineWidth?: number;
  damping?: number;
  response?: number;
  /** Fallback SVG markup shown during SSR and while the worker compiles. */
  fallbackSvg?: string;
  onStep?: (step: number) => void;
  onProgress?: (progress: number) => void;
  onReport?: (report: ChainReport, compileMs: number) => void;
  className?: string;
  style?: React.CSSProperties;
};

/**
 * Primitive 5: `<OrigamiFigure>`.
 * Escapes CSS 3D single hinges into the full uncut-sheet origami engine
 * (`createOrigami`) while inheriting the enclosing `<Sheet>`'s two-sided
 * colours, light vector, and paper grain. Renders a crisp inline SVG until
 * JavaScript mounts and the background solver finishes.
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

    const paperFace = face ?? sheet.face;
    const paperBack = back ?? sheet.back;
    const paperGrain = grain ?? sheet.grain;
    const paperLight = light ?? sheet.light;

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
          response,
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
        response,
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
