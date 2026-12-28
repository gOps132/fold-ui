"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Sheet, useSheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { clamp01, shade } from "@/registry/fold-ui/lib/fold-ui/paper";
import {
  assignRef,
  renderFoldTrigger,
  setElementInert,
  useFoldMotion,
} from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type WrapEdge = "left" | "right" | "bottom" | "top";

export const DEFAULT_WRAP_ORDER: readonly WrapEdge[] = ["left", "right", "bottom", "top"];

const ALL_EDGES: readonly WrapEdge[] = ["left", "right", "bottom", "top"];
const SEAL_SLOT_START = 0.9;

export type WrapFlapFrame = {
  edge: WrapEdge;
  /** 0 = flat open outside base; 1 = flat closed over base. */
  fold: number;
  /** Angle in degrees from 0 (open) to 180 (closed). */
  angle: number;
  /** True strictly while turning between flat states. */
  moving: boolean;
  /** True once turned past 90deg so the outside face faces the viewer. */
  showingOutside: boolean;
  /** Explicit paint layer so moving flaps paint on top and closed flaps stack in closing order. */
  zIndex: number;
};

export type WrapFrame = {
  progress: number;
  flaps: Record<WrapEdge, WrapFlapFrame>;
  sealOpacity: number;
  contentCovered: boolean;
};

/** Normalize a custom closing order so all four edges appear exactly once. */
export function normalizeWrapOrder(order?: readonly WrapEdge[]): WrapEdge[] {
  const seen = new Set<WrapEdge>();
  const out: WrapEdge[] = [];
  for (const edge of order ?? DEFAULT_WRAP_ORDER) {
    if (ALL_EDGES.includes(edge) && !seen.has(edge)) {
      seen.add(edge);
      out.push(edge);
    }
  }
  for (const edge of DEFAULT_WRAP_ORDER) {
    if (!seen.has(edge)) {
      seen.add(edge);
      out.push(edge);
    }
  }
  return out;
}

/** Clamp flap reach over the base to `[0.25, 1]`, defaulting to `0.6`. */
export function clampWrapReach(reach?: number): number {
  if (typeof reach !== "number" || !Number.isFinite(reach)) return 0.6;
  return Math.min(1, Math.max(0.25, reach));
}

/**
 * Compute all four flap folds, paint layers, seal opacity, and content
 * coverage from a single scalar progress (`0` = open, `1` = closed).
 * Flaps occupy strictly non-overlapping intervals so at most one flap is ever
 * between flat states, and the seal appears only once the last flap is down.
 */
export function computeWrapFrame(
  progress: number,
  order: readonly WrapEdge[] = DEFAULT_WRAP_ORDER,
  hasSeal = true,
): WrapFrame {
  const p = clamp01(progress);
  const seq = normalizeWrapOrder(order);
  const flapEnd = hasSeal ? SEAL_SLOT_START : 1;
  const seg = flapEnd / 4;

  const flaps = {} as Record<WrapEdge, WrapFlapFrame>;
  let anyOver = false;

  for (let i = 0; i < 4; i += 1) {
    const edge = seq[i]!;
    const start = i * seg;
    const end = (i + 1) * seg;
    const fold = p <= start ? 0 : p >= end ? 1 : clamp01((p - start) / seg);
    const moving = fold > 1e-4 && fold < 1 - 1e-4;
    const closed = fold >= 1 - 1e-4;
    const showingOutside = fold >= 0.5;
    if (showingOutside) anyOver = true;

    const zIndex = moving ? 10 : closed ? 3 + i : 2;
    flaps[edge] = {
      edge,
      fold,
      angle: fold * 180,
      moving,
      showingOutside,
      zIndex,
    };
  }

  const sealOpacity =
    !hasSeal || p <= flapEnd
      ? 0
      : clamp01((p - flapEnd) / (1 - flapEnd));

  return {
    progress: p,
    flaps,
    sealOpacity,
    contentCovered: anyOver,
  };
}

function flapRotateTransform(edge: WrapEdge, angleDeg: number): string {
  const a = angleDeg.toFixed(2);
  switch (edge) {
    case "left":
      return `rotateY(${a}deg)`;
    case "right":
      return `rotateY(${(-angleDeg).toFixed(2)}deg)`;
    case "top":
      return `rotateX(${(-angleDeg).toFixed(2)}deg)`;
    case "bottom":
      return `rotateX(${a}deg)`;
  }
}

