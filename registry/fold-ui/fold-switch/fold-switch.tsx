"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldSwitchProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "role" | "size"> & {
  /** Text beside the switch. Without it, pass `aria-label`. */
  label?: React.ReactNode;
  onCheckedChange?: (checked: boolean) => void;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
};

/**
 * One flap with two sides on a native `role="switch"` checkbox. Off shows the
 * plain side on the left; on turns the flap over to the red side on the right.
 */
export const FoldSwitch = React.forwardRef<HTMLInputElement, FoldSwitchProps>(function FoldSwitch(
  { label, onCheckedChange, onChange, grain, speed, className, style, ...rest },
  ref,
) {
  const reduced = useReducedMotion();
  return (
    <label
      data-fold-component="switch"
      className={cn("flex min-h-11 cursor-pointer select-none items-center justify-between gap-6 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50", className)}
      style={foldVars(grain, speed, style)}
    >
      {label && <span className="min-w-0 break-words">{label}</span>}
      <span className="relative ml-auto block h-9 w-[4.5rem] shrink-0 [perspective:220px]">
        <input
          ref={ref}
          type="checkbox"
          role="switch"
          className="peer absolute inset-0 z-10 m-0 cursor-[inherit] opacity-0"
          onChange={(e) => {
            onChange?.(e);
            onCheckedChange?.(e.target.checked);
          }}
          {...rest}
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[var(--fold-accent)]"
        />
        {reduced ? (
          <>
            <span aria-hidden="true" data-fold-paper="" data-off="" className="absolute inset-y-0 left-0 w-1/2 border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] [transition:opacity_180ms] peer-checked:opacity-0">
              <Grain />
            </span>
            <span aria-hidden="true" data-fold-paper="" data-on="" className="absolute inset-y-0 right-0 w-1/2 bg-[var(--fold-face)] opacity-0 [transition:opacity_180ms] peer-checked:opacity-100">
              <Grain />
            </span>
          </>
        ) : (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-1/2 origin-right [transform-style:preserve-3d] [transition:transform_calc(420ms/var(--fold-speed,1))_cubic-bezier(.3,.1,.2,1)] peer-checked:[transform:rotateY(180deg)]"
          >
            <span data-fold-paper="" className="absolute inset-0 border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] [backface-visibility:hidden]">
              <Grain />
            </span>
            <span data-fold-paper="" className="absolute inset-0 bg-[var(--fold-face)] [backface-visibility:hidden] [transform:rotateY(180deg)]">
              <Grain />
            </span>
          </span>
        )}
      </span>
    </label>
  );
});
