"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { useFoldMotion, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { clamp01 } from "@/registry/fold-ui/lib/fold-ui/paper";

export const REGEXP_ONLY_DIGITS = "^\\d+$";
export const REGEXP_ONLY_CHARS = "^[a-zA-Z]+$";
export const REGEXP_ONLY_DIGITS_AND_CHARS = "^[a-zA-Z0-9]+$";

interface OTPContextValue {
  value: string;
  maxLength: number;
  isFocused: boolean;
  selectionStart: number;
  selectionEnd: number;
  disabled: boolean;
  invalid: boolean;
  speed?: number;
}

const OTPContext = React.createContext<OTPContextValue | null>(null);

function useOTPContext() {
  const ctx = React.useContext(OTPContext);
  if (!ctx) {
    throw new Error("FoldInputOTPSlot must be used inside FoldInputOTP.");
  }
  return ctx;
}

export interface FoldInputOTPProps
  extends Omit<
    React.ComponentPropsWithRef<"input">,
    "value" | "defaultValue" | "onChange" | "maxLength" | "pattern"
  > {
  /** Number of characters in the one-time code. */
  maxLength: number;
  /** Controlled code string. */
  value?: string;
  /** Initial code string when uncontrolled. */
  defaultValue?: string;
  /** Called with the sanitized code string whenever it changes. */
  onChange?: (value: string) => void;
  /** Called when the code reaches maxLength, and again if a full code changes. */
  onComplete?: (value: string) => void;
  /** Character validation regex (string or RegExp), e.g. REGEXP_ONLY_DIGITS. */
  pattern?: string | RegExp;
  /** Classes on the outer wrapper around the slots. */
  containerClassName?: string;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
}

export type FoldInputOTPGroupProps = React.ComponentPropsWithRef<"div">;

export interface FoldInputOTPSlotProps extends React.ComponentPropsWithRef<"div"> {
  /** Zero-based slot index within the code. */
  index: number;
}

export type FoldInputOTPSeparatorProps = React.ComponentPropsWithRef<"div">;

function sanitize(raw: string, maxLength: number, pattern?: string | RegExp): string {
  let chars = [...raw];
  if (pattern) {
    const re = typeof pattern === "string" ? new RegExp(pattern) : pattern;
    chars = chars.filter((ch) => re.test(ch));
  }
  return chars.slice(0, maxLength).join("");
}

/**
 * One-time code input backed by a single native <input> for paste, autofill,
 * keyboard navigation, and form submission. Each filled slot folds over to its
 * stamped paper face on an interruptible spring.
 */
export function FoldInputOTP({
  maxLength,
  value: controlledValue,
  defaultValue = "",
  onChange,
  onComplete,
  pattern,
  disabled = false,
  containerClassName,
  className,
  style,
  grain,
  speed,
  children,
  autoComplete = "one-time-code",
  inputMode = "numeric",
  onFocus,
  onBlur,
  onSelect,
  onKeyUp,
  onClick,
  ref,
  ...props
}: FoldInputOTPProps) {
  const isControlled = controlledValue !== undefined;
  const [uncontrolled, setUncontrolled] = React.useState(() =>
    sanitize(defaultValue, maxLength, pattern),
  );
  const value = isControlled
    ? sanitize(controlledValue, maxLength, pattern)
    : uncontrolled;

  const [isFocused, setIsFocused] = React.useState(false);
  const [selection, setSelection] = React.useState<[number, number]>([
    value.length,
    value.length,
  ]);

  const inputRef = React.useRef<HTMLInputElement>(null);
  React.useImperativeHandle(ref, () => inputRef.current!, []);

  const syncSelection = React.useCallback(
    (el: HTMLInputElement | null, fallbackLen: number) => {
      if (!el) return;
      const start = el.selectionStart ?? fallbackLen;
      const end = el.selectionEnd ?? start;
      setSelection([start, end]);
    },
    [],
  );

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    const prev = value;
    const next = sanitize(event.target.value, maxLength, pattern);
    if (!isControlled) setUncontrolled(next);
    if (event.target.value !== next) {
      event.target.value = next;
    }
    const pos = Math.min(event.target.selectionStart ?? next.length, next.length);
    setSelection([pos, pos]);
    onChange?.(next);
    if (next.length === maxLength && next !== prev) {
      onComplete?.(next);
    }
  };

  const invalid =
    props["aria-invalid"] === true || props["aria-invalid"] === "true";

  const ctx = React.useMemo<OTPContextValue>(
    () => ({
      value,
      maxLength,
      isFocused,
      selectionStart: selection[0],
      selectionEnd: selection[1],
      disabled,
      invalid,
      speed,
    }),
    [value, maxLength, isFocused, selection, disabled, invalid, speed],
  );

  return (
    <OTPContext.Provider value={ctx}>
      <div
        data-slot="input-otp"
        data-fold-component="input-otp"
        data-disabled={disabled ? "true" : undefined}
        className={cn("fold-otp", containerClassName)}
        style={foldVars(grain, speed, style)}
      >
        <input
          ref={inputRef}
          type="text"
          data-slot="input-otp-input"
          className={cn("fold-otp-input", className)}
          value={value}
          maxLength={maxLength}
          autoComplete={autoComplete}
          inputMode={inputMode}
          disabled={disabled}
          spellCheck={false}
          onChange={handleInputChange}
          onFocus={(event) => {
            onFocus?.(event);
            setIsFocused(true);
            syncSelection(event.currentTarget, value.length);
          }}
          onBlur={(event) => {
            onBlur?.(event);
            setIsFocused(false);
          }}
          onSelect={(event) => {
            onSelect?.(event);
            syncSelection(event.currentTarget, value.length);
          }}
          onKeyUp={(event) => {
            onKeyUp?.(event);
            syncSelection(event.currentTarget, value.length);
          }}
          onClick={(event) => {
            onClick?.(event);
            syncSelection(event.currentTarget, value.length);
          }}
          {...props}
        />
        <div className="fold-otp-slots" aria-hidden="true">
          {children}
        </div>
      </div>
    </OTPContext.Provider>
  );
}

