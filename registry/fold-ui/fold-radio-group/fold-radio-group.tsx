"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

type RadioGroupContextValue = {
  name: string;
  value: string | undefined;
  disabled: boolean;
  required: boolean;
  select: (next: string) => void;
};

const RadioGroupContext = React.createContext<RadioGroupContextValue | null>(null);

export interface FoldRadioGroupProps extends Omit<React.ComponentPropsWithRef<"div">, "defaultValue"> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  orientation?: "vertical" | "horizontal";
  grain?: number;
  speed?: number;
}

export function FoldRadioGroup({
  value: controlledValue,
  defaultValue,
  onValueChange,
  name: nameProp,
  disabled = false,
  required = false,
  orientation = "vertical",
  grain,
  speed,
  className,
  style,
  onKeyDown,
  ref,
  children,
  ...rest
}: FoldRadioGroupProps) {
  const autoName = React.useId();
  const name = nameProp ?? autoName;
  const isControlled = controlledValue !== undefined;
  const [innerValue, setInnerValue] = React.useState<string | undefined>(defaultValue);
  const current = isControlled ? controlledValue : innerValue;
  const groupRef = React.useRef<HTMLDivElement>(null);

  const select = React.useCallback(
    (next: string) => {
      if (disabled) return;
      if (!isControlled) setInnerValue(next);
      onValueChange?.(next);
    },
    [disabled, isControlled, onValueChange],
  );

  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      groupRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || disabled) return;
    const delta =
      e.key === "ArrowDown" || e.key === "ArrowRight"
        ? 1
        : e.key === "ArrowUp" || e.key === "ArrowLeft"
          ? -1
          : 0;
    if (!delta) return;
    const root = groupRef.current;
    if (!root) return;
    const radios = Array.from(
      root.querySelectorAll<HTMLInputElement>('input[type="radio"]:not(:disabled)'),
    );
    if (!radios.length) return;
    const idx = radios.indexOf(document.activeElement as HTMLInputElement);
    if (idx < 0) return;
    e.preventDefault();
    const next = radios[(idx + delta + radios.length) % radios.length];
    if (!next) return;
    next.focus();
    select(next.value);
  };

  return (
    <RadioGroupContext.Provider value={{ name, value: current, disabled, required, select }}>
      <div
        ref={setRef}
        role="radiogroup"
        aria-orientation={orientation}
        aria-disabled={disabled || undefined}
        data-slot="radio-group"
        data-orientation={orientation}
        style={foldVars(grain, speed, style)}
        className={cn("fold-radio-group", className)}
        onKeyDown={handleKeyDown}
        {...rest}
      >
        {children}
      </div>
    </RadioGroupContext.Provider>
  );
}

export interface FoldRadioGroupItemProps
  extends Omit<React.ComponentPropsWithRef<"input">, "type" | "checked" | "defaultChecked" | "value"> {
  value: string;
  label?: React.ReactNode;
  detail?: React.ReactNode;
}

export function FoldRadioGroupItem({
  value,
  label,
  detail,
  disabled: itemDisabled = false,
  id: idProp,
  className,
  onChange,
  ref,
  ...rest
}: FoldRadioGroupItemProps) {
  const ctx = React.useContext(RadioGroupContext);
  const autoId = React.useId();
  const id = idProp ?? autoId;
  const reduced = useReducedMotion();

  const checked = ctx ? ctx.value === value : false;
  const disabled = Boolean(ctx?.disabled || itemDisabled);

  const flapRef = React.useRef<HTMLSpanElement>(null);
  useSpring(
    checked ? 1 : 0,
    (p) => {
      const el = flapRef.current;
      if (!el) return;
      if (still()) {
        el.style.transform = "";
        return;
      }
      const a = clamp(p) * 180;
      el.style.transform = a > 0.1 ? `rotateY(-${a.toFixed(2)}deg)` : "";
    },
    { k: 220, c: 25 },
  );

  const inputEl = (
    <input
      ref={ref}
      id={id}
      type="radio"
      name={ctx?.name}
      value={value}
      checked={checked}
      disabled={disabled}
      required={ctx?.required}
      className="fold-radio-input"
      onChange={(e) => {
        if (disabled) return;
        ctx?.select(value);
        onChange?.(e);
      }}
      {...rest}
    />
  );

  const boxVisual = (
    <span className="fold-radio-stage" aria-hidden="true">
      <span
        ref={flapRef}
        data-fold-paper=""
        data-checked={checked ? "true" : "false"}
        className={cn(
          "fold-radio-flap",
          reduced && "transition-[opacity] duration-[180ms]",
        )}
      >
        <i className="fold-radio-front" />
        <i className="fold-radio-back">
          <i className="fold-radio-mark" />
        </i>
      </span>
    </span>
  );

  if (label !== undefined) {
    return (
      <label
        htmlFor={id}
        data-slot="radio-group-item"
        data-checked={checked ? "true" : "false"}
        data-disabled={disabled ? "true" : undefined}
        className={cn("fold-radio-row", className)}
      >
        <span className="fold-radio-hit">
          {inputEl}
          {boxVisual}
        </span>
        <span className="fold-radio-copy">
          <span className="fold-radio-label">{label}</span>
          {detail ? <small className="fold-radio-detail">{detail}</small> : null}
        </span>
      </label>
    );
  }

  return (
    <span
      data-slot="radio-group-item"
      data-checked={checked ? "true" : "false"}
      data-disabled={disabled ? "true" : undefined}
      className={cn("fold-radio-hit", className)}
    >
      {inputEl}
      {boxVisual}
    </span>
  );
}
