"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Sheet, useSheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { clamp01 } from "@/registry/fold-ui/lib/fold-ui/paper";
import { useFoldMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldBoxLidState = "closed" | "open" | "off";
export type FoldBoxHinge = "top" | "bottom" | "left" | "right";

/** Gap in pixels between the box and the lid when laid down in `"off"` state. */
export const BOX_LID_GAP = 16;

const BOX_RANGE: readonly [number, number] = [-1, 1];
const LIFT_END = 0.3;
const SLIDE_END = 0.72;
const EPS = 1e-4;

export type BoxFrame = {
  progress: number;
  /** Non-null only when resting flat in one of the three states. */
  rest: FoldBoxLidState | null;
  /** Hinge angle in degrees: 0 (closed/off) to 180 (open). */
  angle: number;
  /** True once turned past 90deg on the open branch so `lidInside` faces the viewer. */
  showingInside: boolean;
  /** Translation in pixels from the closed lid position. */
  tx: number;
  ty: number;
  /** Lift toward the viewer in pixels along +Z. Never uses scale. */
  z: number;
  /** Fraction of sideways travel completed along the off branch, 0 to 1. */
  slideFraction: number;
  /** True while the lid covers the box opening. */
  contentCovered: boolean;
};

/** Map a lid state to its scalar progress on the single `[-1, 1]` continuum. */
export function lidStateToProgress(state: FoldBoxLidState): -1 | 0 | 1 {
  if (state === "open") return -1;
  if (state === "off") return 1;
  return 0;
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function slideOffset(
  hinge: FoldBoxHinge,
  fraction: number,
  width: number,
  height: number,
  gap: number,
): { tx: number; ty: number } {
  switch (hinge) {
    case "top":
      return { tx: 0, ty: -fraction * (height + gap) };
    case "bottom":
      return { tx: 0, ty: fraction * (height + gap) };
    case "left":
      return { tx: -fraction * (width + gap), ty: 0 };
    case "right":
      return { tx: fraction * (width + gap), ty: 0 };
  }
}

/**
 * Compute lid pose from one scalar progress (`-1` open, `0` closed, `1` off).
 * On the off branch (`0 -> 1`), the lid lifts above the box wall depth before
 * any sideways travel begins, stays clear while sliding aside, and lowers flat
 * beside the box separated by `gap` with its outside face still up.
 */
export function computeBoxFrame(
  progress: number,
  options: {
    hinge?: FoldBoxHinge;
    depth?: number;
    width: number;
    height: number;
    gap?: number;
  },
): BoxFrame {
  const p = Math.min(1, Math.max(-1, progress));
  const hinge = options.hinge ?? "top";
  const depth = Math.max(4, options.depth ?? 24);
  const gap = Math.max(0, options.gap ?? BOX_LID_GAP);
  const width = Math.max(1, options.width);
  const height = Math.max(1, options.height);
  const liftHeight = depth + Math.max(18, Math.round(depth * 0.75));

  if (p <= -1 + EPS) {
    return {
      progress: -1,
      rest: "open",
      angle: 180,
      showingInside: true,
      tx: 0,
      ty: 0,
      z: 0,
      slideFraction: 0,
      contentCovered: false,
    };
  }

  if (Math.abs(p) <= EPS) {
    return {
      progress: 0,
      rest: "closed",
      angle: 0,
      showingInside: false,
      tx: 0,
      ty: 0,
      z: 0,
      slideFraction: 0,
      contentCovered: true,
    };
  }

  if (p >= 1 - EPS) {
    const { tx, ty } = slideOffset(hinge, 1, width, height, gap);
    return {
      progress: 1,
      rest: "off",
      angle: 0,
      showingInside: false,
      tx,
      ty,
      z: 0,
      slideFraction: 1,
      contentCovered: false,
    };
  }

  if (p < 0) {
    const t = -p;
    return {
      progress: p,
      rest: null,
      angle: t * 180,
      showingInside: t >= 0.5,
      tx: 0,
      ty: 0,
      z: 0,
      slideFraction: 0,
      contentCovered: t < 0.5,
    };
  }

  let z = 0;
  let slideFraction = 0;
  if (p <= LIFT_END) {
    z = smoothstep(p / LIFT_END) * liftHeight;
    slideFraction = 0;
  } else if (p <= SLIDE_END) {
    z = liftHeight;
    slideFraction = smoothstep((p - LIFT_END) / (SLIDE_END - LIFT_END));
  } else {
    const lowerT = smoothstep((p - SLIDE_END) / (1 - SLIDE_END));
    z = (1 - lowerT) * liftHeight;
    slideFraction = 1;
  }

  const { tx, ty } = slideOffset(hinge, slideFraction, width, height, gap);
  return {
    progress: p,
    rest: null,
    angle: 0,
    showingInside: false,
    tx,
    ty,
    z,
    slideFraction,
    contentCovered: slideFraction < 0.5,
  };
}

function hingeRotateTransform(hinge: FoldBoxHinge, angleDeg: number): string {
  const a = angleDeg.toFixed(2);
  switch (hinge) {
    case "top":
      return `rotateX(${a}deg)`;
    case "bottom":
      return `rotateX(${(-angleDeg).toFixed(2)}deg)`;
    case "left":
      return `rotateY(${(-angleDeg).toFixed(2)}deg)`;
    case "right":
      return `rotateY(${a}deg)`;
  }
}

function lidInsideBackface(hinge: FoldBoxHinge): string {
  return hinge === "left" || hinge === "right" ? "rotateY(180deg)" : "rotateX(180deg)";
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

export type FoldBoxProps = Omit<React.ComponentPropsWithoutRef<"div">, "children"> & {
  /** Controlled lid state: `"closed"`, `"open"` (hinged 180deg), or `"off"` (lifted and laid beside). */
  lidState?: FoldBoxLidState;
  /** Initial lid state in uncontrolled mode. Defaults to `"closed"`. */
  defaultLidState?: FoldBoxLidState;
  onLidStateChange?: (state: FoldBoxLidState) => void;
  /** Outside face of the lid. */
  lid?: React.ReactNode;
  /** Inside face of the lid, shown when `lidState="open"`. */
  lidInside?: React.ReactNode;
  /** Hinge edge and resting side for the lid. Defaults to `"top"`. */
  hinge?: FoldBoxHinge;
  /** Wall depth in pixels for the shallow box. Defaults to `24`. */
  depth?: number;
  /** Optional keyboard trigger control. Receives `aria-expanded`, `aria-controls`, and focus on close. */
  trigger?: React.ReactNode;
  tone?: SheetTone;
  /** Paper fibre grain opacity, 0 to 1. */
  grain?: number;
  /** Fold spring speed multiplier, 0.25 to 4. */
  speed?: number;
  className?: string;
  children?: React.ReactNode;
};

/**
 * A shallow two-sided paper box (`fold-box`) with three lid states (`open`,
 * `closed`, `off`) driven by one continuous interruptible progress from `-1`
 * through `0` to `1`. Lifting uses `translateZ` under perspective, never
 * `scale`, and the layout reserves the lid's resting space beside the box.
 */
export const FoldBox = React.forwardRef<HTMLDivElement, FoldBoxProps>(function FoldBox(
  {
    lidState: controlledState,
    defaultLidState = "closed",
    onLidStateChange,
    lid,
    lidInside,
    hinge = "top",
    depth: rawDepth = 24,
    trigger,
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
  const [uncontrolledState, setUncontrolledState] =
    React.useState<FoldBoxLidState>(defaultLidState);
  const isControlled = controlledState !== undefined;
  const lidState = isControlled ? controlledState : uncontrolledState;
  const lidStateRef = React.useRef(lidState);
  const prevProgressRef = React.useRef<number>(lidStateToProgress(lidState));
  const targetProgressRef = React.useRef<number>(lidStateToProgress(lidState));
  const prevStateRef = React.useRef<FoldBoxLidState>(lidState);

  if (lidStateRef.current !== lidState) {
    prevStateRef.current = lidStateRef.current;
    prevProgressRef.current = lidStateToProgress(lidStateRef.current);
    targetProgressRef.current = lidStateToProgress(lidState);
    lidStateRef.current = lidState;
  }

  const contentId = React.useId();
  const depth = Math.max(4, Math.round(Number.isFinite(rawDepth) ? rawDepth : 24));
  const resolvedSpeed = speed ?? (sheet.speed !== 1 ? sheet.speed : undefined);
  const initialProgress = lidStateToProgress(lidState);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const lidRef = React.useRef<HTMLDivElement>(null);
  const outsideRef = React.useRef<HTMLDivElement>(null);
  const insideRef = React.useRef<HTMLDivElement>(null);
  const shadeOutsideRef = React.useRef<HTMLDivElement>(null);
  const shadeInsideRef = React.useRef<HTMLDivElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLElement | null>(null);

  const setLidState = React.useCallback(
    (next: FoldBoxLidState) => {
      if (!isControlled) setUncontrolledState(next);
      onLidStateChange?.(next);
    },
    [isControlled, onLidStateChange],
  );

  const toggle = React.useCallback(() => {
    setLidState(lidStateRef.current === "closed" ? "open" : "closed");
  }, [setLidState]);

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
      const body = bodyRef.current;
      const lidEl = lidRef.current;
      const outsideEl = outsideRef.current;
      const insideEl = insideRef.current;
      const content = contentRef.current;
      if (!root || !lidEl || !outsideEl || !insideEl) return;

      const clamped = Math.min(1, Math.max(-1, p));
      root.dataset.foldProgress = clamped.toFixed(4);

      if (isReduced) {
        const fromP = prevProgressRef.current;
        const toP = targetProgressRef.current;
        const span = toP - fromP;
        const u = Math.abs(span) < 1e-4 ? 1 : clamp01((clamped - fromP) / span);
        const showingTarget = u >= 0.5;
        const activeState = showingTarget ? lidStateRef.current : prevStateRef.current;
        const alpha =
          Math.abs(span) < 1e-4
            ? 1
            : showingTarget
              ? (u - 0.5) * 2
              : 1 - u * 2;
        const showingInside = activeState === "open";
        const covered = lidStateRef.current === "closed" || activeState === "closed";

        if (covered) handFocusToTriggerIfInside();
        setAttrInert(content, covered);

        lidEl.dataset.lidRest = activeState;
        lidEl.style.transform = "";
        lidEl.style.willChange = "";
        lidEl.style.opacity = alpha.toFixed(3);
        lidEl.style.zIndex = activeState === "closed" ? "4" : "3";

        outsideEl.style.transform = "none";
        insideEl.style.transform = "none";
        outsideEl.style.visibility = showingInside ? "hidden" : "";
        outsideEl.style.opacity = showingInside ? "0" : "1";
        insideEl.style.visibility = showingInside ? "" : "hidden";
        insideEl.style.opacity = showingInside ? "1" : "0";
        setAttrInert(outsideEl, showingInside);
        setAttrInert(insideEl, !showingInside);

        if (shadeOutsideRef.current) shadeOutsideRef.current.style.opacity = "0";
        if (shadeInsideRef.current) shadeInsideRef.current.style.opacity = "0";
        return;
      }

      const rect = body?.getBoundingClientRect();
      const width = rect && rect.width > 1 ? rect.width : 240;
      const height = rect && rect.height > 1 ? rect.height : 160;
      const frame = computeBoxFrame(clamped, {
        hinge,
        depth,
        width,
        height,
        gap: BOX_LID_GAP,
      });

      const covered = lidStateRef.current === "closed" || frame.contentCovered;
      if (covered) handFocusToTriggerIfInside();
      setAttrInert(content, covered);
      setAttrInert(outsideEl, frame.showingInside);
      setAttrInert(insideEl, !frame.showingInside);

      lidEl.style.opacity = "";

      if (frame.rest !== null) {
        lidEl.dataset.lidRest = frame.rest;
        lidEl.style.transform = "";
        lidEl.style.willChange = "";
        lidEl.style.zIndex = frame.rest === "closed" ? "4" : "3";

        if (frame.rest === "open") {
          outsideEl.style.visibility = "hidden";
          outsideEl.style.opacity = "0";
          outsideEl.style.transform = "";
          insideEl.style.visibility = "";
          insideEl.style.opacity = "1";
          insideEl.style.transform = "none";
        } else {
          outsideEl.style.visibility = "";
          outsideEl.style.opacity = "1";
          outsideEl.style.transform = "none";
          insideEl.style.visibility = "hidden";
          insideEl.style.opacity = "0";
          insideEl.style.transform = "";
        }

        if (shadeOutsideRef.current) shadeOutsideRef.current.style.opacity = "0";
        if (shadeInsideRef.current) shadeInsideRef.current.style.opacity = "0";
        return;
      }

      // Mid-motion: always anchor from the closed box footprint so both the
      // open rotation and off lift/slide/lower stay continuous across p = 0.
      lidEl.dataset.lidRest = "closed";
      lidEl.style.willChange = "transform";
      lidEl.style.zIndex = "10";

      if (frame.progress < 0) {
        lidEl.style.transform = hingeRotateTransform(hinge, frame.angle);
        outsideEl.style.visibility = "";
        outsideEl.style.opacity = "";
        outsideEl.style.transform = "";
        insideEl.style.visibility = "";
        insideEl.style.opacity = "";
        insideEl.style.transform = lidInsideBackface(hinge);

        const edgeShade = (Math.sin((frame.angle * Math.PI) / 180) * 0.28).toFixed(3);
        if (shadeOutsideRef.current) shadeOutsideRef.current.style.opacity = edgeShade;
        if (shadeInsideRef.current) shadeInsideRef.current.style.opacity = edgeShade;
      } else {
        lidEl.style.transform = `translate3d(${frame.tx.toFixed(2)}px, ${frame.ty.toFixed(2)}px, ${frame.z.toFixed(2)}px)`;
        outsideEl.style.visibility = "";
        outsideEl.style.opacity = "1";
        outsideEl.style.transform = "none";
        insideEl.style.visibility = "hidden";
        insideEl.style.opacity = "0";
        insideEl.style.transform = "";

        if (shadeOutsideRef.current) shadeOutsideRef.current.style.opacity = "0";
        if (shadeInsideRef.current) shadeInsideRef.current.style.opacity = "0";
      }
    },
    [depth, handFocusToTriggerIfInside, hinge],
  );

  const motion = useFoldMotion({
    initial: initialProgress,
    range: BOX_RANGE,
    spring: { damping: 1, response: 0.44 },
    speed: resolvedSpeed,
    elementRef: rootRef,
    onFrame: paint,
  });

  // Hand focus back immediately when closing so focus is never trapped inside an inert tree.
  React.useLayoutEffect(() => {
    if (lidState === "closed") {
      handFocusToTriggerIfInside();
      setAttrInert(contentRef.current, true);
    }
  }, [lidState, handFocusToTriggerIfInside]);

  React.useEffect(() => {
    motion.to(lidStateToProgress(lidState));
  }, [lidState, motion]);

  // Repaint if hinge or depth changes while resting.
  React.useLayoutEffect(() => {
    paint(
      motion.get(),
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
    );
  }, [motion, paint]);

  const isExpanded = lidState !== "closed";
  const initialShowingInside = lidState === "open";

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
        "data-slot": "box-trigger",
        "data-lid-state": lidState,
        "aria-expanded": isExpanded,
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
        data-slot="box-trigger"
        data-lid-state={lidState}
        aria-expanded={isExpanded}
        aria-controls={contentId}
        className="fold-box-trigger"
        onClick={toggle}
      >
        {trigger}
      </button>
    );
  };

  const rootVars: React.CSSProperties = {
    ...(grain === undefined ? {} : { "--fold-grain": clamp01(grain) }),
    ...(speed === undefined ? {} : { "--fold-speed": Math.min(4, Math.max(0.25, speed)) }),
    "--fold-box-depth": `${depth}px`,
    "--fold-box-gap": `${BOX_LID_GAP}px`,
    ...style,
  } as React.CSSProperties;

  return (
    <div
      ref={(node) => {
        rootRef.current = node;
        assignRef(ref, node);
      }}
      data-slot="box"
      data-fold-component="box"
      data-lid-state={lidState}
      data-hinge={hinge}
      data-fold-progress={initialProgress.toFixed(4)}
      className={cn("fold-box", className)}
      style={rootVars}
      {...rest}
    >
      {trigger !== undefined && trigger !== null && (
        <div className="fold-box-controls">{renderTrigger()}</div>
      )}

      <div className="fold-box-stage" data-hinge={hinge}>
        <div
          ref={bodyRef}
          data-slot="box-body"
          data-hinge={hinge}
          data-lid-state={lidState}
          className="fold-box-body"
          style={{
            perspective: `${sheet.perspective}px`,
            perspectiveOrigin: "50% 50%",
          }}
        >
          <div className="fold-box-tray" data-slot="box-tray">
            <span aria-hidden="true" className="fold-box-wall fold-box-wall-top" />
            <span aria-hidden="true" className="fold-box-wall fold-box-wall-right" />
            <span aria-hidden="true" className="fold-box-wall fold-box-wall-bottom" />
            <span aria-hidden="true" className="fold-box-wall fold-box-wall-left" />
            <Sheet tone={tone} grain={grain} className="fold-box-floor">
              <div
                ref={contentRef}
                id={contentId}
                data-slot="box-content"
                data-lid-state={lidState}
                aria-hidden={!isExpanded || undefined}
                inert={!isExpanded || undefined}
                className="fold-box-content"
              >
                {children}
              </div>
            </Sheet>
          </div>

          <div
            ref={lidRef}
            data-slot="box-lid"
            data-hinge={hinge}
            data-lid-rest={lidState}
            className="fold-box-lid"
            style={{ zIndex: lidState === "closed" ? 4 : 3 }}
            onClick={(event) => {
              if (lidState === "closed" && !event.defaultPrevented) {
                setLidState("open");
              }
            }}
          >
            <div
              ref={outsideRef}
              data-side="outside"
              aria-hidden={initialShowingInside || undefined}
              inert={initialShowingInside || undefined}
              className="fold-box-lid-face fold-box-lid-outside"
              style={
                initialShowingInside
                  ? { visibility: "hidden", opacity: 0 }
                  : { transform: "none", opacity: 1 }
              }
            >
              <Sheet tone={tone} grain={grain} className="h-full w-full">
                <div className="fold-box-lid-inner">{lid}</div>
                <div
                  ref={shadeOutsideRef}
                  aria-hidden="true"
                  className="fold-box-shade"
                  style={{ opacity: 0, backgroundColor: `rgb(${sheet.creaseColor})` }}
                />
              </Sheet>
            </div>

            <div
              ref={insideRef}
              data-side="inside"
              aria-hidden={!initialShowingInside || undefined}
              inert={!initialShowingInside || undefined}
              className="fold-box-lid-face fold-box-lid-inside"
              style={
                initialShowingInside
                  ? { transform: "none", opacity: 1 }
                  : { visibility: "hidden", opacity: 0 }
              }
            >
              <div className="fold-box-lid-inner">{lidInside}</div>
              <div
                ref={shadeInsideRef}
                aria-hidden="true"
                className="fold-box-shade"
                style={{ opacity: 0, backgroundColor: `rgb(${sheet.creaseColor})` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
