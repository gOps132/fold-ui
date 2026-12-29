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
  setElementInert,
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

export type CornerPosition =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

const CORNER_AXIS: Record<CornerPosition, readonly [number, number, number]> = {
  "top-left": [-1, 1, 0],
  "top-right": [-1, -1, 0],
  "bottom-left": [1, 1, 0],
  "bottom-right": [1, -1, 0],
};

function cornerRotateTransform(corner: CornerPosition, angleDeg: number): string {
  const [ax, ay, az] = CORNER_AXIS[corner];
  return `rotate3d(${ax}, ${ay}, ${az}, ${angleDeg.toFixed(2)}deg)`;
}

/** Deduplicate and normalize `corner` prop to an ordered array of corner positions. */
export function normalizeCorners(
  corner: CornerPosition | readonly CornerPosition[] = "top-right",
): CornerPosition[] {
  const raw = Array.isArray(corner) ? corner : [corner];
  const seen = new Set<CornerPosition>();
  const out: CornerPosition[] = [];
  for (const c of raw) {
    if (c in CORNER_AXIS && !seen.has(c)) {
      seen.add(c);
      out.push(c);
    }
  }
  return out.length ? out : ["top-right"];
}

/**
 * Resolve a corner fold leg length (CSS length or percentage) to pixels on a
 * `width × height` sheet. Percentages resolve against `min(width, height)` so
 * both legs are equal (45-degree crease) even on a non-square sheet, negative
 * sizes clamp to `0`, `em` resolves against the element's own font size while
 * `rem` resolves against the root font size, and any value is clamped to
 * `min(width, height) / 2` so two corners never meet past the middle.
 */
export function resolveCornerLeg(
  size: string | number | undefined,
  width: number,
  height: number,
  rootFontSize = 16,
  elementFontSize = rootFontSize,
): number {
  const shortSide = Math.max(0, Math.min(width, height));
  const maxLeg = shortSide / 2;
  if (maxLeg <= 0) return 0;

  if (size === undefined) {
    return Math.min(maxLeg, shortSide * 0.25);
  }
  if (typeof size === "number") {
    return Number.isFinite(size) ? Math.min(maxLeg, Math.max(0, size)) : 0;
  }

  const trimmed = size.trim();
  const pctMatch = /^(-?\d*\.?\d+)%$/.exec(trimmed);
  if (pctMatch) {
    const pct = Number.parseFloat(pctMatch[1] ?? "25");
    return Math.min(maxLeg, Math.max(0, shortSide * (pct / 100)));
  }

  const pxMatch = /^(-?\d*\.?\d+)px$/i.exec(trimmed);
  if (pxMatch) {
    return Math.min(maxLeg, Math.max(0, Number.parseFloat(pxMatch[1] ?? "0")));
  }

  const remMatch = /^(-?\d*\.?\d+)rem$/i.exec(trimmed);
  if (remMatch) {
    return Math.min(maxLeg, Math.max(0, Number.parseFloat(remMatch[1] ?? "0") * rootFontSize));
  }

  const emMatch = /^(-?\d*\.?\d+)em$/i.exec(trimmed);
  if (emMatch) {
    return Math.min(maxLeg, Math.max(0, Number.parseFloat(emMatch[1] ?? "0") * elementFontSize));
  }

  const plain = Number.parseFloat(trimmed);
  if (Number.isFinite(plain)) {
    return Math.min(maxLeg, Math.max(0, plain));
  }
  return Math.min(maxLeg, shortSide * 0.25);
}

