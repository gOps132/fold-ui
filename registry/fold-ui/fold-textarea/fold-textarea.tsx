"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Leaves, clamp, still, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

export interface FoldTextareaProps extends React.ComponentPropsWithRef<"textarea"> {
  label?: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  grain?: number;
  speed?: number;
  wrapperClassName?: string;
}

export function FoldTextarea({
  label,
  hideLabel = false,
  hint,
  error,
  grain,
  speed,
  required,
  disabled,
  id: idProp,
  className,
  wrapperClassName,
  style,
  onFocus,
  onBlur,
  ref,
  ...rest
}: FoldTextareaProps) {
  const autoId = React.useId();
  const id = idProp ?? autoId;
  const hintId = `${id}-hint`;
  const errId = `${id}-error`;
  const reduced = useReducedMotion();

  const [focused, setFocused] = React.useState(false);
  const [shownError, setShownError] = React.useState(error ?? "");
  if (error && error !== shownError) setShownError(error);

  const earRef = React.useRef<HTMLSpanElement>(null);
  useSpring(
    focused ? 1 : 0,
    (p) => {
      const el = earRef.current;
      if (!el) return;
      if (still()) {
        el.style.transform = "";
        return;
      }
      const a = clamp(p) * 180;
      el.style.transform = a > 0.1 ? `rotateY(-${a.toFixed(2)}deg)` : "";
    },
    { k: 220, c: 26 },
  );

  const slipRef = React.useRef<HTMLDivElement>(null);
  const slipLeaves = React.useRef<(HTMLElement | null)[]>([]);
  const drawSlip = React.useCallback(
    (p: number) => {
      const leaf = slipLeaves.current[0];
      const slip = slipRef.current;
      const h = leaf?.offsetHeight ?? 0;
      if (still()) {
        if (leaf) {
          leaf.style.transform = "";
          leaf.style.visibility = error ? "visible" : "hidden";
          leaf.style.opacity = error ? "1" : "0";
        }
        if (slip) slip.style.height = error ? `${h}px` : "0px";
        return;
      }
      if (leaf) leaf.style.opacity = "";
      const clamped = clamp(p);
      unfold(slipLeaves.current, 1, clamped, "down");
      if (slip) slip.style.height = `${(clamped * h).toFixed(1)}px`;
    },
    [error],
  );
  const slipSpring = useSpring(error ? 1 : 0, drawSlip, { k: 190, c: 24 });

  React.useLayoutEffect(() => {
    drawSlip(slipSpring.get());
    const leaf = slipLeaves.current[0];
    if (!leaf || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => drawSlip(slipSpring.get()));
    ro.observe(leaf);
    return () => ro.disconnect();
  }, [drawSlip, slipSpring, shownError]);

  const describedBy =
    [rest["aria-describedby"], hint ? hintId : null, error ? errId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div
      data-slot="textarea-field"
      data-focused={focused || undefined}
      data-invalid={error ? "true" : undefined}
      data-disabled={disabled ? "true" : undefined}
      style={foldVars(grain, speed, style)}
      className={cn("fold-textarea-field", wrapperClassName)}
    >
      {label ? (
        <label htmlFor={id} className={cn("fold-textarea-label", hideLabel && "sr-only")}>
          {label}
          {required ? <span aria-hidden="true" className="fold-textarea-req">*</span> : null}
        </label>
      ) : null}

      <div className="fold-textarea-box">
        <textarea
          ref={ref}
          id={id}
          disabled={disabled}
          required={required}
          aria-invalid={error ? "true" : rest["aria-invalid"]}
          aria-describedby={describedBy}
          className={cn("fold-textarea", className)}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        <span className="fold-textarea-ear-stage" aria-hidden="true">
          <span
            ref={earRef}
            data-fold-paper=""
            data-open={focused ? "true" : "false"}
            className={cn(
              "fold-textarea-ear",
              reduced && "transition-[opacity] duration-[180ms]",
            )}
          >
            <i className="fold-textarea-ear-front" />
            <i className="fold-textarea-ear-back" />
          </span>
        </span>
      </div>

      {hint ? (
        <p id={hintId} className="fold-textarea-hint">
          {hint}
        </p>
      ) : null}

      <p id={errId} role="status" aria-live="polite" className="sr-only">
        {error ?? ""}
      </p>

      {shownError ? (
        <div ref={slipRef} className="fold-textarea-slip" aria-hidden="true">
          <Leaves
            at={slipLeaves}
            dir="down"
            items={[<span key="e" className="fold-textarea-slip-text">{shownError}</span>]}
          />
        </div>
      ) : null}
    </div>
  );
}
