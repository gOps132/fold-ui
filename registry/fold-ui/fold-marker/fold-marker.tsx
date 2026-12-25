"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldMarkerVariant = "default" | "border" | "separator";

function mergeRefs<T>(...refs: Array<React.Ref<T> | undefined>) {
  return (node: T | null) => {
    for (const ref of refs) {
      if (typeof ref === "function") ref(node);
      else if (ref && typeof ref === "object") {
        (ref as React.MutableRefObject<T | null>).current = node;
      }
    }
  };
}

export type FoldMarkerProps = React.ComponentPropsWithoutRef<"div"> & {
  variant?: FoldMarkerVariant;
  /** Render the marker attributes and classes onto its single child element. */
  asChild?: boolean;
  /** Paper fibre grain opacity, 0 to 1. */
  grain?: number;
};

/**
 * Inline status, boundary, or ruled separator marker for transcripts and logs.
 * Static cut-paper look with thin crease lines and no looping motion.
 */
export const FoldMarker = React.forwardRef<HTMLElement, FoldMarkerProps>(function FoldMarker(
  { variant = "default", asChild = false, grain, className, style, children, ...rest },
  ref,
) {
  const vars =
    grain === undefined
      ? style
      : ({ "--fold-grain": Math.min(1, Math.max(0, grain)), ...style } as React.CSSProperties);

  const classes = cn("fold-marker", className);

  if (asChild && React.isValidElement<Record<string, unknown>>(children)) {
    const childProps = children.props;
    const childRef = childProps.ref as React.Ref<HTMLElement> | undefined;
    const childStyle = childProps.style as React.CSSProperties | undefined;
    const childClassName = childProps.className as string | undefined;

    return React.cloneElement(children, {
      ...rest,
      ...childProps,
      ref: mergeRefs(ref, childRef),
      "data-slot": "marker",
      "data-fold-component": "marker",
      "data-variant": variant,
      className: cn(classes, childClassName),
      style: { ...vars, ...childStyle },
    });
  }

  return (
    <div
      ref={ref as React.Ref<HTMLDivElement>}
      data-slot="marker"
      data-fold-component="marker"
      data-variant={variant}
      className={classes}
      style={vars}
      {...rest}
    >
      {children}
    </div>
  );
});

export type FoldMarkerIconProps = React.ComponentPropsWithoutRef<"span">;

export const FoldMarkerIcon = React.forwardRef<HTMLSpanElement, FoldMarkerIconProps>(
  function FoldMarkerIcon({ className, ...rest }, ref) {
    return (
      <span
        ref={ref}
        aria-hidden="true"
        data-slot="marker-icon"
        className={cn("fold-marker-icon", className)}
        {...rest}
      />
    );
  },
);

export type FoldMarkerContentProps = React.ComponentPropsWithoutRef<"span">;

export const FoldMarkerContent = React.forwardRef<HTMLSpanElement, FoldMarkerContentProps>(
  function FoldMarkerContent({ className, ...rest }, ref) {
    return (
      <span
        ref={ref}
        data-slot="marker-content"
        className={cn("fold-marker-content", className)}
        {...rest}
      />
    );
  },
);