function flapOutsideBackface(edge: WrapEdge): string {
  return edge === "left" || edge === "right" ? "rotateY(180deg)" : "rotateX(180deg)";
}

export type FoldWrapProps = Omit<React.ComponentPropsWithoutRef<"div">, "children"> & {
  /** Controlled open state (`true` = unwrapped, `false` = folded shut). */
  open?: boolean;
  /** Initial open state in uncontrolled mode. Defaults to `false` (closed). */
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Optional keyboard trigger control. Receives `aria-expanded`, `aria-controls`, and focus on close. */
  trigger?: React.ReactNode;
  /** Closing order of the four flaps; opening runs in reverse. Default: left, right, bottom, top. */
  order?: readonly WrapEdge[];
  /** Fraction of the base each flap covers, from 0.25 to 1. Default 0.6. */
  reach?: number;
  /** Optional node rendered at the centre of the closed wrap once the last flap settles. */
  seal?: React.ReactNode;
  tone?: SheetTone;
  /** Paper fibre grain opacity, 0 to 1. */
  grain?: number;
  /** Fold spring speed multiplier, 0.25 to 4. */
  speed?: number;
  className?: string;
  children?: React.ReactNode;
};

/**
 * A four-flap paper wrap (`fold-wrap`). One continuous spring progress drives
 * all four flaps in sequence with zero overlap so flaps never cross, and
 * reversing mid-fold unwinds smoothly with live velocity.
 */
