"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import {
  useFoldMotion,
  useReducedMotion,
} from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldSectionProps = {
  id?: string;
  ariaLabelledBy?: string;
  /** Maximum arrival tilt in degrees before settling flat (default `8`). */
  maxAngle?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
  children: React.ReactNode;
};

/**
 * Gently unfolds a page section from a subtle tilt down to flat `0deg` as it
 * enters the reading viewport, then removes its 3D transform completely so
 * typography, hit-testing, and text selection remain flat and razor sharp.
 */
export function FoldSection({
  id,
  ariaLabelledBy,
  maxAngle = 8,
  speed,
  className,
  children,
}: FoldSectionProps) {
  const sectionRef = React.useRef<HTMLElement>(null);
  const innerRef = React.useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const paint = React.useCallback(
    (p: number, isReduced: boolean) => {
      const inner = innerRef.current;
      if (!inner) return;
      if (isReduced || p >= 0.995) {
        inner.style.transform = "";
        inner.style.opacity = "";
        return;
      }
      // Map scroll entry 0..1 to subtle arrival angle -> 0deg, settling early so text is flat.
      const t = Math.min(1, p * 2.2);
      const angle = (1 - t) * maxAngle;
      inner.style.transform =
        angle > 0.08 ? `perspective(1400px) rotateX(${angle.toFixed(2)}deg)` : "";
      inner.style.opacity = (0.78 + t * 0.22).toFixed(3);
    },
    [maxAngle],
  );

  const motion = useFoldMotion({
    initial: 1,
    speed,
    elementRef: sectionRef,
    onFrame: paint,
  });

  React.useEffect(() => {
    const el = sectionRef.current;
    if (!el || reduced) return;
    return motion.bindScroll(el);
  }, [motion, reduced]);

  return (
    <section
      ref={sectionRef}
      id={id}
      aria-labelledby={ariaLabelledBy}
      data-fold-component="section"
      className={cn("scroll-mt-20", className)}
    >
      <div ref={innerRef} style={{ transformOrigin: "50% 0%" }}>
        {children}
      </div>
    </section>
  );
}
