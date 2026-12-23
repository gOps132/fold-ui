"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import {
  angleForLength,
  clamp01,
  paper,
  shade,
  type SpringConfig,
} from "./paper";
import {
  clampSpeed,
  useFoldMotion,
  useReducedMotion,
  type FoldAxis,
} from "./fold-motion";

/* -------------------------------------------------------------------------- */
/* 1. <Sheet> — Material, two-sided paper palette & unified light coordinate  */
/* -------------------------------------------------------------------------- */

export type SheetTone =
  | "surface"
  | "cream"
  | "stage"
  | "ink"
  | "indigo"
  | "accent"
  | "vermilion"
  | "cypress"
  | "celadon"
  | "ochre";

export type SheetMaterial = {
  back: string;
  light: number;
  grain: number;
  speed: number;
  perspective: number;
  creaseColor: string;
};

const DEFAULT_MATERIAL: SheetMaterial = {
  back: paper.back,
  light: 55,
  grain: 1,
  speed: 1,
  perspective: 1000,
  creaseColor: "var(--fold-crease, 17 19 20)",
};

const SheetContext = React.createContext<SheetMaterial>(DEFAULT_MATERIAL);

export function useSheet(): SheetMaterial {
  return React.useContext(SheetContext);
}

export type SheetProps<T extends React.ElementType = "div"> = {
  as?: T;
  tone?: SheetTone;
  /** Colour of the turned-back side (dog-ears, hinge undersides). */
  back?: string;
  light?: number;
  /** Paper fibre grain opacity multiplier (`0` smooth stock to `1` full washi). */
  grain?: number;
  /** Spring speed multiplier (`0.25` slower to `4` snappier). Inherited by child folds. */
  speed?: number;
  perspective?: number;
  /** `"r g b"` triplet or CSS variable used inside `rgb(...)` for crease shadows. */
  creaseColor?: string;
  padded?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
} & Omit<React.ComponentPropsWithoutRef<T>, "as" | "children" | "className" | "style">;

/**
 * Primitive 1: `<Sheet>`.
 * One cut-paper plane establishing the turned-back colour (`back`),
 * unified light direction, paper grain, fold speed, and 3D perspective for
 * every child `<Crease>` and `<OrigamiFigure>`.
 */