/** Build the sheet-body `clip-path: polygon(...)` with the given corners cut away. */
export function cornerBodyClipPath(
  corners: readonly CornerPosition[],
  legExpr: string,
): string {
  const has = new Set(corners);
  const pts: string[] = [];
  if (has.has("top-left")) {
    pts.push(`0px ${legExpr}`, `${legExpr} 0px`);
  } else {
    pts.push("0px 0px");
  }
  if (has.has("top-right")) {
    pts.push(`calc(100% - ${legExpr}) 0px`, `100% ${legExpr}`);
  } else {
    pts.push("100% 0px");
  }
  if (has.has("bottom-right")) {
    pts.push(`100% calc(100% - ${legExpr})`, `calc(100% - ${legExpr}) 100%`);
  } else {
    pts.push("100% 100%");
  }
  if (has.has("bottom-left")) {
    pts.push(`${legExpr} 100%`, `0px calc(100% - ${legExpr})`);
  } else {
    pts.push("0px 100%");
  }
  return `polygon(${pts.join(", ")})`;
}

const CORNER_FLAT_EPS = 3e-3;

const CORNER_DIAGONAL: Record<
  CornerPosition,
  { x1: number; y1: number; x2: number; y2: number; aspect: string }
> = {
  "top-left": { x1: 0, y1: 100, x2: 100, y2: 0, aspect: "xMinYMin meet" },
  "top-right": { x1: 0, y1: 0, x2: 100, y2: 100, aspect: "xMaxYMin meet" },
  "bottom-left": { x1: 0, y1: 0, x2: 100, y2: 100, aspect: "xMinYMax meet" },
  "bottom-right": { x1: 0, y1: 100, x2: 100, y2: 0, aspect: "xMaxYMax meet" },
};

function parseCornerPercent(size: string | number | undefined): number | null {
  if (size === undefined) return 25;
  if (typeof size !== "string") return null;
  const match = /^(-?\d*\.?\d+)%$/.exec(size.trim());
  if (!match) return null;
  return Math.min(50, Math.max(0, Number.parseFloat(match[1] ?? "25")));
}

function initialCornerLeafSizeCss(size: string | number | undefined): string {
  const pct = parseCornerPercent(size);
  if (pct !== null) return `${pct}cqmin`;
  if (typeof size === "number") {
    const px = Number.isFinite(size) ? Math.max(0, size) : 0;
    return px === 0 ? "0px" : `min(${px}px, 50cqmin)`;
  }
  if (typeof size !== "string") return "25cqmin";
  const trimmed = size.trim();
  if (/^-\d*\.?\d+/.test(trimmed)) return "0px";
  return `min(${trimmed}, 50cqmin)`;
}

function initialCornerSsrLengthCss(size: string | number | undefined): string | null {
  if (parseCornerPercent(size) !== null) return null;
  if (typeof size === "number") {
    const px = Number.isFinite(size) ? Math.max(0, size) : 0;
    return px === 0 ? "0px" : `min(${px}px, 50%)`;
  }
  if (typeof size !== "string") return null;
  const trimmed = size.trim();
  if (/^-\d*\.?\d+/.test(trimmed)) return "0px";
  return `min(${trimmed}, 50%)`;
}

function ssrPercentageMaskStyle(
  corners: readonly CornerPosition[],
  pct: number,
): React.CSSProperties | undefined {
  if (pct <= 0) return undefined;
  const urls = corners.map((c) => {
    const aspect = CORNER_DIAGONAL[c].aspect;
    let points: string;
    if (c === "top-left") points = `0,0 ${pct},0 0,${pct}`;
    else if (c === "top-right") points = `${100 - pct},0 100,0 100,${pct}`;
    else if (c === "bottom-left") points = `0,${100 - pct} 0,100 ${pct},100`;
    else points = `100,${100 - pct} 100,100 ${100 - pct},100`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="${aspect}"><polygon points="${points}" fill="#fff"/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  });
  const layers = `${urls.join(", ")}, linear-gradient(#fff, #fff)`;
  return {
    maskImage: layers,
    WebkitMaskImage: layers,
    maskSize: "100% 100%",
    WebkitMaskSize: "100% 100%",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskComposite: "exclude",
    WebkitMaskComposite: "xor",
  };
}

