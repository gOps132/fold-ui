"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldEmptyProps = React.ComponentPropsWithoutRef<"div"> & {
  /** Paper fibre grain opacity, 0 to 1. */
  grain?: number;
};

/**
 * Blank cut-paper sheet for empty states, with a dashed crease outline and
 * static turned-back corner marker.
 */
export const FoldEmpty = React.forwardRef<HTMLDivElement, FoldEmptyProps>(function FoldEmpty(
  { grain, className, style, children, ...rest },
  ref,
) {
  const vars =
    grain === undefined
      ? style
      : ({ "--fold-grain": Math.min(1, Math.max(0, grain)), ...style } as React.CSSProperties);

  return (
    <div
      ref={ref}
      data-slot="empty"
      data-fold-component="empty"
      className={cn("fold-empty", className)}
      style={vars}
      {...rest}
    >
      {children}
    </div>
  );
});

export type FoldEmptyHeaderProps = React.ComponentPropsWithoutRef<"div">;

export const FoldEmptyHeader = React.forwardRef<HTMLDivElement, FoldEmptyHeaderProps>(
  function FoldEmptyHeader({ className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        data-slot="empty-header"
        className={cn("fold-empty-header", className)}
        {...rest}
      />
    );
  },
);

export type FoldEmptyMediaVariant = "default" | "icon";

export type FoldEmptyMediaProps = React.ComponentPropsWithoutRef<"div"> & {
  variant?: FoldEmptyMediaVariant;
};

export const FoldEmptyMedia = React.forwardRef<HTMLDivElement, FoldEmptyMediaProps>(
  function FoldEmptyMedia({ variant = "default", className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        data-slot="empty-media"
        data-variant={variant}
        className={cn("fold-empty-media", className)}
        {...rest}
      />
    );
  },
);

export type FoldEmptyTitleProps = React.ComponentPropsWithoutRef<"div">;

export const FoldEmptyTitle = React.forwardRef<HTMLDivElement, FoldEmptyTitleProps>(
  function FoldEmptyTitle({ className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        data-slot="empty-title"
        className={cn("fold-empty-title", className)}
        {...rest}
      />
    );
  },
);

export type FoldEmptyDescriptionProps = React.ComponentPropsWithoutRef<"p">;

export const FoldEmptyDescription = React.forwardRef<HTMLParagraphElement, FoldEmptyDescriptionProps>(
  function FoldEmptyDescription({ className, ...rest }, ref) {
    return (
      <p
        ref={ref}
        data-slot="empty-description"
        className={cn("fold-empty-description", className)}
        {...rest}
      />
    );
  },
);

export type FoldEmptyContentProps = React.ComponentPropsWithoutRef<"div">;

export const FoldEmptyContent = React.forwardRef<HTMLDivElement, FoldEmptyContentProps>(
  function FoldEmptyContent({ className, ...rest }, ref) {
    return (
      <div
        ref={ref}
        data-slot="empty-content"
        className={cn("fold-empty-content", className)}
        {...rest}
      />
    );
  },
);
