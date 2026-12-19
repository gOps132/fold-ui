"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import {
  angleForLength,
  clamp01,
  paper,
  prefersReducedMotion,
  shade,
  subscribeReducedMotion,
} from "@/registry/fold-ui/lib/fold-ui/paper";

interface FlapRegistration {
  id: string;
  /** Scroll distance in px that folds this flap shut. */
  range: () => number;
  setProgress: (progress: number) => void;
}

interface ScrollFoldStackContextValue {
  registerFlap: (reg: FlapRegistration) => () => void;
  perspective: number;
  angle: number;
  creaseOpacity: number;
  creaseColor: string;
  reducedMotion: boolean;
}

const ScrollFoldStackContext =
  React.createContext<ScrollFoldStackContextValue | null>(null);

export interface ScrollFoldStackProps
  extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * Which flap folds first as the user scrolls down.
   * - `bottom-up` (default): the last flap, working upward.
   * - `top-down`: the first flap.
   */
  order?: "bottom-up" | "top-down";
  /** Perspective distance in pixels. Smaller is more dramatic. */
  perspective?: number;
  /**
   * Largest angle a flap may turn, in degrees. The angle is solved so each
   * flap's projected height shrinks one pixel per pixel scrolled.
   */
  angle?: number;
  /** Darkness (0-1) of a flap turned edge-on. */
  creaseOpacity?: number;
  /** "r g b" triplet for the shading. Defaults to `--fold-crease`. */
  creaseColor?: string;
  /** Scroll container. Defaults to the window. */
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  /**
   * Make the stack sticky and keep its unfolded height reserved below it,
   * so content scrolls under the folding header without jumping. Set the
   * sticky offset with a `top-*` class.
   */
  reserveHeight?: boolean;
  /** Called on scroll with overall progress, 0 (open) to 1 (all folded). */
  onProgressChange?: (overallProgress: number) => void;
  children?: React.ReactNode;
}

/**
 * Folds its `<ScrollFoldFlap>` children shut one after another as the
 * page or a scroll container scrolls. Folding starts when the stack reaches
 * the top of the scroller (or its sticky offset), wherever it sits.
 */
export const ScrollFoldStack = React.forwardRef<
  HTMLDivElement,
  ScrollFoldStackProps
>(function ScrollFoldStack(
  {
    order = "bottom-up",
    perspective = 900,
    angle = 90,
    creaseOpacity = 0.42,
    creaseColor = paper.crease,
    scrollContainerRef,
    reserveHeight = false,
    onProgressChange,
    className,
    style,
    children,
    ...props
  },
  forwardedRef,
) {
  const stack = React.useRef<HTMLDivElement | null>(null);
  const sticky = React.useRef<HTMLDivElement>(null);
  const spacer = React.useRef<HTMLDivElement>(null);
  const flaps = React.useRef<FlapRegistration[]>([]);
  const reducedMotion = React.useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => false,
  );

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      stack.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef],
  );

  const sync = React.useCallback(() => {
    // Where the stack would sit unfolded, against where folding begins.
    const anchor = reserveHeight ? spacer.current : stack.current;
    if (!anchor) return;
    const container = scrollContainerRef?.current;
    const edge = container
      ? container.getBoundingClientRect().top + container.clientTop
      : 0;
    const offset = sticky.current
      ? parseFloat(getComputedStyle(sticky.current).top) || 0
      : 0;
    const scrolled = Math.max(0, edge + offset - anchor.getBoundingClientRect().top);

    const ordered = order === "bottom-up" ? [...flaps.current].reverse() : flaps.current;
    let start = 0;
    for (const flap of ordered) {
      const range = Math.max(1, flap.range());
      flap.setProgress(clamp01((scrolled - start) / range));
      start += range;
    }
    if (start > 0) onProgressChange?.(clamp01(scrolled / start));
  }, [order, reserveHeight, scrollContainerRef, onProgressChange]);

  const syncRef = React.useRef(sync);
  React.useLayoutEffect(() => {
    syncRef.current = sync;
  }, [sync]);

  const registerFlap = React.useCallback((reg: FlapRegistration) => {
    flaps.current = [...flaps.current, reg];
    requestAnimationFrame(() => syncRef.current());
    return () => {
      flaps.current = flaps.current.filter((f) => f.id !== reg.id);
      requestAnimationFrame(() => syncRef.current());
    };
  }, []);

  React.useEffect(() => {
    const target: EventTarget = scrollContainerRef?.current ?? window;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        sync();
      });
    };
    sync();
    target.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      target.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [scrollContainerRef, sync]);

  // The spacer holds the unfolded height, measured from the flaps' content
  // so it never feeds back from the folding itself.
  React.useLayoutEffect(() => {
    const node = stack.current;
    if (!reserveHeight || !node || !spacer.current) return;
    const measure = () => {
      const contents = node.querySelectorAll<HTMLElement>(
        "[data-slot=scroll-fold-flap-content]",
      );
      let folded = 0;
      contents.forEach((c) => {
        const wrap = c.closest<HTMLElement>("[data-slot=scroll-fold-flap-wrap]");
        folded += c.offsetHeight - (wrap?.offsetHeight ?? c.offsetHeight);
      });
      if (spacer.current) spacer.current.style.height = `${node.offsetHeight + folded}px`;
    };
    measure();
    const observer = new ResizeObserver(measure);
    node.querySelectorAll("[data-slot=scroll-fold-flap-content]").forEach((c) => observer.observe(c));
    return () => observer.disconnect();
  }, [reserveHeight, children]);

  const ctxValue = React.useMemo<ScrollFoldStackContextValue>(
    () => ({ registerFlap, perspective, angle, creaseOpacity, creaseColor, reducedMotion }),
    [registerFlap, perspective, angle, creaseOpacity, creaseColor, reducedMotion],
  );

  const body = (
    <div
      ref={setRefs}
      data-slot="scroll-fold-stack"
      className={cn("relative w-full", !reserveHeight && className)}
      style={{ overflowAnchor: "none", ...(reserveHeight ? {} : style) }}
      {...props}
    >
      {children}
    </div>
  );

  return (
    <ScrollFoldStackContext.Provider value={ctxValue}>
      {reserveHeight ? (
        <>
          <div
            ref={sticky}
            data-slot="scroll-fold-sticky"
            className={cn("sticky top-0 z-20 h-0 w-full overflow-visible", className)}
            style={{ overflowAnchor: "none", ...style }}
          >
            {body}
          </div>
          <div
            ref={spacer}
            aria-hidden="true"
            data-slot="scroll-fold-spacer"
            style={{ overflowAnchor: "none" }}
          />
        </>
      ) : (
        body
      )}
    </ScrollFoldStackContext.Provider>
  );
});

