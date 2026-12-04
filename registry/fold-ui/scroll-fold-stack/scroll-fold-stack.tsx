"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface FlapRegistration {
  id: string;
  scrollRange: number;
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

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

export interface ScrollFoldStackProps
  extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * Order in which flaps fold as the user scrolls down.
   * - `bottom-up` (default): last flap folds first, working upward like an accordion/origami header.
   * - `top-down`: first flap folds first.
   */
  order?: "bottom-up" | "top-down";
  /** CSS perspective depth in pixels applied to all child flaps. */
  perspective?: number;
  /** Default fold angle in degrees at progress = 1. */
  angle?: number;
  /** Peak opacity (0-1) of the crease shadow when folded. */
  creaseOpacity?: number;
  /** RGB triplet string for crease shadow (e.g. `"0 0 0"`). */
  creaseColor?: string;
  /**
   * Optional scroll container ref. Defaults to `window`.
   * Useful for embedding demos inside a scrollable preview box.
   */
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  /**
   * When `true`, renders an invisible spacer matching the unfolded height so
   * fixed/sticky headers never trigger scroll-height feedback jitter.
   */
  reserveHeight?: boolean;
  /** Called on scroll with the overall progress (0..1) across all flaps. */
  onProgressChange?: (overallProgress: number) => void;
  children?: React.ReactNode;
}

/**
 * Coordinates one or more `<ScrollFoldFlap>` children so they fold sequentially
 * in 3D as the user scrolls.
 */
export const ScrollFoldStack = React.forwardRef<
  HTMLDivElement,
  ScrollFoldStackProps
