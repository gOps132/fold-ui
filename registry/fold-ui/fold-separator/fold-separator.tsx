"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type FoldSeparatorOrientation = "horizontal" | "vertical";
export type FoldSeparatorVariant = "crease" | "valley" | "mountain";

export type FoldSeparatorProps = React.HTMLAttributes<HTMLDivElement> & {
  /** Axis of the paper crease. */
  orientation?: FoldSeparatorOrientation;
  /** When true, marks the divider decorative (`role="none"`). */
  decorative?: boolean;
  /** Crease ridge style: valley (pressed in), mountain (lifted ridge), or default crease. */
  variant?: FoldSeparatorVariant;
  /** Optional short label resting along the crease. */
  label?: React.ReactNode;
  /** Mutes the crease visually. */
  disabled?: boolean;
};

/**
 * Static paper crease line separating sections or inline actions.
 * Renders `role="none"` when decorative and `role="separator"` with
 * `aria-orientation` otherwise.
 */
export const FoldSeparator = React.forwardRef<HTMLDivElement, FoldSeparatorProps>(
  function FoldSeparator(
    {
      orientation = "horizontal",
      decorative = true,
      variant = "crease",
      label,
      disabled = false,
      className,
      ...rest
    },
    ref,
  ) {
    const labelled = label !== undefined && label !== null && label !== "";
    const ariaProps = decorative
      ? { role: "none" as const }
      : {
          role: "separator" as const,
          "aria-orientation": orientation,
        };

    return (
      <div
        ref={ref}
        {...ariaProps}
        data-fold-component="separator"
        data-orientation={orientation}
        data-variant={variant}
        data-labelled={labelled ? "true" : undefined}
        data-disabled={disabled ? "true" : undefined}
        aria-disabled={disabled ? "true" : undefined}
        className={cn("fold-sep", className)}
        {...rest}
      >
        {labelled ? (
          <>
            <span className="fold-sep-line" aria-hidden="true" />
            <span className="fold-sep-label">{label}</span>
            <span className="fold-sep-line" aria-hidden="true" />
          </>
        ) : null}
      </div>
    );
  },
);
