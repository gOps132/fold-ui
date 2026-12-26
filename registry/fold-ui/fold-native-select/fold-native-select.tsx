"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

export interface FoldNativeSelectProps
  extends Omit<React.ComponentPropsWithRef<"select">, "size"> {
  /** Control density. Both sizes preserve a 44 px minimum touch height. */
  size?: "default" | "sm";
  /** Optional className on the outer positioning wrapper. */
  wrapperClassName?: string;
}

export type FoldNativeSelectOptionProps = React.ComponentPropsWithRef<"option">;
export type FoldNativeSelectOptGroupProps = React.ComponentPropsWithRef<"optgroup">;

/**
 * Real HTML <select> styled as a square paper strip with a creased chevron seam.
 */
export function FoldNativeSelect({
  className,
  wrapperClassName,
  size = "default",
  disabled,
  ref,
  ...props
}: FoldNativeSelectProps) {
  return (
    <div
      data-slot="native-select-wrapper"
      data-fold-component="native-select"
      data-size={size}
      data-disabled={disabled ? "true" : undefined}
      className={cn("fold-native-select", wrapperClassName)}
    >
      <select
        ref={ref}
        data-slot="native-select"
        data-size={size}
        disabled={disabled}
        className={cn("fold-native-select-control", className)}
        {...props}
      />
      <span className="fold-native-select-icon" aria-hidden="true">
        <ChevronDown className="size-4" strokeWidth={1.75} />
      </span>
    </div>
  );
}

export function FoldNativeSelectOption({
  ref,
  ...props
}: FoldNativeSelectOptionProps) {
  return <option ref={ref} data-slot="native-select-option" {...props} />;
}

export function FoldNativeSelectOptGroup({
  ref,
  ...props
}: FoldNativeSelectOptGroupProps) {
  return <optgroup ref={ref} data-slot="native-select-optgroup" {...props} />;
}