export interface ScrollFoldFlapProps
  extends React.HTMLAttributes<HTMLDivElement> {
  /** Scroll distance in px that folds this flap. Defaults to its height, 1:1. */
  scrollRange?: number;
  /** Largest angle for this flap, in degrees. */
  angle?: number;
  /** Darkness (0-1) of this flap turned edge-on. */
  creaseOpacity?: number;
  /** Class applied to the hinged surface. */
  flapClassName?: string;
  children?: React.ReactNode;
}

/**
 * One panel of a `<ScrollFoldStack>`, hinged at its top edge. It measures
 * its own height, so content can change size at any time.
 */
export const ScrollFoldFlap = React.forwardRef<
  HTMLDivElement,
  ScrollFoldFlapProps
>(function ScrollFoldFlap(
  {
    scrollRange,
    angle: angleOverride,
    creaseOpacity: creaseOverride,
    className,
    flapClassName,
    style,
    children,
    ...props
  },
  forwardedRef,
) {
  const ctx = React.useContext(ScrollFoldStackContext);
  const id = React.useId();
  const wrap = React.useRef<HTMLDivElement | null>(null);
  const flap = React.useRef<HTMLDivElement>(null);
  const content = React.useRef<HTMLDivElement>(null);
  const crease = React.useRef<HTMLDivElement>(null);
  const height = React.useRef(0);
  const progress = React.useRef(0);

  const limit = Math.min(90, Math.abs(angleOverride ?? ctx?.angle ?? 90));
  const perspective = ctx?.perspective ?? 900;
  const creaseOpacity = creaseOverride ?? ctx?.creaseOpacity ?? 0.42;
  const creaseColor = ctx?.creaseColor ?? paper.crease;
  const reducedMotion = ctx?.reducedMotion ?? false;

  const apply = React.useCallback(
    (p: number) => {
      progress.current = p;
      const box = wrap.current;
      if (!box || !flap.current) return;
      const full = height.current;
      const shown = (1 - p) * full;
      const folded = p >= 1;
      const a = reducedMotion ? 0 : Math.min(limit, angleForLength(full, shown, perspective));
      box.style.setProperty("--fold-progress", p.toFixed(4));
      box.dataset.folded = String(folded);
      box.style.height = p > 0 && full > 0 ? `${shown}px` : "";
      box.style.visibility = folded ? "hidden" : "";
      flap.current.style.transform = a ? `rotateX(${-a}deg)` : "";
      flap.current.style.opacity = reducedMotion && p > 0 ? String(1 - p) : "";
      if (crease.current) crease.current.style.opacity = String(shade(a));
    },
    [limit, perspective, reducedMotion],
  );

  React.useLayoutEffect(() => {
    const node = content.current;
    if (!node) return;
    const measure = () => {
      height.current = node.offsetHeight;
      apply(progress.current);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [apply]);

  const registerFlap = ctx?.registerFlap;
  React.useEffect(
    () =>
      registerFlap?.({
        id,
        range: () => scrollRange ?? height.current,
        setProgress: apply,
      }),
    [registerFlap, id, scrollRange, apply],
  );

  const setWrapRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      wrap.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef],
  );

  return (
    <div
      ref={setWrapRefs}
      data-slot="scroll-fold-flap-wrap"
      data-folded="false"
      className={cn("relative w-full", className)}
      style={{ perspective: `${perspective}px`, perspectiveOrigin: "50% 0%", ...style }}
      {...props}
    >
      <div
        ref={flap}
        data-slot="scroll-fold-flap"
        className={cn(
          "relative w-full origin-top will-change-transform [backface-visibility:hidden]",
          flapClassName,
        )}
      >
        <div ref={content} data-slot="scroll-fold-flap-content">
          {children}
        </div>
        {creaseOpacity > 0 && (
          <div
            ref={crease}
            aria-hidden="true"
            data-slot="scroll-fold-flap-crease"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              opacity: 0,
              background: `linear-gradient(to bottom, rgb(${creaseColor} / ${creaseOpacity}), rgb(${creaseColor} / ${(creaseOpacity * 0.7).toFixed(3)}))`,
            }}
          />
        )}
      </div>
    </div>
  );
});