export function Sheet<T extends React.ElementType = "div">({
  as,
  tone = "surface",
  back,
  light,
  grain,
  speed,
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
      back: back ?? parent.back,
      light: light ?? parent.light,
      grain: grain !== undefined ? clamp01(grain) : parent.grain,
      speed: speed !== undefined ? clampSpeed(speed) : parent.speed,
      perspective: perspective ?? parent.perspective,
      creaseColor: creaseColor ?? parent.creaseColor,
    }),
    [back, light, grain, speed, perspective, creaseColor, parent],
  );

  const Comp = (as ?? "div") as React.ElementType;
  const cssVars: Record<string, string | number | undefined> = {};
  if (back !== undefined) {
    cssVars["--paper-back"] = back;
    cssVars["--fold-back"] = back;
  }
  if (grain !== undefined) {
    cssVars["--fold-grain"] = clamp01(grain);
  }
  if (speed !== undefined) {
    cssVars["--fold-speed"] = clampSpeed(speed);
  }
  if (creaseColor !== undefined) {
    cssVars["--fold-crease"] = creaseColor;
  }

  return (
    <SheetContext.Provider value={material}>
      <Comp
        data-fold-primitive="sheet"
        data-tone={tone}
        className={cn("fold-sheet", padded && "p-[var(--fold-pad)]", className)}
        style={{ ...(cssVars as React.CSSProperties), ...style }}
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
  /** Override spring speed multiplier (`0.25` to `4`). */
  speed?: number;
  creaseOpacity?: number;
  /** Allow dragging along the fold axis to open/close directly. */
  draggable?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Called when the hinge spring settles at 0 (closed) or 1 (open). */
  onSettle?: (progress: number) => void;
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
  /** Override spring speed multiplier (`0.25` to `4`). */
  speed?: number;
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
 *   crease lighting across 0deg->90deg->180deg, and automatic `inert` handoff at 90deg.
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
  speed,
  creaseOpacity = 0.36,
  draggable = false,
  onOpenChange,
  onSettle,
  className,
  flapClassName,
  children,
}: CreaseHingeProps) {
  const sheet = useSheet();
  const persp = perspective ?? sheet.perspective;
  const resolvedSpeed = speed ?? (sheet.speed !== 1 ? sheet.speed : undefined);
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
    speed: resolvedSpeed,
    elementRef: boxRef,
    onFrame: paint,
    onSettle,
  });

  // Keep layout measurement fresh when content resizes while open or mid-fold.
  React.useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const measure = () => {
      fullSizeRef.current = horizontal ? content.offsetWidth : content.offsetHeight;
      paint(
        motion.get(),
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
      );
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
  speed,
  draggable = true,
  onFlippedChange,
  className,
  children,
}: CreaseTurnProps) {
  const sheet = useSheet();
  const persp = perspective ?? sheet.perspective;
  const resolvedSpeed = speed ?? (sheet.speed !== 1 ? sheet.speed : undefined);
  const reduced = useReducedMotion();

  const stageRef = React.useRef<HTMLDivElement>(null);
  const leafRef = React.useRef<HTMLDivElement>(null);
  const sheenRef = React.useRef<HTMLDivElement>(null);
  const [showingBack, setShowingBack] = React.useState(flipped);
  const showingBackRef = React.useRef(flipped);
  // True when the turn that is about to swap faces started with focus inside the
  // stage: the face being turned away goes `inert`, so focus is handed over.
  const restoreFocusRef = React.useRef(false);

  const paint = React.useCallback(
    (p: number, isReduced: boolean) => {
      const leaf = leafRef.current;
      const sheen = sheenRef.current;
      if (!leaf) return;

      const overBack = p >= 0.5;
      if (overBack !== showingBackRef.current) {
        showingBackRef.current = overBack;
        const stage = stageRef.current;
        restoreFocusRef.current = !!stage && stage.contains(document.activeElement);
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
        leaf.style.transform =
          axis === "y" ? `rotateY(${angle.toFixed(2)}deg)` : `rotateX(${angle.toFixed(2)}deg)`;
        leaf.style.willChange = resting ? "" : "transform";
      }

      if (sheen) {
        // Darkest near 90deg edge-on turn, bright when flat.
        const edgeFactor = Math.sin(Math.min(Math.PI, Math.max(0, p * Math.PI)));
        sheen.style.opacity = (edgeFactor * 0.34).toFixed(3);
      }
    },
    [axis],
  );

  const motion = useFoldMotion({
    initial: flipped ? 1 : 0,
    spring: { damping: 1, response: 0.44, ...spring },
    speed: resolvedSpeed,
    elementRef: stageRef,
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
          (dragAxis === "x" ? stageRef.current?.clientWidth : stageRef.current?.clientHeight) ??
            260,
        ) * 0.72,
      onCommit: (target) => {
        onFlippedChange?.(target === 1);
      },
    });
  }, [axis, draggable, motion, onFlippedChange]);

  // After the faces swap, keep keyboard users in the card: move focus to the
  // newly active face (its `data-fold-turn-focus` control, else first focusable).
  React.useLayoutEffect(() => {
    if (!restoreFocusRef.current) return;
    restoreFocusRef.current = false;
    const face = stageRef.current?.querySelector<HTMLElement>(
      '[data-fold-primitive="face"][data-active="true"]',
    );
    const target =
      face?.querySelector<HTMLElement>("[data-fold-turn-focus]") ??
      face?.querySelector<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
    target?.focus();
  }, [showingBack]);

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
          draggable &&
            (axis === "y"
              ? "touch-pan-y cursor-grab active:cursor-grabbing"
              : "touch-pan-x cursor-grab active:cursor-grabbing"),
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
 * `aria-hidden` when turned away past 90deg, and cross-fades cleanly under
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
              zIndex: isActive ? 1 : 0,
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
