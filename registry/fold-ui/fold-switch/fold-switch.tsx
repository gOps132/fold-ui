"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { clamp } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

export type FoldSwitchProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "role" | "size"> & {
  /** Text beside the switch. Without it, pass `aria-label`. */
  label?: React.ReactNode;
  /** A second, smaller line under the label. */
  detail?: React.ReactNode;
  onCheckedChange?: (checked: boolean) => void;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
};

/**
 * One flap with two sides on a native `role="switch"` checkbox. Off shows the
 * plain side on the left; on turns the flap over to the red side on the right.
 * The flap can also be dragged across.
 */
export const FoldSwitch = React.forwardRef<HTMLInputElement, FoldSwitchProps>(function FoldSwitch(
  { label, detail, onCheckedChange, onChange, grain, speed, className, style, ...rest },
  ref,
) {
  const reduced = useReducedMotion();
  const input = React.useRef<HTMLInputElement>(null);
  React.useImperativeHandle(ref, () => input.current!, []);
  const flap = React.useRef<HTMLSpanElement>(null);
  const drag = React.useRef<{ x: number; angle: number; moved: boolean } | null>(null);
  // Where a drag let go, until the click that follows it has been dealt with.
  const dropped = React.useRef<boolean | null>(null);

  /** The stylesheet places the flap from `:checked`; a drag overrides it until it lets go. */
  const hold = (angle: number | null) => {
    if (!flap.current) return;
    flap.current.style.transition = angle === null ? "" : "none";
    flap.current.style.transform = angle === null ? "" : `rotateY(${angle}deg)`;
  };
  const release = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) dropped.current = d.angle > 90;
    hold(null);
  };

  return (
    <label
      data-fold-component="switch"
      className={cn("flex min-h-11 cursor-pointer select-none items-center justify-between gap-6 leading-[1.35] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50", className)}
      style={foldVars(grain, speed, style)}
    >
      {(label || detail) && (
        <span className="grid min-w-0 break-words">
          {label && <span className={detail ? "text-[1.375rem] font-medium" : undefined}>{label}</span>}
          {detail && <small className="text-[0.9375rem] text-[var(--fold-ink-muted)]">{detail}</small>}
        </span>
      )}
      <span className="fold-switch relative ml-auto block h-[4.5rem] w-36 shrink-0">
        <input
          ref={input}
          type="checkbox"
          role="switch"
          className="peer absolute inset-0 m-0 h-full w-full cursor-[inherit] opacity-0"
          onChange={(e) => {
            onChange?.(e);
            onCheckedChange?.(e.target.checked);
          }}
          {...rest}
        />
        <span aria-hidden="true" className="fold-switch-track peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[var(--fold-accent)]" />
        {reduced ? (
          <>
            <span aria-hidden="true" data-fold-paper="" data-off="" className="fold-switch-off [transition:opacity_180ms] peer-checked:opacity-0">
              <Grain />
            </span>
            <span aria-hidden="true" data-fold-paper="" data-on="" className="fold-switch-on opacity-0 [transition:opacity_180ms] peer-checked:opacity-100">
              <Grain />
            </span>
          </>
        ) : (
          <span ref={flap} aria-hidden="true" className="fold-switch-flap">
            <span data-fold-paper="">
              <Grain />
            </span>
            <span data-fold-paper="">
              <Grain />
            </span>
          </span>
        )}
        <span
          aria-hidden="true"
          data-fold-track=""
          className="fold-switch-grip"
          onPointerDown={(e) => {
            dropped.current = null;
            if (input.current!.disabled || e.button > 0) return;
            drag.current = { x: e.clientX, angle: input.current!.checked ? 180 : 0, moved: false };
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const dx = e.clientX - d.x;
            if (!d.moved && Math.abs(dx) <= 4) return;
            d.moved = true;
            d.angle = clamp((input.current!.checked ? 180 : 0) + (dx / (e.currentTarget.offsetWidth || 144)) * 180, 0, 180);
            hold(d.angle);
          }}
          onPointerUp={release}
          onPointerCancel={() => {
            drag.current = null;
            hold(null);
          }}
          onClick={(e) => {
            const want = dropped.current;
            dropped.current = null;
            // A plain click reaches the input through the label.
            if (want === null) return;
            e.preventDefault();
            if (want !== input.current!.checked) input.current!.click();
          }}
        />
      </span>
    </label>
  );
});
