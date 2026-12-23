"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldButtonVariant = "primary" | "ink" | "indigo" | "secondary" | "ghost";
export type FoldButtonSize = "lg" | "md" | "sm";

export type FoldButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Visual role on cut paper. `"indigo"` is an alias for `"ink"`. */
  variant?: FoldButtonVariant;
  /** `"sm"`, default `"md"`, or large `"lg"` tactile press scale. */
  size?: FoldButtonSize;
};

/**
 * Tactile cut-paper action button with sharp `0px` edges and a two-sided
 * dog-ear corner crease on hover and keyboard focus.
 */
export const FoldButton = React.forwardRef<HTMLButtonElement, FoldButtonProps>(
  function FoldButton(
    { variant = "primary", size = "md", className, type = "button", ...rest },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        data-fold-component="button"
        data-variant={variant}
        data-size={size}
        className={cn(
          "fold-btn min-w-0",
          size === "sm" && "min-h-11 px-3.5 py-2 text-sm",
          className,
        )}
        {...rest}
      />
    );
  },
);
