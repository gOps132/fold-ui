"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

export type FoldScrollOrientation = "vertical" | "horizontal" | "both";

type ScrollMetrics = {
  top: number;
  left: number;
  maxTop: number;
  maxLeft: number;
  ratioY: number;
  ratioX: number;
  progressY: number;
  progressX: number;
  hasTop: boolean;
  hasBottom: boolean;
  rtl: boolean;
};

const EMPTY_METRICS: ScrollMetrics = {
  top: 0,
  left: 0,
  maxTop: 0,
  maxLeft: 0,
  ratioY: 1,
  ratioX: 1,
  progressY: 0,
  progressX: 0,
  hasTop: false,
  hasBottom: false,
  rtl: false,
};

type ScrollAreaContextValue = {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  metrics: ScrollMetrics;
  disabled: boolean;
  sync: () => void;
};

const ScrollAreaContext = React.createContext<ScrollAreaContextValue | null>(null);

function isRtlElement(el: HTMLElement | null): boolean {
  if (!el) return false;
  const closest = el.closest("[dir]");
  if (closest) return closest.getAttribute("dir")?.toLowerCase() === "rtl";
  if (typeof getComputedStyle === "function") {
    return getComputedStyle(el).direction === "rtl";
  }
  return false;
}

function measureViewport(el: HTMLDivElement | null): ScrollMetrics {
  if (!el) return EMPTY_METRICS;
  const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
  const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);
  const rtl = isRtlElement(el);
  const absLeft = Math.abs(el.scrollLeft);
  const ratioY = el.scrollHeight > 0 ? clamp(el.clientHeight / el.scrollHeight, 0.08, 1) : 1;
  const ratioX = el.scrollWidth > 0 ? clamp(el.clientWidth / el.scrollWidth, 0.08, 1) : 1;
  const progressY = maxTop > 0 ? clamp(el.scrollTop / maxTop, 0, 1) : 0;
  const progressX = maxLeft > 0 ? clamp(absLeft / maxLeft, 0, 1) : 0;
  return {
    top: el.scrollTop,
    left: el.scrollLeft,
    maxTop,
    maxLeft,
    ratioY,
    ratioX,
    progressY,
    progressX,
    hasTop: maxTop > 2 && el.scrollTop > 2,
    hasBottom: maxTop > 2 && el.scrollTop < maxTop - 2,
    rtl,
  };
}

export type FoldScrollAreaProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Accessible name for the scrollable viewport region. */
  label?: string;
  /** Which scroll axes to enable and show paper scrollbars for. Defaults to `"vertical"`. */
  orientation?: FoldScrollOrientation;
  /** Spring speed multiplier for the scroll-edge fold lips (0.25 to 4). */
  speed?: number;
  /** Disables scrolling and scrollbar interaction. */
  disabled?: boolean;
  /** Optional classes for the inner scrollable viewport. */
  viewportClassName?: string;
  /** Optional ref to the inner scrollable viewport. */
  viewportRef?: React.Ref<HTMLDivElement>;
  /** Called when scroll position updates. */
  onScrollPositionChange?: (pos: {
    top: number;
    left: number;
    progressY: number;
    progressX: number;
  }) => void;
};

/**
 * Scrollable paper viewport with custom crease scrollbars and folded edge lips
 * that turn flat as you reach the boundary of the sheet.
 */
