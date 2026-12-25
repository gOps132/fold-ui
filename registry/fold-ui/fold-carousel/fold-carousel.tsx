"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import {
  computeDragProgress,
  decideDragCommit,
  useReducedMotion,
} from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

type CarouselContextValue = {
  index: number;
  count: number;
  orientation: "horizontal" | "vertical";
  loop: boolean;
  disabled: boolean;
  canPrev: boolean;
  canNext: boolean;
  goTo: (next: number, direction?: 1 | -1) => void;
  prev: () => void;
  next: () => void;
  lastDirection: 1 | -1;
  grain?: number;
  speed: number;
};

const CarouselContext = React.createContext<CarouselContextValue | null>(null);

function countSlides(node: React.ReactNode): number {
  let total = 0;
  const walk = (n: React.ReactNode) => {
    React.Children.forEach(n, (child) => {
      if (!React.isValidElement<Record<string, unknown>>(child)) return;
      if (child.type === FoldCarouselItem) {
        total += 1;
        return;
      }
      if (child.props.children !== undefined) {
        walk(child.props.children as React.ReactNode);
      }
    });
  };
  walk(node);
  return total;
}

export interface FoldCarouselProps extends React.ComponentPropsWithRef<"div"> {
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  orientation?: "horizontal" | "vertical";
  loop?: boolean;
  disabled?: boolean;
  grain?: number;
  speed?: number;
}

export function FoldCarousel({
  index: controlledIndex,
  defaultIndex = 0,
  onIndexChange,
  orientation = "horizontal",
  loop = false,
  disabled = false,
  grain,
  speed = 1,
  className,
  style,
  onKeyDown,
  children,
  ref,
  ...rest
}: FoldCarouselProps) {
  const count = countSlides(children);
  const isControlled = controlledIndex !== undefined;
  const [innerIndex, setInnerIndex] = React.useState(defaultIndex);
  const [lastDirection, setLastDirection] = React.useState<1 | -1>(1);
  const rawIndex = isControlled ? controlledIndex : innerIndex;
  const index = count > 0 ? Math.max(0, Math.min(count - 1, rawIndex)) : 0;

  const canPrev = !disabled && count > 1 && (loop || index > 0);
  const canNext = !disabled && count > 1 && (loop || index < count - 1);

  const goTo = React.useCallback(
    (target: number, direction?: 1 | -1) => {
      if (disabled || count <= 0) return;
      let resolved = target;
      if (loop) {
        resolved = ((target % count) + count) % count;
      } else {
        resolved = Math.max(0, Math.min(count - 1, target));
      }
      if (resolved === index) return;
      setLastDirection(direction ?? (resolved > index ? 1 : -1));
      if (!isControlled) setInnerIndex(resolved);
      onIndexChange?.(resolved);
    },
    [disabled, count, loop, index, isControlled, onIndexChange],
  );

  const prev = React.useCallback(() => {
    if (!canPrev) return;
    goTo(index - 1, -1);
  }, [canPrev, goTo, index]);

  const next = React.useCallback(() => {
    if (!canNext) return;
    goTo(index + 1, 1);
  }, [canNext, goTo, index]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || disabled) return;
    const prevKey = orientation === "vertical" ? "ArrowUp" : "ArrowLeft";
    const nextKey = orientation === "vertical" ? "ArrowDown" : "ArrowRight";
    if (e.key === prevKey) {
      e.preventDefault();
      prev();
    } else if (e.key === nextKey) {
      e.preventDefault();
      next();
    } else if (e.key === "Home") {
      e.preventDefault();
      goTo(0, -1);
    } else if (e.key === "End") {
      e.preventDefault();
      goTo(count - 1, 1);
    }
  };

  const fast = Math.max(0.25, Math.min(4, speed));

  const ctxValue = React.useMemo<CarouselContextValue>(
    () => ({
      index,
      count,
      orientation,
      loop,
      disabled,
      canPrev,
      canNext,
      goTo,
      prev,
      next,
      lastDirection,
      grain,
      speed: fast,
    }),
    [index, count, orientation, loop, disabled, canPrev, canNext, goTo, prev, next, lastDirection, grain, fast],
  );

  return (
    <CarouselContext.Provider value={ctxValue}>
      <div
        ref={ref}
        role="region"
        aria-roledescription="carousel"
        aria-label={rest["aria-label"] ?? "Carousel"}
        data-fold-component="carousel"
        data-slot="carousel"
        data-orientation={orientation}
        data-disabled={disabled || undefined}
        tabIndex={0}
        style={foldVars(grain, fast, style)}
        className={cn("fold-carousel", className)}
        onKeyDown={handleKeyDown}
        {...rest}
      >
        {children}
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {count > 0 ? `Slide ${index + 1} of ${count}` : ""}
        </span>
      </div>
    </CarouselContext.Provider>
  );
}

