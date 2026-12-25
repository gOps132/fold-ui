"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export interface FoldLabelProps extends React.ComponentPropsWithRef<"label"> {
  /** Marks the field as required with a visual indicator. */
  required?: boolean;
  /** Visually dims the label to match a disabled control. */
  disabled?: boolean;
}

/**
 * Paper-styled native form label. Static — carries the crisp ink typography
 * and square alignment of fold-ui with no animation.
 */
export function FoldLabel({
  className,
  children,
  required,
  disabled,
  ref,
  ...props
}: FoldLabelProps) {
  return (
    <label
      ref={ref}
      data-slot="label"
      data-fold-component="label"
      data-required={required ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
      className={cn("fold-label", className)}
      {...props}
    >
      {children}
      {required ? (
        <span className="fold-label-required" aria-hidden="true">
          *
        </span>
      ) : null}
    </label>
  );
}