export const FoldScrollArea = React.forwardRef<HTMLDivElement, FoldScrollAreaProps>(
  function FoldScrollArea(
    {
      label,
      orientation = "vertical",
      speed,
      disabled = false,
      viewportClassName,
      viewportRef: externalViewportRef,
      onScrollPositionChange,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const internalViewportRef = React.useRef<HTMLDivElement | null>(null);
    const topLipRef = React.useRef<HTMLDivElement>(null);
    const bottomLipRef = React.useRef<HTMLDivElement>(null);
    const [metrics, setMetrics] = React.useState<ScrollMetrics>(EMPTY_METRICS);
    const onScrollRef = React.useRef(onScrollPositionChange);
    React.useEffect(() => {
      onScrollRef.current = onScrollPositionChange;
    }, [onScrollPositionChange]);

    const setViewportNode = React.useCallback(
      (node: HTMLDivElement | null) => {
        internalViewportRef.current = node;
        if (typeof externalViewportRef === "function") externalViewportRef(node);
        else if (externalViewportRef && "current" in externalViewportRef) {
          (externalViewportRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }
      },
      [externalViewportRef],
    );

    const sync = React.useCallback(() => {
      const next = measureViewport(internalViewportRef.current);
      setMetrics(next);
      onScrollRef.current?.({
        top: next.top,
        left: next.left,
        progressY: next.progressY,
        progressX: next.progressX,
      });
    }, []);

    React.useLayoutEffect(() => {
      const el = internalViewportRef.current;
      if (!el) return;
      sync();
      const onResize = () => sync();
      window.addEventListener("resize", onResize);
      let observer: ResizeObserver | undefined;
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(onResize);
        observer.observe(el);
        if (el.firstElementChild) observer.observe(el.firstElementChild);
      }
      return () => {
        window.removeEventListener("resize", onResize);
        observer?.disconnect();
      };
    }, [sync]);

    const kScale = speed && speed > 0 ? Math.min(4, Math.max(0.25, speed)) : 1;

    useSpring(
      metrics.hasTop ? 1 : 0,
      (raw) => {
        const p = clamp(raw, 0, 1);
        const lip = topLipRef.current;
        if (!lip) return;
        if (still()) {
          lip.style.transform = "";
          lip.style.opacity = p >= 0.5 ? "1" : "0";
        } else {
          const angle = (1 - p) * 88;
          lip.style.transform = angle > 0.1 ? `rotateX(${(-angle).toFixed(2)}deg)` : "";
          lip.style.opacity = p.toFixed(3);
        }
      },
      { k: 220 * kScale * kScale, c: 26 * kScale },
    );

    useSpring(
      metrics.hasBottom ? 1 : 0,
      (raw) => {
        const p = clamp(raw, 0, 1);
        const lip = bottomLipRef.current;
        if (!lip) return;
        if (still()) {
          lip.style.transform = "";
          lip.style.opacity = p >= 0.5 ? "1" : "0";
        } else {
          const angle = (1 - p) * 88;
          lip.style.transform = angle > 0.1 ? `rotateX(${angle.toFixed(2)}deg)` : "";
          lip.style.opacity = p.toFixed(3);
        }
      },
      { k: 220 * kScale * kScale, c: 26 * kScale },
    );

    const contentChildren: React.ReactNode[] = [];
    const customBars: React.ReactElement<FoldScrollBarProps>[] = [];
    let hasVerticalBar = false;
    let hasHorizontalBar = false;

    React.Children.forEach(children, (child) => {
      if (React.isValidElement<FoldScrollBarProps>(child) && child.type === FoldScrollBar) {
        const barOrientation = child.props.orientation ?? "vertical";
        if (barOrientation === "vertical") hasVerticalBar = true;
        if (barOrientation === "horizontal") hasHorizontalBar = true;
        customBars.push(child);
      } else {
        contentChildren.push(child);
      }
    });

    const showVertical = (orientation === "vertical" || orientation === "both") && !hasVerticalBar;
    const showHorizontal =
      (orientation === "horizontal" || orientation === "both") && !hasHorizontalBar;

    const ctxValue = React.useMemo<ScrollAreaContextValue>(
      () => ({ viewportRef: internalViewportRef, metrics, disabled, sync }),
      [metrics, disabled, sync],
    );

    return (
      <ScrollAreaContext.Provider value={ctxValue}>
        <div
          ref={ref}
          data-fold-component="scroll-area"
          data-orientation={orientation}
          data-disabled={disabled ? "true" : undefined}
          className={cn("fold-scroll", className)}
          {...rest}
        >
          <div
            ref={setViewportNode}
            role={label ? "region" : undefined}
            aria-label={label}
            tabIndex={disabled ? -1 : 0}
            onScroll={sync}
            className={cn("fold-scroll-viewport", viewportClassName)}
          >
            {contentChildren}
          </div>

          <div
            ref={topLipRef}
            className="fold-scroll-lip"
            data-edge="top"
            data-active={metrics.hasTop ? "true" : "false"}
            aria-hidden="true"
          />
          <div
            ref={bottomLipRef}
            className="fold-scroll-lip"
            data-edge="bottom"
            data-active={metrics.hasBottom ? "true" : "false"}
            aria-hidden="true"
          />

          {showVertical ? <FoldScrollBar orientation="vertical" /> : null}
          {showHorizontal ? <FoldScrollBar orientation="horizontal" /> : null}
          {customBars}
        </div>
      </ScrollAreaContext.Provider>
    );
  },
);

export type FoldScrollBarProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Axis of the scrollbar track. Defaults to `"vertical"`. */
  orientation?: "vertical" | "horizontal";
};

