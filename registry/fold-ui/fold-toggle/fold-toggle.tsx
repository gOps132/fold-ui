"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { useFoldMotion, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { clamp01 } from "@/registry/fold-ui/lib/fold-ui/paper";

export type FoldToggleVariant = "default" | "outline";
export type FoldToggleSize = "default" | "sm" | "lg";

export interface FoldToggleProps
  extends Omit<React.ComponentPropsWithRef<"button">, "onChange"> {
  /** Controlled pressed state. */
  pressed?: boolean;
  /** Initial pressed state when uncontrolled. */
  defaultPressed?: boolean;
  /** Fires whenever the toggle flips on or off. */
  onPressedChange?: (pressed: boolean) => void;
  /** Visual border style. */
  variant?: FoldToggleVariant;
  /** Size density. Every size keeps at least a 44 px touch target. */
  size?: FoldToggleSize;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
}

/**
 * Two-state paper toggle button. Pressing turns the two-sided sheet over
 * around its midline on an interruptible spring; reduced motion cross-fades
 * between faces over 180 ms.
 */
export function FoldToggle({
  pressed: controlledPressed,
  defaultPressed = false,
  onPressedChange,
  variant = "default",
  size = "default",
  grain,
  speed,
  disabled,
  className,
  style,
  children,
  onClick,
  ref,
  ...props
}: FoldToggleProps) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultPressed);
  const isControlled = controlledPressed !== undefined;
  const pressed = isControlled ? controlledPressed : uncontrolled;

  const reduced = useReducedMotion();
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const sheetRef = React.useRef<HTMLSpanElement>(null);
  const frontRef = React.useRef<HTMLSpanElement>(null);
  const backRef = React.useRef<HTMLSpanElement>(null);

  React.useImperativeHandle(ref, () => buttonRef.current!, []);

  const paint = React.useCallback((progress: number, isReduced: boolean) => {
    const sheet = sheetRef.current;
    const front = frontRef.current;
    const back = backRef.current;
    if (!sheet || !front || !back) return;
    const p = clamp01(progress);
    if (isReduced) {
      sheet.style.transform = "";
      front.style.opacity = String(Number((1 - p).toFixed(3)));
      back.style.opacity = String(Number(p.toFixed(3)));
    } else {
      const deg = Number((p * 180).toFixed(2));
      sheet.style.transform = `rotateX(${deg}deg)`;
      front.style.opacity = "";
      back.style.opacity = "";
    }
  }, []);

  const motion = useFoldMotion({
    initial: pressed ? 1 : 0,
    spring: { damping: 1, response: 0.28 },
    speed,
    elementRef: buttonRef,
    onFrame: paint,
  });

  const mounted = React.useRef(false);
  React.useLayoutEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      paint(pressed ? 1 : 0, reduced);
      return;
    }
    paint(motion.get(), reduced);
    motion.to(pressed ? 1 : 0);
  }, [pressed, reduced, motion, paint]);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || disabled) return;
    const next = !pressed;
    if (!isControlled) setUncontrolled(next);
    onPressedChange?.(next);
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      data-slot="toggle"
      data-fold-component="toggle"
      data-state={pressed ? "on" : "off"}
      data-variant={variant}
      data-size={size}
      aria-pressed={pressed}
      disabled={disabled}
      className={cn("fold-toggle", className)}
      style={foldVars(grain, speed, style)}
      onClick={handleClick}
      {...props}
    >
      <span className="fold-toggle-sizer">{children}</span>
      <span
        ref={sheetRef}
        className="fold-toggle-sheet"
        data-reduced={reduced ? "true" : undefined}
        aria-hidden="true"
      >
        <span
          ref={frontRef}
          className="fold-toggle-face fold-toggle-front"
          data-variant={variant}
          data-fold-paper=""
        >
          <Grain />
          <span className="fold-toggle-content">{children}</span>
        </span>
        <span
          ref={backRef}
          className="fold-toggle-face fold-toggle-back"
          data-variant={variant}
          data-fold-paper=""
        >
          <Grain />
          <span className="fold-toggle-content">{children}</span>
        </span>
      </span>
    </button>
  );
}