export const FoldWrap = React.forwardRef<HTMLDivElement, FoldWrapProps>(function FoldWrap(
  {
    open: controlledOpen,
    defaultOpen = false,
    onOpenChange,
    trigger,
    order,
    reach: rawReach,
    seal,
    tone = "surface",
    grain,
    speed,
    className,
    style,
    children,
    ...rest
  },
  ref,
) {
  const sheet = useSheet();
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const contentId = React.useId();
  const seqKey = normalizeWrapOrder(order).join(",");
  const seq = React.useMemo(() => seqKey.split(",") as WrapEdge[], [seqKey]);
  const reach = clampWrapReach(rawReach);
  const hasSeal = seal !== undefined && seal !== null;
  const hasCustomTrigger = trigger !== undefined && trigger !== null;
  const resolvedSpeed = speed ?? (sheet.speed !== 1 ? sheet.speed : undefined);

  // Freeze mount-time snapshot so React never overwrites paint()-owned styles or attributes on toggle/re-render.
  const [mountSnapshot] = React.useState(() => {
    const progress = open ? 0 : 1;
    return {
      open,
      progress,
      frame: computeWrapFrame(progress, seq, hasSeal),
    };
  });

  const openRef = React.useRef(mountSnapshot.open);
  const lastTargetRef = React.useRef(mountSnapshot.progress);
  const didMountPaintRef = React.useRef(false);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const coverTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const sealRef = React.useRef<HTMLDivElement>(null);
  const flapRefs = React.useRef<Partial<Record<WrapEdge, HTMLDivElement | null>>>({});
  const insideRefs = React.useRef<Partial<Record<WrapEdge, HTMLDivElement | null>>>({});
  const outsideRefs = React.useRef<Partial<Record<WrapEdge, HTMLDivElement | null>>>({});
  const shadeInsideRefs = React.useRef<Partial<Record<WrapEdge, HTMLDivElement | null>>>({});
  const shadeOutsideRefs = React.useRef<Partial<Record<WrapEdge, HTMLDivElement | null>>>({});

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  const toggle = React.useCallback(() => {
    setOpen(!openRef.current);
  }, [setOpen]);

  const handFocusToTriggerIfInside = React.useCallback(() => {
    const content = contentRef.current;
    const active = document.activeElement;
    if (content && active && content.contains(active)) {
      const target = triggerRef.current;
      if (target && target.isConnected) {
        target.focus();
      }
    }
  }, []);

  const paint = React.useCallback(
    (p: number, isReduced: boolean) => {
      const root = rootRef.current;
      const content = contentRef.current;
      if (!root) return;

      const clamped = clamp01(p);
      root.dataset.foldProgress = clamped.toFixed(4);

      if (isReduced) {
        const isFlatOpen = clamped <= 1e-4;
        const isFlatClosed = clamped >= 1 - 1e-4;
        const closedSide = clamped >= 0.5;
        const covered = !openRef.current || closedSide;
        if (covered) handFocusToTriggerIfInside();
        setElementInert(content, covered);

        for (let i = 0; i < seq.length; i += 1) {
          const edge = seq[i]!;
          const flap = flapRefs.current[edge];
          const inside = insideRefs.current[edge];
          const outside = outsideRefs.current[edge];
          const sIn = shadeInsideRefs.current[edge];
          const sOut = shadeOutsideRefs.current[edge];
          if (!flap || !inside || !outside) continue;

          flap.style.transform = "";
          flap.style.willChange = "";
          inside.style.transform = "";
          outside.style.transform = "";
          if (sIn) sIn.style.opacity = "0";
          if (sOut) sOut.style.opacity = "0";

          if (isFlatOpen) {
            flap.removeAttribute("data-reduced-fade");
            flap.dataset.flapRest = "open";
            flap.style.zIndex = "2";
            inside.style.visibility = "";
            inside.style.opacity = "1";
            outside.style.visibility = "hidden";
            outside.style.opacity = "0";
            setElementInert(inside, false);
            setElementInert(outside, true);
          } else if (isFlatClosed) {
            flap.removeAttribute("data-reduced-fade");
            flap.dataset.flapRest = "closed";
            flap.style.zIndex = String(3 + i);
            inside.style.visibility = "hidden";
            inside.style.opacity = "0";
            outside.style.visibility = "";
            outside.style.opacity = "1";
            setElementInert(inside, true);
            setElementInert(outside, false);
          } else {
            // Single ~180 ms cross-fade between open and closed resting footprints: combined opacity is always 1.
            flap.dataset.reducedFade = "true";
            flap.dataset.flapRest = closedSide ? "closed" : "open";
            flap.style.zIndex = String(3 + i);
            inside.style.visibility = "";
            outside.style.visibility = "";
            inside.style.opacity = (1 - clamped).toFixed(3);
            outside.style.opacity = clamped.toFixed(3);
            setElementInert(inside, closedSide);
            setElementInert(outside, !closedSide);
          }
        }

        const sealEl = sealRef.current;
        if (sealEl) {
          const sealAlpha = hasSeal ? clamped : 0;
          sealEl.style.opacity = sealAlpha.toFixed(3);
          sealEl.style.visibility = sealAlpha <= 0.01 ? "hidden" : "";
          setElementInert(sealEl, sealAlpha <= 0.01);
        }
        return;
      }

      const frame = computeWrapFrame(clamped, seq, hasSeal);
      const covered = !openRef.current || frame.contentCovered;
      if (covered) handFocusToTriggerIfInside();
      setElementInert(content, covered);

      for (const edge of ALL_EDGES) {
        const f = frame.flaps[edge];
        const flap = flapRefs.current[edge];
        const inside = insideRefs.current[edge];
        const outside = outsideRefs.current[edge];
        const sIn = shadeInsideRefs.current[edge];
        const sOut = shadeOutsideRefs.current[edge];
        if (!flap || !inside || !outside) continue;

        const isFlatOpen = f.fold <= 1e-4;
        const isFlatClosed = f.fold >= 1 - 1e-4;

        flap.removeAttribute("data-reduced-fade");
        flap.style.zIndex = String(f.zIndex);
        setElementInert(inside, f.showingOutside);
        setElementInert(outside, !f.showingOutside);

        if (isFlatOpen) {
          flap.dataset.flapRest = "open";
          flap.style.transform = "";
          flap.style.willChange = "";
          inside.style.visibility = "";
          inside.style.opacity = "1";
          inside.style.transform = "";
          outside.style.visibility = "hidden";
          outside.style.opacity = "0";
          outside.style.transform = "";
        } else if (isFlatClosed) {
          flap.dataset.flapRest = "closed";
          flap.style.transform = "";
          flap.style.willChange = "";
          inside.style.visibility = "hidden";
          inside.style.opacity = "0";
          inside.style.transform = "";
          outside.style.visibility = "";
          outside.style.opacity = "1";
          outside.style.transform = "";
        } else {
          flap.dataset.flapRest = "open";
          flap.style.transform = flapRotateTransform(edge, f.angle);
          flap.style.willChange = "transform";
          inside.style.visibility = "";
          inside.style.opacity = "";
          inside.style.transform = "";
          outside.style.visibility = "";
          outside.style.opacity = "";
          outside.style.transform = flapOutsideBackface(edge);
        }

        const angleFromFlat = f.angle <= 90 ? f.angle : 180 - f.angle;
        const edgeShade =
          isFlatOpen || isFlatClosed
            ? "0"
            : (shade(angleFromFlat) * 0.28).toFixed(3);
        if (sIn) sIn.style.opacity = edgeShade;
        if (sOut) sOut.style.opacity = edgeShade;
      }

      const sealEl = sealRef.current;
      if (sealEl) {
        const hiddenSeal = frame.sealOpacity <= 0.01;
        sealEl.style.opacity = frame.sealOpacity.toFixed(3);
        sealEl.style.visibility = hiddenSeal ? "hidden" : "";
        setElementInert(sealEl, hiddenSeal);
      }
    },
    [handFocusToTriggerIfInside, hasSeal, seq],
  );

  const motion = useFoldMotion({
    initial: mountSnapshot.progress,
    spring: { damping: 1, response: 0.56 },
    speed: resolvedSpeed,
    elementRef: rootRef,
    onFrame: paint,
  });

  // Keep openRef in sync outside render, manage cover trigger availability, and hand focus back on close.
  React.useLayoutEffect(() => {
    openRef.current = open;
    const coverTrigger = coverTriggerRef.current;
    if (!open) {
      if (coverTrigger) {
        coverTrigger.hidden = false;
        setElementInert(coverTrigger, false);
      }
      handFocusToTriggerIfInside();
      setElementInert(contentRef.current, true);
    } else if (coverTrigger) {
      coverTrigger.hidden = true;
      setElementInert(coverTrigger, true);
    }
  }, [open, handFocusToTriggerIfInside]);

  React.useEffect(() => {
    const nextTarget = open ? 0 : 1;
    if (nextTarget === lastTargetRef.current) return;
    lastTargetRef.current = nextTarget;
    motion.to(nextTarget);
  }, [open, motion]);

  // Repaint only if order or seal presence changes after mount.
  React.useLayoutEffect(() => {
    if (!didMountPaintRef.current) {
      didMountPaintRef.current = true;
      return;
    }
    paint(
      motion.get(),
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
    );
  }, [motion, paint]);

  const initialStyles = React.useMemo(() => {
    const flaps = {} as Record<WrapEdge, React.CSSProperties>;
    const insides = {} as Record<WrapEdge, React.CSSProperties>;
    const outsides = {} as Record<WrapEdge, React.CSSProperties>;
    for (const edge of ALL_EDGES) {
      const f = mountSnapshot.frame.flaps[edge];
      const isClosed = f.fold >= 1 - 1e-4;
      flaps[edge] = { zIndex: f.zIndex };
      insides[edge] = isClosed ? { visibility: "hidden", opacity: 0 } : { opacity: 1 };
      outsides[edge] = isClosed ? { opacity: 1 } : { visibility: "hidden", opacity: 0 };
    }
    const sealStyle: React.CSSProperties = {
      opacity: mountSnapshot.frame.sealOpacity,
      visibility: mountSnapshot.frame.sealOpacity <= 0.01 ? "hidden" : undefined,
    };
    return { flaps, insides, outsides, sealStyle };
  }, [mountSnapshot]);

  const initialShadeStyle = React.useMemo<React.CSSProperties>(
    () => ({ opacity: 0, backgroundColor: `rgb(${sheet.creaseColor})` }),
    [sheet.creaseColor],
  );

  const stageStyle: React.CSSProperties = {
    gridTemplateColumns: `minmax(0, ${reach}fr) minmax(0, 1fr) minmax(0, ${reach}fr)`,
    gridTemplateRows: `${reach}fr 1fr ${reach}fr`,
    ...({ "--fold-wrap-reach": reach } as React.CSSProperties),
  };

  const rootVars: React.CSSProperties = {
    ...(grain === undefined ? {} : { "--fold-grain": clamp01(grain) }),
    ...(speed === undefined ? {} : { "--fold-speed": Math.min(4, Math.max(0.25, speed)) }),
    ...style,
  } as React.CSSProperties;

  const renderedTrigger = hasCustomTrigger
    ? renderFoldTrigger({
        trigger,
        triggerRef,
        slot: "wrap-trigger",
        className: "fold-wrap-trigger",
        expanded: open,
        controlsId: contentId,
        onToggle: toggle,
        dataAttributes: { "data-state": open ? "open" : "closed" },
      })
    : null;

  return (
    <div
      ref={(node) => {
        rootRef.current = node;
        assignRef(ref, node);
      }}
      data-slot="wrap"
      data-fold-component="wrap"
      data-state={open ? "open" : "closed"}
      data-fold-progress={mountSnapshot.progress.toFixed(4)}
      className={cn("fold-wrap", className)}
      style={rootVars}
      {...rest}
    >
      {hasCustomTrigger && <div className="fold-wrap-controls">{renderedTrigger}</div>}
      <div className="fold-wrap-stage" style={stageStyle}>
        <div
          data-slot="wrap-base"
          data-state={open ? "open" : "closed"}
          className="fold-wrap-base"
          style={{
            perspective: `${sheet.perspective}px`,
            perspectiveOrigin: "50% 50%",
          }}
          onClick={(event) => {
            if (!openRef.current && !event.defaultPrevented) {
              setOpen(true);
            }
          }}
        >
          <Sheet
            tone={tone}
            grain={grain}
            className="fold-wrap-sheet"
          >
            <div
              ref={contentRef}
              id={contentId}
              data-slot="wrap-content"
              data-state={open ? "open" : "closed"}
              aria-hidden={!mountSnapshot.open || undefined}
              inert={!mountSnapshot.open || undefined}
              className="fold-wrap-content"
            >
              {children}
            </div>
          </Sheet>

          {!hasCustomTrigger && (
            <button
              ref={(node) => {
                coverTriggerRef.current = node;
                triggerRef.current = node;
              }}
              type="button"
              data-slot="wrap-trigger"
              data-state={open ? "open" : "closed"}
              aria-label="Unwrap"
              aria-expanded={open}
              aria-controls={contentId}
              hidden={mountSnapshot.open || undefined}
              inert={mountSnapshot.open || undefined}
              className="fold-wrap-cover-trigger"
              onClick={(event) => {
                event.stopPropagation();
                setOpen(true);
              }}
            />
          )}

          {ALL_EDGES.map((edge) => {
            const f = mountSnapshot.frame.flaps[edge];
            const isClosed = f.fold >= 1 - 1e-4;
            return (
              <div
                key={edge}
                ref={(el) => {
                  flapRefs.current[edge] = el;
                }}
                data-fold-flap={edge}
                data-flap-rest={isClosed ? "closed" : "open"}
                className="fold-wrap-flap"
                style={initialStyles.flaps[edge]}
              >
                <div
                  ref={(el) => {
                    insideRefs.current[edge] = el;
                  }}
                  data-side="inside"
                  aria-hidden={f.showingOutside || undefined}
                  inert={f.showingOutside || undefined}
                  className="fold-wrap-face fold-wrap-inside"
                  style={initialStyles.insides[edge]}
                >
                  <div
                    ref={(el) => {
                      shadeInsideRefs.current[edge] = el;
                    }}
                    aria-hidden="true"
                    className="fold-wrap-shade"
                    style={initialShadeStyle}
                  />
                </div>
                <div
                  ref={(el) => {
                    outsideRefs.current[edge] = el;
                  }}
                  data-side="outside"
                  aria-hidden={!f.showingOutside || undefined}
                  inert={!f.showingOutside || undefined}
                  className="fold-wrap-face fold-wrap-outside"
                  style={initialStyles.outsides[edge]}
                >
                  <Sheet tone={tone} grain={grain} className="h-full w-full">
                    <div
                      ref={(el) => {
                        shadeOutsideRefs.current[edge] = el;
                      }}
                      aria-hidden="true"
                      className="fold-wrap-shade"
                      style={initialShadeStyle}
                    />
                  </Sheet>
                </div>
              </div>
            );
          })}

          {hasSeal && (
            <div
              ref={sealRef}
              data-slot="wrap-seal"
              aria-hidden={mountSnapshot.frame.sealOpacity <= 0.01 || undefined}
              inert={mountSnapshot.frame.sealOpacity <= 0.01 || undefined}
              className="fold-wrap-seal"
              style={initialStyles.sealStyle}
            >
              {seal}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