/**
 * Paper crease scrollbar track and thumb paired with `FoldScrollArea`.
 */
export const FoldScrollBar = React.forwardRef<HTMLDivElement, FoldScrollBarProps>(
  function FoldScrollBar({ orientation = "vertical", className, ...rest }, ref) {
    const ctx = React.useContext(ScrollAreaContext);
    const trackRef = React.useRef<HTMLDivElement | null>(null);
    const [dragging, setDragging] = React.useState(false);

    const setTrackNode = React.useCallback(
      (node: HTMLDivElement | null) => {
        trackRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref && "current" in ref) {
          (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }
      },
      [ref],
    );

    const metrics = ctx?.metrics ?? EMPTY_METRICS;
    const disabled = ctx?.disabled ?? false;
    const isVertical = orientation === "vertical";
    const maxScroll = isVertical ? metrics.maxTop : metrics.maxLeft;
    const ratio = isVertical ? metrics.ratioY : metrics.ratioX;
    const progress = isVertical ? metrics.progressY : metrics.progressX;
    const scrollable = maxScroll > 1;

    const thumbPercent = Math.max(14, ratio * 100);
    const travelPercent = 100 - thumbPercent;
    const thumbTranslatePercent =
      thumbPercent > 0 ? (progress * travelPercent * 100) / thumbPercent : 0;

    const thumbStyle: React.CSSProperties = isVertical
      ? {
          height: `${thumbPercent.toFixed(2)}%`,
          transform: `translateY(${thumbTranslatePercent.toFixed(2)}%)`,
        }
      : {
          width: `${thumbPercent.toFixed(2)}%`,
          transform: `translateX(${(metrics.rtl ? -thumbTranslatePercent : thumbTranslatePercent).toFixed(2)}%)`,
        };

    const onThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || !ctx?.viewportRef.current || !trackRef.current || !scrollable) return;
      e.preventDefault();
      e.stopPropagation();
      const viewport = ctx.viewportRef.current;
      const trackRect = trackRef.current.getBoundingClientRect();
      const trackSpan = isVertical ? trackRect.height : trackRect.width;
      const thumbSpan = (thumbPercent / 100) * trackSpan;
      const availableTrack = Math.max(1, trackSpan - thumbSpan);
      const startCoord = isVertical ? e.clientY : e.clientX;
      const startScroll = isVertical ? viewport.scrollTop : viewport.scrollLeft;
      const sign = !isVertical && metrics.rtl ? -1 : 1;

      setDragging(true);

      const onMove = (ev: PointerEvent) => {
        const delta = (isVertical ? ev.clientY : ev.clientX) - startCoord;
        const nextOffset = (delta / availableTrack) * maxScroll;
        if (isVertical) {
          viewport.scrollTop = clamp(startScroll + nextOffset, 0, maxScroll);
        } else if (metrics.rtl) {
          viewport.scrollLeft = clamp(startScroll + nextOffset * sign, -maxScroll, 0);
        } else {
          viewport.scrollLeft = clamp(startScroll + nextOffset, 0, maxScroll);
        }
        ctx.sync();
      };

      const onUp = () => {
        setDragging(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    };

    const onTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || !ctx?.viewportRef.current || !trackRef.current || !scrollable) return;
      if (e.target !== trackRef.current) return;
      const viewport = ctx.viewportRef.current;
      const rect = trackRef.current.getBoundingClientRect();
      if (isVertical) {
        const p = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
        viewport.scrollTop = p * maxScroll;
      } else {
        const raw = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
        if (metrics.rtl) viewport.scrollLeft = -(1 - raw) * maxScroll;
        else viewport.scrollLeft = raw * maxScroll;
      }
      ctx.sync();
    };

    return (
      <div
        ref={setTrackNode}
        data-fold-scrollbar={orientation}
        data-scrollable={scrollable ? "true" : "false"}
        data-dragging={dragging ? "true" : undefined}
        aria-hidden="true"
        onPointerDown={onTrackPointerDown}
        className={cn("fold-scroll-bar", className)}
        {...rest}
      >
        <div
          className="fold-scroll-thumb"
          style={thumbStyle}
          onPointerDown={onThumbPointerDown}
        />
      </div>
    );
  },
);
