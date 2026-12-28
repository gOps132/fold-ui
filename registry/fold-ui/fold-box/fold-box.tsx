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

  const contentId = React.useId();
  const depth = Math.max(4, Math.round(Number.isFinite(rawDepth) ? rawDepth : 24));
  const resolvedSpeed = speed ?? (sheet.speed !== 1 ? sheet.speed : undefined);

  // Freeze mount-time snapshot so React never overwrites paint()-owned styles or attributes on toggle/re-render.
  const [mountSnapshot] = React.useState(() => ({
    lidState,
    progress: lidStateToProgress(lidState),
    showingInside: lidState === "open",
    isExpanded: lidState !== "closed",
  }));

  const lidStateRef = React.useRef<FoldBoxLidState>(mountSnapshot.lidState);
  const lastTargetRef = React.useRef<number>(mountSnapshot.progress);
  const didMountPaintRef = React.useRef(false);
  const boxSizeRef = React.useRef<{ width: number; height: number }>({
    width: 240,
    height: 160,
  });

  const rootRef = React.useRef<HTMLDivElement>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const lidRef = React.useRef<HTMLDivElement>(null);
  const ghostRef = React.useRef<HTMLDivElement>(null);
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

  const measureBox = React.useCallback(() => {
    const body = bodyRef.current;
    if (!body) return;
    const rect = body.getBoundingClientRect();
    if (rect.width > 1 && rect.height > 1) {
      boxSizeRef.current = { width: rect.width, height: rect.height };
    }
  }, []);

  React.useLayoutEffect(() => {
    measureBox();
    const body = bodyRef.current;
    if (!body) return;
    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(() => measureBox());
      ro.observe(body);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", measureBox);
    return () => window.removeEventListener("resize", measureBox);
  }, [measureBox]);

  const paint = React.useCallback(
    (p: number, isReduced: boolean) => {
      const root = rootRef.current;
      const lidEl = lidRef.current;
      const ghostEl = ghostRef.current;
      const outsideEl = outsideRef.current;
      const insideEl = insideRef.current;
      const content = contentRef.current;
      if (!root || !lidEl || !outsideEl || !insideEl) return;

      const clamped = Math.min(1, Math.max(-1, p));
      root.dataset.foldProgress = clamped.toFixed(4);

      if (isReduced) {
        lidEl.style.transform = "";
        lidEl.style.willChange = "";
        outsideEl.style.transform = "";
        insideEl.style.transform = "";
        if (shadeOutsideRef.current) shadeOutsideRef.current.style.opacity = "0";
        if (shadeInsideRef.current) shadeInsideRef.current.style.opacity = "0";

        if (clamped <= -1 + EPS) {
          const covered = lidStateRef.current === "closed";
          if (covered) handFocusToTriggerIfInside();
          setElementInert(content, covered);
          lidEl.removeAttribute("data-reduced-fade");
          lidEl.dataset.lidRest = "open";
          lidEl.style.opacity = "";
          lidEl.style.zIndex = "3";
          outsideEl.style.visibility = "hidden";
          outsideEl.style.opacity = "0";
          insideEl.style.visibility = "";
          insideEl.style.opacity = "1";
          setElementInert(outsideEl, true);
          setElementInert(insideEl, false);
          if (ghostEl) {
            ghostEl.style.visibility = "hidden";
            ghostEl.style.opacity = "0";
          }
          return;
        }

        if (Math.abs(clamped) <= EPS) {
          handFocusToTriggerIfInside();
          setElementInert(content, true);
          lidEl.removeAttribute("data-reduced-fade");
          lidEl.dataset.lidRest = "closed";
          lidEl.style.opacity = "";
          lidEl.style.zIndex = "4";
          outsideEl.style.visibility = "";
          outsideEl.style.opacity = "1";
          insideEl.style.visibility = "hidden";
          insideEl.style.opacity = "0";
          setElementInert(outsideEl, false);
          setElementInert(insideEl, true);
          if (ghostEl) {
            ghostEl.style.visibility = "hidden";
            ghostEl.style.opacity = "0";
          }
          return;
        }

        if (clamped >= 1 - EPS) {
          const covered = lidStateRef.current === "closed";
          if (covered) handFocusToTriggerIfInside();
          setElementInert(content, covered);
          lidEl.removeAttribute("data-reduced-fade");
          lidEl.dataset.lidRest = "off";
          lidEl.style.opacity = "";
          lidEl.style.zIndex = "3";
          outsideEl.style.visibility = "";
          outsideEl.style.opacity = "1";
          insideEl.style.visibility = "hidden";
          insideEl.style.opacity = "0";
          setElementInert(outsideEl, false);
          setElementInert(insideEl, true);
          if (ghostEl) {
            ghostEl.style.visibility = "hidden";
            ghostEl.style.opacity = "0";
          }
          return;
        }

        if (clamped < 0) {
          // Cross-fade directly between closed (outside at box) and open (inside beside hinge).
          const t = -clamped;
          const showingInside = t >= 0.5;
          const covered = lidStateRef.current === "closed" || !showingInside;
          if (covered) handFocusToTriggerIfInside();
          setElementInert(content, covered);

          lidEl.removeAttribute("data-lid-rest");
          lidEl.dataset.reducedFade = "open-closed";
          lidEl.style.opacity = "";
          lidEl.style.zIndex = "4";
          outsideEl.style.visibility = "";
          insideEl.style.visibility = "";
          outsideEl.style.opacity = (1 - t).toFixed(3);
          insideEl.style.opacity = t.toFixed(3);
          setElementInert(outsideEl, showingInside);
          setElementInert(insideEl, !showingInside);
          if (ghostEl) {
            ghostEl.style.visibility = "hidden";
            ghostEl.style.opacity = "0";
          }
          return;
        }

        // Cross-fade directly between closed (plain ghost over box) and off (outside beside box).
        const t = clamped;
        const covered = lidStateRef.current === "closed" || t < 0.5;
        if (covered) handFocusToTriggerIfInside();
        setElementInert(content, covered);

        lidEl.removeAttribute("data-reduced-fade");
        lidEl.dataset.lidRest = "off";
        lidEl.style.opacity = t.toFixed(3);
        lidEl.style.zIndex = "4";
        outsideEl.style.visibility = "";
        outsideEl.style.opacity = "1";
        insideEl.style.visibility = "hidden";
        insideEl.style.opacity = "0";
        setElementInert(outsideEl, false);
        setElementInert(insideEl, true);
        if (ghostEl) {
          ghostEl.style.visibility = "";
          ghostEl.style.opacity = (1 - t).toFixed(3);
        }
        return;
      }

      if (ghostEl) {
        ghostEl.style.visibility = "hidden";
        ghostEl.style.opacity = "0";
      }

      const { width, height } = boxSizeRef.current;
      const frame = computeBoxFrame(clamped, {
        hinge,
        depth,
        width,
        height,
        gap: BOX_LID_GAP,
      });

      const covered = lidStateRef.current === "closed" || frame.contentCovered;
      if (covered) handFocusToTriggerIfInside();
      setElementInert(content, covered);
      setElementInert(outsideEl, frame.showingInside);
      setElementInert(insideEl, !frame.showingInside);

      lidEl.removeAttribute("data-reduced-fade");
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
          insideEl.style.transform = "";
        } else {
          outsideEl.style.visibility = "";
          outsideEl.style.opacity = "1";
          outsideEl.style.transform = "";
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

        const angleFromFlat = frame.angle <= 90 ? frame.angle : 180 - frame.angle;
        const edgeShade = (shade(angleFromFlat) * 0.28).toFixed(3);
        if (shadeOutsideRef.current) shadeOutsideRef.current.style.opacity = edgeShade;
        if (shadeInsideRef.current) shadeInsideRef.current.style.opacity = edgeShade;
      } else {
        lidEl.style.transform = `translate3d(${frame.tx.toFixed(2)}px, ${frame.ty.toFixed(2)}px, ${frame.z.toFixed(2)}px)`;
        outsideEl.style.visibility = "";
        outsideEl.style.opacity = "1";
        outsideEl.style.transform = "";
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
    initial: mountSnapshot.progress,
    range: BOX_RANGE,
    spring: { damping: 1, response: 0.44 },
    speed: resolvedSpeed,
    elementRef: rootRef,
    onFrame: paint,
  });

  // Sync lidStateRef outside render and hand focus back immediately when closing.
  React.useLayoutEffect(() => {
    lidStateRef.current = lidState;
    if (lidState === "closed") {
      handFocusToTriggerIfInside();
      setElementInert(contentRef.current, true);
    }
  }, [lidState, handFocusToTriggerIfInside]);

  React.useEffect(() => {
    const nextTarget = lidStateToProgress(lidState);
    if (nextTarget === lastTargetRef.current) return;
    lastTargetRef.current = nextTarget;
    motion.to(nextTarget);
  }, [lidState, motion]);

  // Repaint only if hinge or depth changes after mount.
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
    return {
      lid: { zIndex: mountSnapshot.lidState === "closed" ? 4 : 3 } as React.CSSProperties,
      outside: (mountSnapshot.showingInside
        ? { visibility: "hidden", opacity: 0 }
        : { opacity: 1 }) as React.CSSProperties,
      inside: (mountSnapshot.showingInside
        ? { opacity: 1 }
        : { visibility: "hidden", opacity: 0 }) as React.CSSProperties,
      ghost: { visibility: "hidden", opacity: 0 } as React.CSSProperties,
    };
  }, [mountSnapshot]);

  const initialShadeStyle = React.useMemo<React.CSSProperties>(
    () => ({ opacity: 0, backgroundColor: `rgb(${sheet.creaseColor})` }),
    [sheet.creaseColor],
  );

  const isExpanded = lidState !== "closed";
  const hasCustomTrigger = trigger !== undefined && trigger !== null;
  const renderedTrigger = hasCustomTrigger
    ? renderFoldTrigger({
        trigger,
        triggerRef,
        slot: "box-trigger",
        className: "fold-box-trigger",
        expanded: isExpanded,
        controlsId: contentId,
        onToggle: toggle,
        dataAttributes: { "data-lid-state": lidState },
      })
    : null;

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
      data-fold-progress={mountSnapshot.progress.toFixed(4)}
      className={cn("fold-box", className)}
      style={rootVars}
      {...rest}
    >
      {hasCustomTrigger && <div className="fold-box-controls">{renderedTrigger}</div>}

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
                aria-hidden={!mountSnapshot.isExpanded || undefined}
                inert={!mountSnapshot.isExpanded || undefined}
                className="fold-box-content"
              >
                {children}
              </div>
            </Sheet>
          </div>

          <div
            ref={ghostRef}
            aria-hidden="true"
            className="fold-box-reduced-ghost"
            style={initialStyles.ghost}
          >
            <Sheet tone={tone} grain={grain} className="h-full w-full" />
          </div>

          <div
            ref={lidRef}
            data-slot="box-lid"
            data-hinge={hinge}
            data-lid-rest={mountSnapshot.lidState}
            className="fold-box-lid"
            style={initialStyles.lid}
          >
            <div
              ref={outsideRef}
              data-side="outside"
              aria-hidden={mountSnapshot.showingInside || undefined}
              inert={mountSnapshot.showingInside || undefined}
              className="fold-box-lid-face fold-box-lid-outside"
              style={initialStyles.outside}
            >
              <Sheet tone={tone} grain={grain} className="h-full w-full">
                <div className="fold-box-lid-inner">{lid}</div>
                <div
                  ref={shadeOutsideRef}
                  aria-hidden="true"
                  className="fold-box-shade"
                  style={initialShadeStyle}
                />
              </Sheet>
            </div>

            <div
              ref={insideRef}
              data-side="inside"
              aria-hidden={!mountSnapshot.showingInside || undefined}
              inert={!mountSnapshot.showingInside || undefined}
              className="fold-box-lid-face fold-box-lid-inside"
              style={initialStyles.inside}
            >
              <div className="fold-box-lid-inner">{lidInside}</div>
              <div
                ref={shadeInsideRef}
                aria-hidden="true"
                className="fold-box-shade"
                style={initialShadeStyle}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