>(function ScrollFoldStack(
  {
    order = "bottom-up",
    perspective = 1200,
    angle = -88,
    creaseOpacity = 0.28,
    creaseColor = "0 0 0",
    scrollContainerRef,
    reserveHeight = false,
    onProgressChange,
    className,
    children,
    ...props
  },
  forwardedRef
) {
  const innerRef = React.useRef<HTMLDivElement | null>(null);
  const flapsRef = React.useRef<FlapRegistration[]>([]);
  const [spacerHeight, setSpacerHeight] = React.useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = React.useState(false);

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      innerRef.current = node;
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
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const syncScroll = React.useCallback(() => {
    const container = scrollContainerRef?.current ?? null;
    const scrollY = container ? container.scrollTop : window.scrollY || 0;

    if (reserveHeight && innerRef.current && scrollY < 4) {
      const h = Math.ceil(innerRef.current.getBoundingClientRect().height);
      if (h > 0) {
        setSpacerHeight((prev) => (prev === h ? prev : h));
      }
    }

    const flaps = flapsRef.current;
    if (flaps.length === 0) return;

    const ordered = order === "bottom-up" ? [...flaps].reverse() : flaps;
    let offset = 0;
    let totalRange = 0;

    for (const flap of ordered) {
      const range = Math.max(1, flap.scrollRange);
      const p = Math.min(1, Math.max(0, (scrollY - offset) / range));
      flap.setProgress(p);
      offset += range;
      totalRange += range;
    }

    if (onProgressChange && totalRange > 0) {
      onProgressChange(Math.min(1, Math.max(0, scrollY / totalRange)));
    }
  }, [order, reserveHeight, scrollContainerRef, onProgressChange]);

  const registerFlap = React.useCallback(
    (reg: FlapRegistration) => {
      flapsRef.current = [...flapsRef.current, reg];
      requestAnimationFrame(syncScroll);
      return () => {
        flapsRef.current = flapsRef.current.filter((f) => f.id !== reg.id);
        requestAnimationFrame(syncScroll);
      };
    },
    [syncScroll]
  );

  React.useEffect(() => {
    const target: EventTarget = scrollContainerRef?.current ?? window;
    let rafId: number | null = null;

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        syncScroll();
      });
    };

    syncScroll();
    target.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll, { passive: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      target.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, [scrollContainerRef, syncScroll]);

  const ctxValue = React.useMemo<ScrollFoldStackContextValue>(
    () => ({
      registerFlap,
      perspective,
      angle,
      creaseOpacity,
      creaseColor,
      reducedMotion,
    }),
    [registerFlap, perspective, angle, creaseOpacity, creaseColor, reducedMotion]
  );

  const { style, ...restProps } = props;

  useIsomorphicLayoutEffect(() => {
    if (!reserveHeight || !innerRef.current) return;
    const measure = () => {
      const container = scrollContainerRef?.current ?? null;
      const scrollY = container ? container.scrollTop : window.scrollY || 0;
      if (scrollY < 4 && innerRef.current) {
        const h = Math.ceil(innerRef.current.getBoundingClientRect().height);
        if (h > 0) {
          setSpacerHeight((prev) => (prev === h ? prev : h));
        }
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(innerRef.current);
    return () => ro.disconnect();
  }, [reserveHeight, scrollContainerRef]);

  return (
    <ScrollFoldStackContext.Provider value={ctxValue}>
      {reserveHeight ? (
        <>
          <div
            data-slot="scroll-fold-sticky"
            className={cn(
              "sticky top-0 z-20 h-0 w-full overflow-visible",
              className
            )}
            style={{ overflowAnchor: "none", ...style }}
          >
            <div
              ref={setRefs}
              data-slot="scroll-fold-stack"
              className="relative w-full"
              {...restProps}
            >
              {children}
            </div>
          </div>
          <div
            aria-hidden="true"
            data-slot="scroll-fold-spacer"
            style={{
              height: spacerHeight !== null ? `${spacerHeight}px` : undefined,
              overflowAnchor: "none",
            }}
          />
        </>
      ) : (
        <div
          ref={setRefs}
          data-slot="scroll-fold-stack"
          className={cn("relative w-full", className)}
          style={{ overflowAnchor: "none", ...style }}
          {...restProps}
        >
          {children}
        </div>
      )}
    </ScrollFoldStackContext.Provider>
  );
});

export interface ScrollFoldFlapProps
  extends React.HTMLAttributes<HTMLDivElement> {
  /** Pixels of scroll required to fold this flap from 0 to 1. */
  scrollRange?: number;
  /** Optional override for the fold angle in degrees. */
  angle?: number;
  /** Optional override for crease shadow opacity (0-1). */
  creaseOpacity?: number;
  /** Class applied to the rotating 3D flap surface. */
  flapClassName?: string;
  children?: React.ReactNode;
}

/**
 * Individual collapsible 3D flap inside a `<ScrollFoldStack>`.
 * Automatically measures its natural height via `ResizeObserver` so it works
 * with arbitrary dynamic content.
 */
export const ScrollFoldFlap = React.forwardRef<
  HTMLDivElement,
  ScrollFoldFlapProps
>(function ScrollFoldFlap(
  {
    scrollRange = 95,
    angle: angleOverride,
    creaseOpacity: creaseOverride,
    className,
    flapClassName,
    style,
    children,
    ...props
  },
  forwardedRef
) {
  const ctx = React.useContext(ScrollFoldStackContext);
  const id = React.useId();
  const wrapRef = React.useRef<HTMLDivElement | null>(null);
  const flapRef = React.useRef<HTMLDivElement | null>(null);
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const creaseRef = React.useRef<HTMLDivElement | null>(null);
  const naturalHeightRef = React.useRef<number>(0);
  const progressRef = React.useRef<number>(0);

  const angle = angleOverride ?? ctx?.angle ?? -88;
  const perspective = ctx?.perspective ?? 1200;
  const creaseOpacity = creaseOverride ?? ctx?.creaseOpacity ?? 0.28;
  const creaseColor = ctx?.creaseColor ?? "0 0 0";
  const reducedMotion = ctx?.reducedMotion ?? false;

  const applyProgress = React.useCallback(
    (p: number) => {
      progressRef.current = p;
      const wrap = wrapRef.current;
      const flap = flapRef.current;
      const crease = creaseRef.current;
      if (!wrap || !flap) return;

      const clamped = Math.min(1, Math.max(0, p));
      const folded = clamped >= 0.985;
      wrap.style.setProperty("--fold-progress", clamped.toFixed(4));
      wrap.dataset.folded = folded ? "true" : "false";

      const natH = naturalHeightRef.current;
      if (natH > 0) {
        if (folded) {
          wrap.style.maxHeight = "0px";
          wrap.style.overflow = "hidden";
        } else if (reducedMotion) {
          wrap.style.maxHeight = `${((1 - clamped) * natH).toFixed(2)}px`;
          wrap.style.overflow = "hidden";
        } else {
          // Match the exact 3D perspective-projected height of the hinged flap
          // so layout below stays flush without clipping the tilted bottom edge.
          const rad = (Math.abs(clamped * angle) * Math.PI) / 180;
          const cosA = Math.max(0, Math.cos(rad));
          const sinA = Math.sin(rad);
          const projectedH =
            perspective > 0
              ? (natH * cosA * perspective) / (perspective + natH * sinA)
              : natH * cosA;
          wrap.style.maxHeight = `${Math.max(0, projectedH).toFixed(2)}px`;
          wrap.style.overflow = "visible";
        }
      }

      wrap.style.pointerEvents = folded ? "none" : "";

      if (reducedMotion) {
        flap.style.transform = "none";
      } else {
        flap.style.transform = `rotateX(${(clamped * angle).toFixed(2)}deg)`;
      }

      if (crease) {
        crease.style.opacity = reducedMotion ? "0" : clamped.toFixed(4);
      }
    },
    [angle, perspective, reducedMotion]
  );

  // Measure natural unfolded height dynamically
  React.useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const measure = () => {
      const h = el.scrollHeight;
      if (h > 0) {
        naturalHeightRef.current = h;
        applyProgress(progressRef.current);
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [applyProgress]);

  React.useEffect(() => {
    if (!ctx) return;
    return ctx.registerFlap({
      id,
      scrollRange,
      setProgress: applyProgress,
    });
  }, [ctx, id, scrollRange, applyProgress]);

  const setWrapRefs = React.useCallback(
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

  return (
    <div
      ref={setWrapRefs}
      data-slot="scroll-fold-flap-wrap"
      data-folded="false"
      className={cn("relative w-full", className)}
      style={{
        perspective: `${perspective}px`,
        ...style,
      }}
      {...props}
    >
      <div
        ref={flapRef}
        data-slot="scroll-fold-flap"
        className={cn(
          "relative w-full origin-top [backface-visibility:hidden] [transform-style:preserve-3d] will-change-transform",
          flapClassName
        )}
      >
        <div ref={contentRef} data-slot="scroll-fold-flap-content">
          {children}
        </div>

        {creaseOpacity > 0 && (
          <div
            ref={creaseRef}
            aria-hidden="true"
            data-slot="scroll-fold-flap-crease"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              opacity: 0,
              background: `linear-gradient(to bottom, rgb(${creaseColor} / ${creaseOpacity}) 0%, rgb(${creaseColor} / ${(creaseOpacity * 0.3).toFixed(3)}) 55%, transparent 100%)`,
            }}
          />
        )}
      </div>
    </div>
  );
});
