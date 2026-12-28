"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Sheet, useSheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { clamp01 } from "@/registry/fold-ui/lib/fold-ui/paper";
import { useFoldMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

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

function assignRef<T>(ref: React.Ref<T> | undefined, node: T | null) {
  if (typeof ref === "function") ref(node);
  else if (ref && typeof ref === "object") {
    (ref as React.MutableRefObject<T | null>).current = node;
  }
}

function setAttrInert(el: HTMLElement | null, inert: boolean) {
  if (!el) return;
  if (inert) {
    el.setAttribute("inert", "");
    el.setAttribute("aria-hidden", "true");
  } else {
    el.removeAttribute("inert");
    el.removeAttribute("aria-hidden");
  }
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
  const openRef = React.useRef(open);
  openRef.current = open;

  const contentId = React.useId();
  const seq = React.useMemo(() => normalizeWrapOrder(order), [order]);
  const reach = clampWrapReach(rawReach);
  const hasSeal = seal !== undefined && seal !== null;
  const resolvedSpeed = speed ?? (sheet.speed !== 1 ? sheet.speed : undefined);
  const initialProgress = open ? 0 : 1;

  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLElement | null>(null);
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
        const closedSide = clamped >= 0.5;
        const covered = !openRef.current || closedSide;
        if (covered) handFocusToTriggerIfInside();
        setAttrInert(content, covered);

        const openAlpha = closedSide ? 0 : 1 - clamped * 2;
        const closedAlpha = closedSide ? (clamped - 0.5) * 2 : 0;

        for (let i = 0; i < seq.length; i += 1) {
          const edge = seq[i]!;
          const flap = flapRefs.current[edge];
          const inside = insideRefs.current[edge];
          const outside = outsideRefs.current[edge];
          const sIn = shadeInsideRefs.current[edge];
          const sOut = shadeOutsideRefs.current[edge];
          if (!flap || !inside || !outside) continue;

          flap.dataset.flapRest = closedSide ? "closed" : "open";
          flap.style.transform = "";
          flap.style.willChange = "";
          flap.style.zIndex = String(closedSide ? 3 + i : 2);

          inside.style.transform = "";
          outside.style.transform = "none";
          inside.style.visibility = closedSide ? "hidden" : "";
          outside.style.visibility = closedSide ? "" : "hidden";
          inside.style.opacity = String(openAlpha);
          outside.style.opacity = String(closedAlpha);
          setAttrInert(inside, closedSide);
          setAttrInert(outside, !closedSide);

          if (sIn) sIn.style.opacity = "0";
          if (sOut) sOut.style.opacity = "0";
        }

        const sealEl = sealRef.current;
        if (sealEl) {
          const sealAlpha = hasSeal ? closedAlpha : 0;
          sealEl.style.opacity = String(sealAlpha);
          sealEl.style.visibility = sealAlpha <= 0.01 ? "hidden" : "";
          setAttrInert(sealEl, sealAlpha <= 0.01);
        }
        return;
      }

      const frame = computeWrapFrame(clamped, seq, hasSeal);
      const covered = !openRef.current || frame.contentCovered;
      if (covered) handFocusToTriggerIfInside();
      setAttrInert(content, covered);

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

        flap.style.zIndex = String(f.zIndex);
        setAttrInert(inside, f.showingOutside);
        setAttrInert(outside, !f.showingOutside);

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
          outside.style.transform = "none";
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

        const edgeShade =
          isFlatOpen || isFlatClosed
            ? "0"
            : (Math.sin((f.angle * Math.PI) / 180) * 0.28).toFixed(3);
        if (sIn) sIn.style.opacity = edgeShade;
        if (sOut) sOut.style.opacity = edgeShade;
      }

      const sealEl = sealRef.current;
      if (sealEl) {
        const hiddenSeal = frame.sealOpacity <= 0.01;
        sealEl.style.opacity = frame.sealOpacity.toFixed(3);
        sealEl.style.visibility = hiddenSeal ? "hidden" : "";
        setAttrInert(sealEl, hiddenSeal);
      }
    },
    [handFocusToTriggerIfInside, hasSeal, seq],
  );

  const motion = useFoldMotion({
    initial: initialProgress,
    spring: { damping: 1, response: 0.56 },
    speed: resolvedSpeed,
    elementRef: rootRef,
    onFrame: paint,
  });

  // Hand focus back immediately when closing so focus is never trapped inside an inert tree.
  React.useLayoutEffect(() => {
    if (!open) {
      handFocusToTriggerIfInside();
      setAttrInert(contentRef.current, true);
    }
  }, [open, handFocusToTriggerIfInside]);

  React.useEffect(() => {
    motion.to(open ? 0 : 1);
  }, [open, motion]);

  // Repaint if order or seal presence changes while resting.
  React.useLayoutEffect(() => {
    paint(
      motion.get(),
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
    );
  }, [motion, paint]);

  const initialFrame = computeWrapFrame(initialProgress, seq, hasSeal);

  const renderTrigger = () => {
    if (trigger === undefined || trigger === null) return null;
    if (
      React.isValidElement<Record<string, unknown>>(trigger) &&
      (trigger.type === "button" || typeof trigger.type !== "string")
    ) {
      const childProps = trigger.props;
      const childRef = childProps.ref as React.Ref<HTMLElement> | undefined;
      const childOnClick = childProps.onClick as
        | ((e: React.MouseEvent<HTMLElement>) => void)
        | undefined;
      return React.cloneElement(trigger, {
        ...childProps,
        ref: (node: HTMLElement | null) => {
          triggerRef.current = node;
          assignRef(childRef, node);
        },
        "data-slot": "wrap-trigger",
        "data-state": open ? "open" : "closed",
        "aria-expanded": open,
        "aria-controls": contentId,
        onClick: (event: React.MouseEvent<HTMLElement>) => {
          childOnClick?.(event);
          if (!event.defaultPrevented) toggle();
        },
      });
    }
    return (
      <button
        ref={(node) => {
          triggerRef.current = node;
        }}
        type="button"
        data-slot="wrap-trigger"
        data-state={open ? "open" : "closed"}
        aria-expanded={open}
        aria-controls={contentId}
        className="fold-wrap-trigger"
        onClick={toggle}
      >
        {trigger}
      </button>
    );
  };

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

  return (
    <div
      ref={(node) => {
        rootRef.current = node;
        assignRef(ref, node);
      }}
      data-slot="wrap"
      data-fold-component="wrap"
      data-state={open ? "open" : "closed"}
      data-fold-progress={initialProgress.toFixed(4)}
      className={cn("fold-wrap", className)}
      style={rootVars}
      {...rest}
    >
      {trigger !== undefined && trigger !== null && (
        <div className="fold-wrap-controls">{renderTrigger()}</div>
      )}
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
            if (!open && !event.defaultPrevented) {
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
              aria-hidden={!open || undefined}
              inert={!open || undefined}
              className="fold-wrap-content"
            >
              {children}
            </div>
          </Sheet>

          {ALL_EDGES.map((edge) => {
            const f = initialFrame.flaps[edge];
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
                style={{ zIndex: f.zIndex }}
              >
                <div
                  ref={(el) => {
                    insideRefs.current[edge] = el;
                  }}
                  data-side="inside"
                  aria-hidden={f.showingOutside || undefined}
                  inert={f.showingOutside || undefined}
                  className="fold-wrap-face fold-wrap-inside"
                  style={
                    isClosed
                      ? { visibility: "hidden", opacity: 0 }
                      : { opacity: 1 }
                  }
                >
                  <div
                    ref={(el) => {
                      shadeInsideRefs.current[edge] = el;
                    }}
                    aria-hidden="true"
                    className="fold-wrap-shade"
                    style={{ opacity: 0, backgroundColor: `rgb(${sheet.creaseColor})` }}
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
                  style={
                    isClosed
                      ? { transform: "none", opacity: 1 }
                      : { visibility: "hidden", opacity: 0 }
                  }
                >
                  <Sheet tone={tone} grain={grain} className="h-full w-full">
                    <div
                      ref={(el) => {
                        shadeOutsideRefs.current[edge] = el;
                      }}
                      aria-hidden="true"
                      className="fold-wrap-shade"
                      style={{ opacity: 0, backgroundColor: `rgb(${sheet.creaseColor})` }}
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
              aria-hidden={initialFrame.sealOpacity <= 0.01 || undefined}
              inert={initialFrame.sealOpacity <= 0.01 || undefined}
              className="fold-wrap-seal"
              style={{
                opacity: initialFrame.sealOpacity,
                visibility: initialFrame.sealOpacity <= 0.01 ? "hidden" : undefined,
              }}
            >
              {seal}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