type TurnState = {
  index: number;
  from: number | null;
  dir: 1 | -1;
  seq: number;
};

export function FoldCarouselContent({
  className,
  children,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"div">) {
  const ctx = React.useContext(CarouselContext);
  const reduced = useReducedMotion();
  const slides = React.Children.toArray(children);
  const index = ctx?.index ?? 0;
  const count = slides.length;
  const orientation = ctx?.orientation ?? "horizontal";
  const fast = ctx?.speed ?? 1;

  const [turn, setTurn] = React.useState<TurnState>({
    index,
    from: null,
    dir: 1,
    seq: 0,
  });

  if (turn.index !== index) {
    setTurn({
      index,
      from: turn.index,
      dir: ctx?.lastDirection ?? (index > turn.index ? 1 : -1),
      seq: turn.seq + 1,
    });
  }

  const stageRef = React.useRef<HTMLDivElement>(null);
  const flapRef = React.useRef<HTMLDivElement>(null);
  const fadeRef = React.useRef<HTMLDivElement>(null);
  const dragRef = React.useRef<{ start: number; time: number; pointerId: number } | null>(null);

  const isTurning = turn.from !== null && turn.from !== turn.index && slides[turn.from] !== undefined;
  const activeDir = turn.dir;

  const spring = useSpring(
    isTurning ? 1 : 0,
    (p) => {
      const clamped = clamp(p);
      if (still()) {
        if (fadeRef.current) {
          fadeRef.current.style.opacity = String(1 - clamped);
        }
        return;
      }
      const flap = flapRef.current;
      if (flap) {
        if (orientation === "vertical") {
          const deg = activeDir > 0 ? -180 * clamped : 180 * clamped;
          flap.style.transform = `rotateX(${deg.toFixed(2)}deg)`;
        } else {
          const deg = activeDir > 0 ? -180 * clamped : 180 * clamped;
          flap.style.transform = `rotateY(${deg.toFixed(2)}deg)`;
        }
      }
    },
    { k: 115 * fast * fast, c: 20 * fast },
  );

  // Kick off spring from 0 on each new slide transition, and clear turning overlay when done.
  React.useLayoutEffect(() => {
    if (!isTurning) return;
    if (reduced) {
      fadeRef.current?.animate?.([{ opacity: 1 }, { opacity: 0 }], {
        duration: 180,
        fill: "forwards",
      });
      const timer = window.setTimeout(() => {
        setTurn((t) => (t.seq === turn.seq ? { ...t, from: null } : t));
      }, 180);
      return () => window.clearTimeout(timer);
    }
    spring.set(0);
    spring.to(1);
    const settleMs = Math.round(520 / fast);
    const timer = window.setTimeout(() => {
      setTurn((t) => (t.seq === turn.seq ? { ...t, from: null } : t));
    }, settleMs);
    return () => window.clearTimeout(timer);
  }, [isTurning, reduced, turn.seq, fast, spring]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ctx || ctx.disabled || e.button !== 0) return;
    if ((e.target as Element).closest("button, a, input, textarea, select")) return;
    const coord = orientation === "vertical" ? e.clientY : e.clientX;
    dragRef.current = { start: coord, time: performance.now(), pointerId: e.pointerId };
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ctx || !dragRef.current) return;
    const { start, time } = dragRef.current;
    dragRef.current = null;
    const coord = orientation === "vertical" ? e.clientY : e.clientX;
    const delta = start - coord;
    const size =
      orientation === "vertical"
        ? stageRef.current?.offsetHeight || 240
        : stageRef.current?.offsetWidth || 320;
    const dt = Math.max(16, performance.now() - time);
    const span = size * 0.5;
    const progress = computeDragProgress(0, Math.abs(delta), span, false, reduced);
    const velocity = (progress / dt) * 1000;
    const { target } = decideDragCommit(progress, velocity);
    if (target !== 1 || Math.abs(delta) < 24) return;
    if (delta > 0) ctx.next();
    else ctx.prev();
  };

  const decorateSlide = (slide: React.ReactNode, slideIndex: number, live: boolean) => {
    if (!React.isValidElement<Record<string, unknown>>(slide)) return slide;
    if (!live) {
      return React.cloneElement(slide, {
        role: undefined,
        "aria-roledescription": undefined,
        "aria-label": undefined,
        "data-live": undefined,
      });
    }
    return React.cloneElement(slide, {
      "aria-label": `${slideIndex + 1} of ${count}`,
      "data-live": "true",
    });
  };

  const liveSlide = slides[index] ? decorateSlide(slides[index], index, true) : null;
  const fromSlide = isTurning && turn.from !== null ? decorateSlide(slides[turn.from], turn.from, false) : null;
  const toCopy = isTurning && slides[index] ? decorateSlide(slides[index], index, false) : null;

  const isForward = activeDir > 0;
  const isVert = orientation === "vertical";

  const renderHalf = (half: "start" | "end", content: React.ReactNode) => (
    <div className="fold-carousel-half">
      <div
        className={cn(
          "fold-carousel-half-inner",
          isVert
            ? half === "start"
              ? "fold-carousel-half-top"
              : "fold-carousel-half-bottom"
            : half === "start"
              ? "fold-carousel-half-left"
              : "fold-carousel-half-right",
        )}
      >
        {content}
      </div>
    </div>
  );

  return (
    <div
      ref={(node) => {
        stageRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref && typeof ref === "object") {
          (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }
      }}
      data-slot="carousel-content"
      className={cn("fold-carousel-stage", className)}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
      {...rest}
    >
      <div className="fold-carousel-live">{liveSlide}</div>
      {isTurning && fromSlide && (
        <div
          key={turn.seq}
          data-fold-turning=""
          aria-hidden="true"
          inert
          className="fold-carousel-turning"
        >
          {reduced ? (
            <div ref={fadeRef} className="fold-carousel-fade">
              {fromSlide}
            </div>
          ) : (
            <>
              <div
                className="fold-carousel-static"
                style={{
                  clipPath: isVert
                    ? isForward
                      ? "inset(50% 0 0 0)"
                      : "inset(0 0 50% 0)"
                    : isForward
                      ? "inset(0 50% 0 0)"
                      : "inset(0 0 0 50%)",
                }}
              >
                {fromSlide}
              </div>
              <div
                ref={flapRef}
                data-slot="carousel-flap"
                className={cn(
                  "fold-carousel-flap",
                  isVert
                    ? isForward
                      ? "fold-carousel-flap-top"
                      : "fold-carousel-flap-bottom"
                    : isForward
                      ? "fold-carousel-flap-right"
                      : "fold-carousel-flap-left",
                )}
              >
                <div className="fold-carousel-face">
                  {renderHalf(isVert ? (isForward ? "start" : "end") : isForward ? "end" : "start", fromSlide)}
                </div>
                <div
                  className={cn(
                    "fold-carousel-face",
                    isVert ? "fold-carousel-face-back-x" : "fold-carousel-face-back-y",
                  )}
                >
                  {renderHalf(isVert ? (isForward ? "end" : "start") : isForward ? "start" : "end", toCopy)}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function FoldCarouselItem({
  className,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"div">) {
  return (
    <div
      ref={ref}
      role="group"
      aria-roledescription="slide"
      data-slot="carousel-item"
      className={cn("fold-sheet fold-carousel-item", className)}
      {...rest}
    />
  );
}

export function FoldCarouselPrevious({
  className,
  onClick,
  disabled,
  children,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"button">) {
  const ctx = React.useContext(CarouselContext);
  const isDisabled = disabled ?? !ctx?.canPrev;
  const isVert = ctx?.orientation === "vertical";

  return (
    <button
      ref={ref}
      type="button"
      disabled={isDisabled}
      aria-label={rest["aria-label"] ?? "Previous slide"}
      data-slot="carousel-previous"
      className={cn("fold-carousel-btn fold-carousel-prev", className)}
      onClick={(e) => {
        ctx?.prev();
        onClick?.(e);
      }}
      {...rest}
    >
      {children ?? (isVert ? <ChevronUp aria-hidden="true" className="h-4 w-4" /> : <ChevronLeft aria-hidden="true" className="h-4 w-4" />)}
    </button>
  );
}

export function FoldCarouselNext({
  className,
  onClick,
  disabled,
  children,
  ref,
  ...rest
}: React.ComponentPropsWithRef<"button">) {
  const ctx = React.useContext(CarouselContext);
  const isDisabled = disabled ?? !ctx?.canNext;
  const isVert = ctx?.orientation === "vertical";

  return (
    <button
      ref={ref}
      type="button"
      disabled={isDisabled}
      aria-label={rest["aria-label"] ?? "Next slide"}
      data-slot="carousel-next"
      className={cn("fold-carousel-btn fold-carousel-next", className)}
      onClick={(e) => {
        ctx?.next();
        onClick?.(e);
      }}
      {...rest}
    >
      {children ?? (isVert ? <ChevronDown aria-hidden="true" className="h-4 w-4" /> : <ChevronRight aria-hidden="true" className="h-4 w-4" />)}
    </button>
  );
}
