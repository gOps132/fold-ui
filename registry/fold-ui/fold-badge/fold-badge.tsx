"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldBadgeVariant =
  | "default"
  | "secondary"
  | "destructive"
  | "outline"
  | "ghost"
  | "link";

const VARIANT_CLASS: Record<FoldBadgeVariant, string> = {
  default: "fold-badge-default",
  secondary: "fold-badge-secondary",
  destructive: "fold-badge-destructive",
  outline: "fold-badge-outline",
  ghost: "fold-badge-ghost",
  link: "fold-badge-link",
};

export function foldBadgeVariants({
  variant = "default",
  className,
}: {
  variant?: FoldBadgeVariant;
  className?: string;
} = {}) {
  return cn("fold-badge", VARIANT_CLASS[variant], className);
}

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

export type FoldBadgeProps = React.ComponentPropsWithoutRef<"span"> & {
  variant?: FoldBadgeVariant;
  /** Render the badge styles and props onto the single child element (for links or buttons). */
  asChild?: boolean;
  /** Paper fibre grain opacity, 0 to 1. */
  grain?: number;
};

/**
 * Cut-paper status tag. Static when used as text; when rendered as a link or
 * button via `asChild`, lifts a small corner dog-ear on hover or focus.
 */
export const FoldBadge = React.forwardRef<HTMLElement, FoldBadgeProps>(function FoldBadge(
  { variant = "default", asChild = false, grain, className, style, children, ...rest },
  ref,
) {
  const vars =
    grain === undefined
      ? style
      : ({ "--fold-grain": Math.min(1, Math.max(0, grain)), ...style } as React.CSSProperties);

  const classes = foldBadgeVariants({ variant, className });

  if (asChild && React.isValidElement<Record<string, unknown>>(children)) {
    const childProps = children.props;
    const childRef = childProps.ref as React.Ref<HTMLElement> | undefined;
    const childStyle = childProps.style as React.CSSProperties | undefined;
    const childClassName = childProps.className as string | undefined;

    const mergedHandlers: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(rest)) {
      if (key.startsWith("on") && typeof val === "function" && typeof childProps[key] === "function") {
        const parentHandler = val as (...args: unknown[]) => void;
        const childHandler = childProps[key] as (...args: unknown[]) => void;
        mergedHandlers[key] = (...args: unknown[]) => {
          childHandler(...args);
          parentHandler(...args);
        };
      }
    }

    return React.cloneElement(children, {
      ...rest,
      ...childProps,
      ...mergedHandlers,
      ref: mergeRefs(ref, childRef),
      "data-slot": "badge",
      "data-fold-component": "badge",
      "data-variant": variant,
      className: cn(classes, childClassName),
      style: { ...vars, ...childStyle },
    });
  }

  return (
    <span
      ref={ref as React.Ref<HTMLSpanElement>}
      data-slot="badge"
      data-fold-component="badge"
      data-variant={variant}
      className={classes}
      style={vars}
      {...rest}
    >
      {children}
    </span>
  );
});
