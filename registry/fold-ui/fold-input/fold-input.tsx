"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export type FoldInputProps = React.ComponentPropsWithRef<"input">;

/**
 * Plain paper-styled text input without a label wrapper.
 * Use FoldField when you need a label, hint, and folding error slip.
 */
export function FoldInput({
  className,
  type = "text",
  ref,
  ...props
}: FoldInputProps) {
  return (
    <input
      ref={ref}
      type={type}
      data-slot="input"
      data-fold-component="input"
      className={cn("fold-input", className)}
      {...props}
    />
  );
}