export type CreaseCornerProps = Omit<React.HTMLAttributes<HTMLDivElement>, "children"> & {
  mode: "corner";
  /** Which corner or corners fold over. Defaults to `"top-right"`. */
  corner?: CornerPosition | readonly CornerPosition[];
  /** Length of both triangle legs (CSS length or percentage). Default `"25%"`, clamped so corners never meet past the middle. */
  size?: string | number;
  /** `true` lies flat (0deg), `false` folds the corner over (180deg). */
  open: boolean;
  /** Optional continuous progress override in `[0, 1]` (`1` flat, `0` folded). */
  progress?: number;
  perspective?: number;
  spring?: Partial<SpringConfig>;
  /** Override spring speed multiplier (`0.25` to `4`). */
  speed?: number;
  creaseOpacity?: number;
  /** Called when the corner spring settles at 0 (folded) or 1 (flat). */
  onSettle?: (progress: number) => void;
  className?: string;
  children?: React.ReactNode;
};

export type CreaseProps = CreaseHingeProps | CreaseTurnProps | CreaseCornerProps;

/**
 * Primitive 2: `<Crease>`.
 * - `mode="hinge"`: A single layout-coupled hinge (`top | bottom | left | right`).
 *   Computes exact foreshortening via `angleForLength` so neighbouring elements
 *   glide with the paper edge with zero gap and zero 2D scaling.
 * - `mode="turn"`: A reversible two-sided leaf carrying `<Face side="front">`
 *   and `<Face side="back">`, supporting 1:1 pointer drag, momentum flick,
 *   crease lighting across 0deg->90deg->180deg, and automatic `inert` handoff at 90deg.
 * - `mode="corner"`: A 45-degree diagonal corner fold (one or more corners)
 *   that turns plain two-sided paper over onto the sheet without duplicating children.
 */
export function Crease(props: CreaseProps) {
  if (props.mode === "turn") {
    return <TurnCrease {...props} />;
  }
  if (props.mode === "corner") {
    return <CornerCrease {...props} />;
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

  // Read through a ref so a new inline callback does not rebind a held drag.
  const onOpenChangeRef = React.useRef(onOpenChange);
  React.useLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange;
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
      onCommit: (target) => onOpenChangeRef.current?.(target === 1),
    });
  }, [draggable, edge, horizontal, motion]);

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

  // Read through a ref so a new inline callback does not rebind a held drag.
  const onFlippedChangeRef = React.useRef(onFlippedChange);
  React.useLayoutEffect(() => {
    onFlippedChangeRef.current = onFlippedChange;
  });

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
        onFlippedChangeRef.current?.(target === 1);
      },
    });
  }, [axis, draggable, motion]);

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

function hasAllFourCorners(corners: readonly CornerPosition[]): boolean {
  return (
    corners.includes("top-left") &&
    corners.includes("top-right") &&
    corners.includes("bottom-left") &&
    corners.includes("bottom-right")
  );
}

