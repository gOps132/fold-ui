"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type OrigamiDirection = "top" | "bottom" | "left" | "right";

export function OrigamiReveal({
  id,
  direction = "top",
  angle,
  perspective = 1600,
  duration = 960,
  delayMs = 0,
  creaseColor = "0 0 0",
  creaseOpacity = 0.32,
  className,
  sheetClassName,
  children,
}: {
  id?: string;
  direction?: OrigamiDirection;
  angle?: number;
  perspective?: number;
  duration?: number;
  delayMs?: number;
  creaseColor?: string;
  creaseOpacity?: number;
  className?: string;
  sheetClassName?: string;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [unfolded, setUnfolded] = React.useState(false);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      setUnfolded(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setUnfolded(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -50px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isHorizontal = direction === "left" || direction === "right";
  const resolvedAngle =
    angle ??
    (direction === "top"
      ? -66
      : direction === "bottom"
        ? 66
        : direction === "left"
          ? -58
          : 58);

  const transformOrigin =
    direction === "top"
      ? "top center"
      : direction === "bottom"
        ? "bottom center"
        : direction === "left"
          ? "left center"
          : "right center";

  const gradientDir =
    direction === "top"
      ? "to bottom"
      : direction === "bottom"
        ? "to top"
        : direction === "left"
          ? "to right"
          : "to left";

  const closedTransform = isHorizontal
    ? `rotateY(${resolvedAngle}deg)`
    : `rotateX(${resolvedAngle}deg)`;

  return (
    <div
      id={id}
      ref={ref}
      style={{ perspective: `${perspective}px` }}
      className={cn("relative w-full overflow-x-clip", className)}
    >
      <div
        className={cn(
          "relative w-full [backface-visibility:hidden] [transform-style:preserve-3d] will-change-transform motion-reduce:!transform-none",
          sheetClassName
        )}
        style={{
          transformOrigin,
          transform: unfolded
            ? isHorizontal
              ? "rotateY(0deg)"
              : "rotateX(0deg)"
            : closedTransform,
          opacity: unfolded ? 1 : 0.18,
          transition: `transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, opacity ${Math.round(duration * 0.7)}ms ease ${delayMs}ms`,
        }}
      >
        {children}

        {creaseOpacity > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 motion-reduce:hidden"
            style={{
              background: `linear-gradient(${gradientDir}, rgb(${creaseColor} / ${creaseOpacity}) 0%, rgb(${creaseColor} / ${(creaseOpacity * 0.28).toFixed(3)}) 48%, transparent 100%)`,
              opacity: unfolded ? 0 : 1,
              transition: `opacity ${duration}ms cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms`,
            }}
          />
        )}
      </div>
    </div>
  );
}
