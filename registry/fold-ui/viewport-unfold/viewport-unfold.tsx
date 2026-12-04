"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface ViewportUnfoldProps
  extends React.HTMLAttributes<HTMLDivElement> {
  /** Starting fold angle in degrees when outside the viewport. */
  angle?: number;
  /** CSS perspective depth in pixels. */
  perspective?: number;
  /** Hinge edge around which the panel unfolds. */
  origin?: "top" | "bottom";
  /**
   * Fraction of the element's height (capped against viewport height) over which
   * the unfold completes from 1 -> 0.
   */
  spanRatio?: number;
  /** Peak opacity (0-1) of the crease shadow when folded. */
  creaseOpacity?: number;
  /** RGB triplet string for crease shadow (e.g. `"0 0 0"`). */
  creaseColor?: string;
  /**
   * Optional scroll container ref. Defaults to `window`.
   * Useful for demos inside a scrollable preview box.
   */
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  /** Class applied to the 3D hinged sheet inside the perspective wrapper. */
  sheetClassName?: string;
  /** Called with current fold progress (1 = folded, 0 = flat/unfolded). */
  onFoldChange?: (fold: number) => void;
  children?: React.ReactNode;
}

/**
 * Unfolds an element in 3D as it enters the viewport from below (ideal for
 * footers, reveal cards, and editorial sections).
 */
export const ViewportUnfold = React.forwardRef<
  HTMLDivElement,
  ViewportUnfoldProps
>(function ViewportUnfold(
  {
    angle = 76,
    perspective = 1200,
    origin = "top",
    spanRatio = 0.85,
    creaseOpacity = 0.26,
    creaseColor = "0 0 0",
    scrollContainerRef,
    className,
    sheetClassName,
    onFoldChange,
    style,
    children,
    ...props
  },
  forwardedRef
) {
  const wrapRef = React.useRef<HTMLDivElement | null>(null);
  const sheetRef = React.useRef<HTMLDivElement | null>(null);
  const creaseRef = React.useRef<HTMLDivElement | null>(null);

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      wrapRef.current = node;
      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef]
  );

  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rafId: number | null = null;

    const update = () => {
      const wrap = wrapRef.current;
      const sheet = sheetRef.current;
      const crease = creaseRef.current;
      if (!wrap || !sheet) return;

      const container = scrollContainerRef?.current ?? null;
      const rect = wrap.getBoundingClientRect();

      let viewportBottom: number;
      let viewportHeight: number;
      if (container) {
        const cRect = container.getBoundingClientRect();
        viewportBottom = cRect.bottom;
        viewportHeight = cRect.height;
      } else {
        viewportHeight = window.innerHeight || 800;
        viewportBottom = viewportHeight;
      }

      const outOfView = rect.top >= viewportBottom;

      if (mq.matches) {
        const fold = outOfView ? 1 : 0;
        wrap.style.setProperty("--fold-viewport", String(fold));
        sheet.style.transform = "none";
        if (crease) crease.style.opacity = "0";
        onFoldChange?.(fold);
        return;
      }

      const unfoldSpan = Math.max(
        120,
        Math.min(rect.height * spanRatio, viewportHeight * 0.55)
      );
      const unfoldProgress = outOfView
        ? 0
        : Math.min(1, Math.max(0, (viewportBottom - rect.top) / unfoldSpan));
      const fold = 1 - unfoldProgress;

      wrap.style.setProperty("--fold-viewport", fold.toFixed(4));
      sheet.style.transform = `rotateX(${(fold * angle).toFixed(2)}deg)`;
      if (crease) crease.style.opacity = fold.toFixed(4);
      onFoldChange?.(fold);
    };

    const schedule = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        update();
      });
    };

    update();
    const target: EventTarget = scrollContainerRef?.current ?? window;
    target.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    mq.addEventListener("change", schedule);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      target.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      mq.removeEventListener("change", schedule);
    };
  }, [angle, spanRatio, scrollContainerRef, onFoldChange]);

  const gradientDir = origin === "top" ? "to bottom" : "to top";

  return (
    <div
      ref={setRefs}
      data-slot="viewport-unfold"
      className={cn("relative w-full overflow-x-clip", className)}
      style={{
        perspective: `${perspective}px`,
        ...style,
      }}
      {...props}
    >
      <div
        ref={sheetRef}
        data-slot="viewport-unfold-sheet"
        className={cn(
          "relative w-full overflow-hidden [backface-visibility:hidden] [transform-style:preserve-3d] will-change-transform motion-reduce:!transform-none",
          sheetClassName
        )}
        style={{
          transformOrigin: origin === "top" ? "top center" : "bottom center",
        }}
      >
        {children}

        {creaseOpacity > 0 && (
          <div
            ref={creaseRef}
            aria-hidden="true"
            data-slot="viewport-unfold-crease"
            className="pointer-events-none absolute inset-0 z-10 motion-reduce:hidden"
            style={{
              opacity: 1,
              background: `linear-gradient(${gradientDir}, rgb(${creaseColor} / ${creaseOpacity}) 0%, rgb(${creaseColor} / ${(creaseOpacity * 0.3).toFixed(3)}) 55%, transparent 100%)`,
            }}
          />
        )}
      </div>
    </div>
  );
});
