"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldButtonVariant = "primary" | "ink" | "indigo" | "secondary" | "ghost";

export type FoldButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Visual role on cut paper. `"indigo"` is an alias for `"ink"`. */
  variant?: FoldButtonVariant;
};

/**
 * Tactile cut-paper action button with sharp `0px` edges and a two-sided
 * dog-ear corner crease on hover and keyboard focus.
 */
export const FoldButton = React.forwardRef<HTMLButtonElement, FoldButtonProps>(
  function FoldButton({ variant = "primary", className, type = "button", ...rest }, ref) {
    return (
      <button
        ref={ref}
        type={type}
        data-fold-component="button"
        data-variant={variant}
        className={cn("fold-btn min-w-0", className)}
        {...rest}
      />
    );
  },
);