export function FoldInputOTPGroup({
  className,
  ref,
  ...props
}: FoldInputOTPGroupProps) {
  return (
    <div
      ref={ref}
      data-slot="input-otp-group"
      className={cn("fold-otp-group", className)}
      {...props}
    />
  );
}

export function FoldInputOTPSlot({
  index,
  className,
  ref,
  ...props
}: FoldInputOTPSlotProps) {
  const {
    value,
    maxLength,
    isFocused,
    selectionStart,
    selectionEnd,
    disabled,
    invalid,
    speed,
  } = useOTPContext();

  const char = value[index] ?? "";
  const filled = char.length > 0;
  const active =
    isFocused &&
    !disabled &&
    (selectionStart === selectionEnd
      ? Math.min(selectionStart, maxLength - 1) === index
      : index >= selectionStart && index < selectionEnd);

  const reduced = useReducedMotion();
  const slotRef = React.useRef<HTMLDivElement>(null);
  const leafRef = React.useRef<HTMLSpanElement>(null);
  const frontRef = React.useRef<HTMLSpanElement>(null);
  const backRef = React.useRef<HTMLSpanElement>(null);
  const backCharRef = React.useRef<HTMLSpanElement>(null);
  const filledRef = React.useRef(filled);

  React.useImperativeHandle(ref, () => slotRef.current!, []);

  const paint = React.useCallback((progress: number, isReduced: boolean) => {
    const leaf = leafRef.current;
    const front = frontRef.current;
    const back = backRef.current;
    if (!leaf || !front || !back) return;
    const p = clamp01(progress);
    if (isReduced) {
      leaf.style.transform = "";
      front.style.opacity = String(Number((1 - p).toFixed(3)));
      back.style.opacity = String(Number(p.toFixed(3)));
    } else {
      const deg = Number((p * 180).toFixed(2));
      leaf.style.transform = `rotateX(${deg}deg)`;
      front.style.opacity = "";
      back.style.opacity = "";
    }
  }, []);

  const handleSettle = React.useCallback((progress: number) => {
    if (progress === 0 && !filledRef.current && backCharRef.current) {
      backCharRef.current.textContent = "";
    }
  }, []);

  const motion = useFoldMotion({
    initial: filled ? 1 : 0,
    spring: { damping: 1, response: 0.26 },
    speed,
    elementRef: slotRef,
    onFrame: paint,
    onSettle: handleSettle,
  });

  const mounted = React.useRef(false);
  React.useLayoutEffect(() => {
    filledRef.current = filled;
    if (char && backCharRef.current) {
      backCharRef.current.textContent = char;
    }
    if (!mounted.current) {
      mounted.current = true;
      paint(filled ? 1 : 0, reduced);
      return;
    }
    paint(motion.get(), reduced);
    motion.to(filled ? 1 : 0);
  }, [char, filled, reduced, motion, paint]);

  return (
    <div
      ref={slotRef}
      data-slot="input-otp-slot"
      data-active={active ? "true" : undefined}
      data-filled={filled ? "true" : undefined}
      data-invalid={invalid ? "true" : undefined}
      className={cn("fold-otp-slot", className)}
      {...props}
    >
      <span
        ref={leafRef}
        className="fold-otp-leaf"
        data-reduced={reduced ? "true" : undefined}
      >
        <span ref={frontRef} className="fold-otp-face fold-otp-front" data-fold-paper="">
          <Grain />
        </span>
        <span ref={backRef} className="fold-otp-face fold-otp-back" data-fold-paper="">
          <Grain />
          <span ref={backCharRef} className="fold-otp-char" />
        </span>
      </span>
      {active ? <span className="fold-otp-caret" /> : null}
    </div>
  );
}

export function FoldInputOTPSeparator({
  className,
  children,
  ref,
  ...props
}: FoldInputOTPSeparatorProps) {
  return (
    <div
      ref={ref}
      role="separator"
      data-slot="input-otp-separator"
      className={cn("fold-otp-separator", className)}
      {...props}
    >
      {children ?? <span className="fold-otp-dash" aria-hidden="true" />}
    </div>
  );
}
