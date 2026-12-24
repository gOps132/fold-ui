"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldCheckboxProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "size"> & {
  /** Text beside the box. Without it, pass `aria-label`. */
  label?: React.ReactNode;
  onCheckedChange?: (checked: boolean) => void;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
};

const FACE = "absolute inset-0 flex items-center justify-center [backface-visibility:hidden]";
const PLAIN = "border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)]";
const MARKED = "bg-[var(--fold-face)] text-[var(--fold-accent-ink)]";

/** A square that turns over corner to corner to show its mark, on a native checkbox. */
export const FoldCheckbox = React.forwardRef<HTMLInputElement, FoldCheckboxProps>(function FoldCheckbox(
  { label, onCheckedChange, onChange, grain, speed, className, style, ...rest },
  ref,
) {
  const reduced = useReducedMotion();
  const mark = <Check aria-hidden="true" className="relative h-[1.125rem] w-[1.125rem]" strokeWidth={2.5} />;
  return (
    <label
      data-fold-component="checkbox"
      className={cn("flex min-h-11 cursor-pointer select-none items-center gap-4 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50", className)}
      style={foldVars(grain, speed, style)}
    >
      <span className="relative block h-7 w-7 shrink-0 [perspective:200px]">
        <input
          ref={ref}
          type="checkbox"
          className="peer absolute -inset-2 z-10 m-0 h-11 w-11 cursor-[inherit] opacity-0"
          onChange={(e) => {
            onChange?.(e);
            onCheckedChange?.(e.target.checked);
          }}
          {...rest}
        />
        <span
          aria-hidden="true"
          className="absolute inset-0 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[var(--fold-accent)]"
        />
        {reduced ? (
          <>
            <span aria-hidden="true" data-fold-paper="" className={cn(FACE, PLAIN, "[transition:opacity_180ms] peer-checked:opacity-0")}>
              <Grain />
            </span>
            <span aria-hidden="true" data-fold-paper="" className={cn(FACE, MARKED, "opacity-0 [transition:opacity_180ms] peer-checked:opacity-100")}>
              <Grain />
              {mark}
            </span>
          </>
        ) : (
          <span
            aria-hidden="true"
            className="absolute inset-0 [transform-style:preserve-3d] [transition:transform_calc(420ms/var(--fold-speed,1))_cubic-bezier(.3,.1,.2,1)] peer-checked:[transform:rotate3d(1,1,0,180deg)]"
          >
            <span data-fold-paper="" className={cn(FACE, PLAIN)}>
              <Grain />
            </span>
            <span data-fold-paper="" className={cn(FACE, MARKED, "[transform:rotate3d(1,1,0,180deg)]")}>
              <Grain />
              {mark}
            </span>
          </span>
        )}
      </span>
      {label && <span className="min-w-0 break-words">{label}</span>}
    </label>
  );
});