function CornerCrease({
  mode: _mode,
  corner = "top-right",
  size = "25%",
  open,
  progress,
  perspective,
  spring,
  speed,
  creaseOpacity = 0.36,
  onSettle,
  className,
  style,
  children,
  ...rest
}: CreaseCornerProps) {
  void _mode;
  const sheet = useSheet();
  const persp = perspective ?? sheet.perspective;
  const resolvedSpeed = speed ?? (sheet.speed !== 1 ? sheet.speed : undefined);
  const cornersKey = normalizeCorners(corner).join(",");
  const corners = React.useMemo(
    () => cornersKey.split(",") as CornerPosition[],
    [cornersKey],
  );
  const clipExpr = React.useMemo(
    () => cornerBodyClipPath(corners, "var(--fold-corner-size, var(--fold-corner-ssr-size, 0px))"),
    [corners],
  );
  const ssrPct = React.useMemo(() => parseCornerPercent(size), [size]);
  const initialLeafSize = React.useMemo(() => initialCornerLeafSizeCss(size), [size]);
  const initialSsrLength = React.useMemo(() => initialCornerSsrLengthCss(size), [size]);

  // Freeze the mount snapshot so React never paints the destination state for
  // one frame on toggle or parent re-render; paint() owns every dynamic style
  // and rest attribute after mount.
  const [mountSnapshot] = React.useState(() => {
    const p = clamp01(progress ?? (open ? 1 : 0));
    const isFlatOpen = p >= 1 - CORNER_FLAT_EPS;
    const isFlatClosed = p <= CORNER_FLAT_EPS;
    const fullyCovered =
      isFlatClosed && hasAllFourCorners(corners) && ssrPct !== null && ssrPct >= 50;
    let initialBodyStyle: React.CSSProperties | undefined;
    if (!isFlatOpen) {
      const base =
        ssrPct !== null ? ssrPercentageMaskStyle(corners, ssrPct) : { clipPath: clipExpr };
      initialBodyStyle = fullyCovered ? { ...base, visibility: "hidden" } : base;
    }
    return {
      progress: p,
      isClosedState: progress !== undefined ? progress <= 0.5 : !open,
      isFlatOpen,
      isFlatClosed,
      fullyCovered,
      initialBodyStyle,
      angle: (1 - p) * 180,
      showingBack: p < 0.5,
    };
  });

  // Pick up `<Sheet tone="..." grain={...}>` when wrapped as direct child so SSR
  // and theme switches keep the plain-paper corner front matched to the sheet.
  const childSheetProps = React.useMemo(() => {
    if (React.isValidElement(children)) {
      const props = children.props as { tone?: unknown; grain?: unknown };
      return {
        tone: typeof props.tone === "string" ? props.tone : undefined,
        grain: typeof props.grain === "number" ? clamp01(props.grain) : undefined,
      };
    }
    return { tone: undefined, grain: undefined };
  }, [children]);
  const childTone = childSheetProps.tone;
  const resolvedGrain = childSheetProps.grain ?? (sheet.grain !== 1 ? sheet.grain : undefined);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const leafRefs = React.useRef<Partial<Record<CornerPosition, HTMLDivElement | null>>>({});
  const frontRefs = React.useRef<Partial<Record<CornerPosition, HTMLDivElement | null>>>({});
  const backRefs = React.useRef<Partial<Record<CornerPosition, HTMLDivElement | null>>>({});
  const frontShadeRefs = React.useRef<Partial<Record<CornerPosition, HTMLDivElement | null>>>({});
  const backShadeRefs = React.useRef<Partial<Record<CornerPosition, HTMLDivElement | null>>>({});
  const probeRef = React.useRef<HTMLSpanElement>(null);
  const layoutRef = React.useRef({ w: 0, h: 0, legPx: 0, measured: false });

  const paint = React.useCallback(
    (p: number, isReduced: boolean) => {
      const root = rootRef.current;
      const body = bodyRef.current;
      if (!root || !body) return;

      const clamped = clamp01(p);
      const isFlatOpen = clamped >= 1 - CORNER_FLAT_EPS;
      const isFlatClosed = clamped <= CORNER_FLAT_EPS;
      const isResting = isFlatOpen || isFlatClosed;
      const angle = (1 - clamped) * 180;
      const showingBack = clamped < 0.5;
      const { w, h, legPx, measured } = layoutRef.current;
      const cornerSet = new Set(corners);
      const meetsX = measured && w > 0 && legPx * 2 >= w;
      const meetsY = measured && h > 0 && legPx * 2 >= h;
      const fullyCovered =
        isFlatClosed &&
        hasAllFourCorners(corners) &&
        (measured ? meetsX && meetsY : ssrPct !== null && ssrPct >= 50);

      if (measured || isFlatOpen) {
        body.style.maskImage = "";
        body.style.webkitMaskImage = "";
        body.style.maskComposite = "";
        body.style.webkitMaskComposite = "";
        body.style.maskSize = "";
        body.style.webkitMaskSize = "";
        body.style.maskRepeat = "";
        body.style.webkitMaskRepeat = "";
      }

      body.style.clipPath = isFlatOpen ? "" : clipExpr;
      body.style.visibility = fullyCovered ? "hidden" : "";
      setElementInert(body, fullyCovered);
      root.dataset.state = clamped <= 0.5 ? "closed" : "open";
      root.dataset.foldAngle = isReduced ? "0" : angle.toFixed(1);

      for (const c of corners) {
        const leaf = leafRefs.current[c];
        const front = frontRefs.current[c];
        const back = backRefs.current[c];
        const frontShadeEl = frontShadeRefs.current[c];
        const backShadeEl = backShadeRefs.current[c];
        if (!leaf || !front || !back) continue;

        const shareRight =
          meetsX &&
          ((c === "top-left" && cornerSet.has("top-right")) ||
            (c === "bottom-left" && cornerSet.has("bottom-right")));
        const shareBottom =
          meetsY &&
          ((c === "top-left" && cornerSet.has("bottom-left")) ||
            (c === "top-right" && cornerSet.has("bottom-right")));
        if (shareRight) leaf.setAttribute("data-seam-right", "shared");
        else leaf.removeAttribute("data-seam-right");
        if (shareBottom) leaf.setAttribute("data-seam-bottom", "shared");
        else leaf.removeAttribute("data-seam-bottom");
        if (isFlatClosed) leaf.setAttribute("data-corner-rest", "closed");
        else leaf.removeAttribute("data-corner-rest");

        if (showingBack) {
          front.setAttribute("inert", "");
          back.removeAttribute("inert");
        } else {
          front.removeAttribute("inert");
          back.setAttribute("inert", "");
        }
        front.dataset.active = showingBack ? "false" : "true";
        back.dataset.active = showingBack ? "true" : "false";

        if (isReduced) {
          leaf.style.transform = "";
          leaf.style.willChange = "";
          leaf.style.visibility = isFlatOpen ? "hidden" : "";
          front.style.transform = "";
          back.style.transform = "";
          front.style.visibility = isFlatClosed ? "hidden" : "";
          back.style.visibility = isFlatOpen ? "hidden" : "";
          front.style.opacity = isResting ? "" : String(clamped);
          back.style.opacity = isResting ? "" : String(1 - clamped);
          if (frontShadeEl) frontShadeEl.style.opacity = "0";
          if (backShadeEl) backShadeEl.style.opacity = "0";
          continue;
        }

        leaf.style.visibility = isFlatOpen ? "hidden" : "";
        if (isFlatOpen) {
          leaf.style.transform = "";
          leaf.style.willChange = "";
          front.style.visibility = "";
          front.style.transform = "";
          front.style.opacity = "";
          back.style.visibility = "hidden";
          back.style.transform = "";
          back.style.opacity = "";
        } else if (isFlatClosed) {
          leaf.style.transform = "";
          leaf.style.willChange = "";
          front.style.visibility = "hidden";
          front.style.transform = "";
          front.style.opacity = "";
          back.style.visibility = "";
          back.style.transform = "";
          back.style.opacity = "";
        } else {
          leaf.style.transform = cornerRotateTransform(c, angle);
          leaf.style.willChange = "transform";
          front.style.visibility = "";
          front.style.transform = "";
          front.style.opacity = "";
          back.style.visibility = "";
          back.style.transform = cornerRotateTransform(c, 180);
          back.style.opacity = "";
        }

        if (frontShadeEl) {
          frontShadeEl.style.opacity =
            isResting || creaseOpacity <= 0 ? "0" : (shade(angle) * creaseOpacity).toFixed(3);
        }
        if (backShadeEl) {
          backShadeEl.style.opacity =
            isResting || creaseOpacity <= 0
              ? "0"
              : (shade(180 - angle) * creaseOpacity).toFixed(3);
        }
      }
    },
    [clipExpr, corners, creaseOpacity, ssrPct],
  );

  const motion = useFoldMotion({
    initial: mountSnapshot.progress,
    spring,
    speed: resolvedSpeed,
    elementRef: rootRef,
    onFrame: paint,
    onSettle,
  });

  // Measure sheet dimensions so percentage sizes produce equal integer legs on
  // non-square sheets, em resolves against element font-size while rem uses
  // root font-size, and any CSS length is clamped to half the shorter side.
  React.useLayoutEffect(() => {
    const root = rootRef.current;
    const body = bodyRef.current;
    if (!root || !body) return;

    const measure = () => {
      const w = root.offsetWidth;
      const h = root.offsetHeight;
      if (w > 0 && h > 0) {
        const rootFont =
          typeof getComputedStyle === "function"
            ? Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
            : 16;
        const elemFont =
          typeof getComputedStyle === "function"
            ? Number.parseFloat(getComputedStyle(root).fontSize) || rootFont
            : rootFont;
        let leg: number;
        const sizeStr = typeof size === "string" ? size.trim() : "";
        if (
          typeof size === "string" &&
          !/^-?\d*\.?\d+(%|px|r?em)?$/i.test(sizeStr) &&
          probeRef.current
        ) {
          const measuredPx = Number.parseFloat(getComputedStyle(probeRef.current).width) || 0;
          leg = Math.min(Math.min(w, h) / 2, Math.max(0, measuredPx));
        } else {
          leg = resolveCornerLeg(size, w, h, rootFont, elemFont);
        }
        const legPx = leg > 0 ? Math.ceil(leg) : 0;
        layoutRef.current = { w, h, legPx, measured: true };
        root.style.setProperty("--fold-corner-size", `${legPx}px`);
      }

      if (!childTone && typeof getComputedStyle === "function") {
        const first = body.firstElementChild;
        if (first) {
          const bg = getComputedStyle(first).backgroundColor;
          if (bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") {
            root.style.setProperty("--fold-corner-front", bg);
          }
        }
      }

      paint(
        motion.get(),
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
      );
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, [childTone, motion, paint, size]);

  React.useEffect(() => {
    if (progress !== undefined) {
      motion.seek(clamp01(progress));
    } else {
      motion.to(open ? 1 : 0);
    }
  }, [open, progress, motion]);

  const needsProbe =
    typeof size === "string" && !/^-?\d*\.?\d+(%|px|r?em)?$/i.test(size.trim());

  const initialStageStyle = React.useMemo<React.CSSProperties>(
    () => ({
      perspective: `${persp}px`,
      perspectiveOrigin: "50% 50%",
      ...({ "--fold-corner-leaf-size": initialLeafSize } as React.CSSProperties),
    }),
    [persp, initialLeafSize],
  );

  const initialShadeStyle = React.useMemo<React.CSSProperties>(
    () => ({
      opacity: 0,
      backgroundColor: `rgb(${sheet.creaseColor})`,
    }),
    [sheet.creaseColor],
  );

  const initialLeafStyles = React.useMemo(() => {
    const out: Partial<Record<CornerPosition, React.CSSProperties>> = {};
    for (const c of corners) {
      out[c] = {
        visibility: mountSnapshot.isFlatOpen ? "hidden" : undefined,
        transform:
          mountSnapshot.isFlatOpen || mountSnapshot.isFlatClosed
            ? undefined
            : cornerRotateTransform(c, mountSnapshot.angle),
        willChange: mountSnapshot.isFlatOpen || mountSnapshot.isFlatClosed ? undefined : "transform",
      };
    }
    return out;
  }, [corners, mountSnapshot]);

  const initialFrontStyle = React.useMemo<React.CSSProperties | undefined>(
    () => (mountSnapshot.isFlatClosed ? { visibility: "hidden" } : undefined),
    [mountSnapshot.isFlatClosed],
  );

  const initialBackStyles = React.useMemo(() => {
    const out: Partial<Record<CornerPosition, React.CSSProperties | undefined>> = {};
    for (const c of corners) {
      out[c] = mountSnapshot.isFlatOpen
        ? { visibility: "hidden" }
        : mountSnapshot.isFlatClosed
          ? undefined
          : { transform: cornerRotateTransform(c, 180) };
    }
    return out;
  }, [corners, mountSnapshot]);

  const rootStyle = React.useMemo<React.CSSProperties>(
    () => ({
      ...(resolvedGrain !== undefined
        ? ({ "--fold-grain": resolvedGrain } as React.CSSProperties)
        : null),
      ...(initialSsrLength !== null
        ? ({ "--fold-corner-ssr-size": initialSsrLength } as React.CSSProperties)
        : null),
      ...style,
    }),
    [resolvedGrain, initialSsrLength, style],
  );

  return (
    <div
      ref={rootRef}
      data-fold-primitive="crease"
      data-fold-mode="corner"
      data-state={mountSnapshot.isClosedState ? "closed" : "open"}
      data-corner-tone={childTone}
      className={cn("fold-corner", className)}
      style={rootStyle}
      {...rest}
    >
      {needsProbe && (
        <span
          ref={probeRef}
          aria-hidden="true"
          className="pointer-events-none invisible absolute left-0 top-0 h-0"
          style={{ width: size }}
        />
      )}
      <div
        ref={bodyRef}
        className="fold-corner-body"
        aria-hidden={mountSnapshot.fullyCovered || undefined}
        inert={mountSnapshot.fullyCovered || undefined}
        style={mountSnapshot.initialBodyStyle}
      >
        {children}
      </div>
      <div className="fold-corner-stage" style={initialStageStyle}>
        {corners.map((c) => {
          const diag = CORNER_DIAGONAL[c];
          return (
            <div
              key={c}
              ref={(el) => {
                leafRefs.current[c] = el;
              }}
              data-fold-corner={c}
              data-corner-rest={mountSnapshot.isFlatClosed ? "closed" : undefined}
              className="fold-corner-leaf"
              style={initialLeafStyles[c]}
            >
              <div
                ref={(el) => {
                  frontRefs.current[c] = el;
                }}
                data-side="front"
                data-active={mountSnapshot.showingBack ? "false" : "true"}
                aria-hidden="true"
                inert={mountSnapshot.showingBack || undefined}
                className="fold-corner-face fold-corner-front"
                style={initialFrontStyle}
              >
                {creaseOpacity > 0 && (
                  <div
                    ref={(el) => {
                      frontShadeRefs.current[c] = el;
                    }}
                    aria-hidden="true"
                    className="fold-corner-shade"
                    style={initialShadeStyle}
                  />
                )}
              </div>
              <div
                ref={(el) => {
                  backRefs.current[c] = el;
                }}
                data-side="back"
                data-active={mountSnapshot.showingBack ? "true" : "false"}
                aria-hidden="true"
                inert={!mountSnapshot.showingBack || undefined}
                className="fold-corner-face fold-corner-back"
                style={initialBackStyles[c]}
              >
                {creaseOpacity > 0 && (
                  <div
                    ref={(el) => {
                      backShadeRefs.current[c] = el;
                    }}
                    aria-hidden="true"
                    className="fold-corner-shade"
                    style={initialShadeStyle}
                  />
                )}
                <svg
                  aria-hidden="true"
                  className="fold-corner-crease"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  <line
                    x1={diag.x1}
                    y1={diag.y1}
                    x2={diag.x2}
                    y2={diag.y2}
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </div>
            </div>
          );
        })}
      </div>
    </div>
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
