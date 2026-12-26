"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

export type FoldSkeletonProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Controlled loading state. When false, the creased sheet unfolds once into `children`. */
  loading?: boolean;
  /** Initial loading state when uncontrolled. Defaults to `true`. */
  defaultLoading?: boolean;
  /** Accessible status label announced while loading when wrapping content. */
  label?: string;
  /** Number of horizontal crease ribs drawn on the folded placeholder face. */
  lines?: number;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  /** Mutes the placeholder visually. */
  disabled?: boolean;
};

const RAD = Math.PI / 180;

/**
 * Still creased paper sheet placeholder that never loops or pulses.
 * When wrapping `children`, flips open once along its top crease to reveal the
 * real content as `loading` transitions from `true` to `false`.
 */
export const FoldSkeleton = React.forwardRef<HTMLDivElement, FoldSkeletonProps>(
  function FoldSkeleton(
    {
      loading: controlledLoading,
      defaultLoading = true,
      label = "Loading",
      lines,
      grain,
      speed,
      disabled = false,
      style,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const hasContent = children !== undefined && children !== null;
    const isLoading = controlledLoading ?? defaultLoading;
    const coverRef = React.useRef<HTMLDivElement>(null);
    const contentRef = React.useRef<HTMLDivElement>(null);

    const kScale = speed && speed > 0 ? Math.min(4, Math.max(0.25, speed)) : 1;

    useSpring(
      hasContent ? (isLoading ? 0 : 1) : 0,
      (raw) => {
        if (!hasContent) return;
        const p = clamp(raw, 0, 1);
        const cover = coverRef.current;
        const content = contentRef.current;
        const reduced = still();

        if (cover) {
          if (reduced) {
            cover.style.transform = "";
            cover.style.opacity = p >= 0.5 ? "0" : "1";
            cover.style.visibility = p >= 0.99 ? "hidden" : "visible";
            cover.style.setProperty("--dim", "0");
          } else {
            const angle = p * 180;
            const fade = p <= 0.52 ? 1 : clamp(1 - (p - 0.52) / 0.36, 0, 1);
            cover.style.transform = angle > 0.1 ? `rotateX(${(-angle).toFixed(2)}deg)` : "";
            cover.style.opacity = fade.toFixed(3);
            cover.style.visibility = p >= 0.99 ? "hidden" : "visible";
            cover.style.setProperty("--dim", (Math.sin(angle * RAD) * 0.28).toFixed(3));
          }
        }

        if (content) {
          if (reduced) {
            content.style.transform = "";
            content.style.opacity = p >= 0.5 ? "1" : "0";
            content.style.visibility = p >= 0.5 ? "visible" : "hidden";
          } else {
            const tilt = (1 - p) * 24;
            content.style.transform =
              p >= 0.995 ? "" : `rotateX(${tilt.toFixed(2)}deg)`;
            content.style.opacity = clamp((p - 0.12) / 0.88, 0, 1).toFixed(3);
            content.style.visibility = p <= 0.01 ? "hidden" : "visible";
          }
        }
      },
      { k: 170 * kScale * kScale, c: 24 * kScale },
    );

    const creaseCount = lines ?? (hasContent ? 3 : 1);
    const creaseMarks = Array.from({ length: Math.max(0, creaseCount) }, (_, i) => i);

    if (!hasContent) {
      const hasExplicitLabel = Boolean(rest["aria-label"] || rest["aria-labelledby"]);
      return (
        <div
          ref={ref}
          data-fold-component="skeleton"
          data-state="loading"
          data-disabled={disabled ? "true" : undefined}
          aria-hidden={hasExplicitLabel ? undefined : "true"}
          aria-busy={hasExplicitLabel ? "true" : undefined}
          role={hasExplicitLabel ? "status" : undefined}
          className={cn("fold-skeleton fold-skeleton-block", className)}
          style={foldVars(grain, speed, style)}
          {...rest}
        >
          <Grain />
          {creaseMarks.length > 0 ? (
            <span className="fold-skeleton-creases" aria-hidden="true">
              {creaseMarks.map((i) => (
                <span key={i} className="fold-skeleton-rib" />
              ))}
            </span>
          ) : null}
        </div>
      );
    }

    return (
      <div
        ref={ref}
        data-fold-component="skeleton"
        data-state={isLoading ? "loading" : "loaded"}
        data-disabled={disabled ? "true" : undefined}
        aria-busy={isLoading ? "true" : "false"}
        className={cn("fold-skeleton fold-skeleton-wrap", className)}
        style={foldVars(grain, speed, style)}
        {...rest}
      >
        {isLoading ? (
          <span className="sr-only" role="status">
            {label}
          </span>
        ) : null}
        <div
          ref={contentRef}
          className="fold-skeleton-content"
          inert={isLoading}
          aria-hidden={isLoading ? "true" : undefined}
        >
          {children}
        </div>
        <div ref={coverRef} className="fold-skeleton-cover" aria-hidden="true">
          <div className="fold-skeleton-front">
            <Grain />
            <span className="fold-skeleton-creases">
              {creaseMarks.map((i) => (
                <span key={i} className="fold-skeleton-rib" />
              ))}
            </span>
          </div>
          <div className="fold-skeleton-back" />
        </div>
      </div>
    );
  },
);
