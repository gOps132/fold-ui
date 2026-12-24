"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldCheckboxProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "size"> & {
  /** Text beside the box. Without it, pass `aria-label`. */
  label?: React.ReactNode;
  /** A second, smaller line under the label. */
  detail?: React.ReactNode;
  onCheckedChange?: (checked: boolean) => void;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
};

/** A square of paper whose four corners fold in to make a red diamond, on a native checkbox. */
export const FoldCheckbox = React.forwardRef<HTMLInputElement, FoldCheckboxProps>(function FoldCheckbox(
  { label, detail, onCheckedChange, onChange, grain, speed, className, style, ...rest },
  ref,
) {
  const reduced = useReducedMotion();
  const mark = <Check aria-hidden="true" size={26} strokeWidth={2.25} />;
  return (
    <label
      data-fold-component="checkbox"
      className={cn("fold-check flex min-h-11 cursor-pointer select-none items-center gap-7 leading-[1.35] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50", className)}
      style={foldVars(grain, speed, style)}
    >
      <span className="relative block h-20 w-20 shrink-0">
        <input
          ref={ref}
          type="checkbox"
          className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-[inherit] opacity-0"
          onChange={(e) => {
            onChange?.(e);
            onCheckedChange?.(e.target.checked);
          }}
          {...rest}
        />
        {reduced ? (
          <span aria-hidden="true" className="fold-blintz">
            <span data-fold-paper="" className="fold-blintz-flat [transition:opacity_180ms]">
              <b />
              <Grain />
            </span>
            <span data-fold-paper="" className="fold-blintz-done [transition:opacity_180ms]">
              <Grain />
              {mark}
            </span>
          </span>
        ) : (
          <span aria-hidden="true" className="fold-blintz">
            <b />
            {[0, 1, 2, 3].map((q) => (
              <span key={q} style={{ rotate: `${q * 90}deg` }}>
                <i>
                  <i data-fold-paper="">
                    <Grain />
                  </i>
                  <i data-fold-paper="">
                    <Grain />
                  </i>
                </i>
              </span>
            ))}
            {mark}
          </span>
        )}
      </span>
      {(label || detail) && (
        <span className="grid min-w-0 break-words">
          {label && <span className={detail ? "text-[1.375rem] font-medium" : undefined}>{label}</span>}
          {detail && <small className="text-[0.9375rem] text-[var(--fold-ink-muted)]">{detail}</small>}
        </span>
      )}
    </label>
  );
});
