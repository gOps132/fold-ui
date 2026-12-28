"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { clamp, still, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

type ToggleGroupContextValue = {
  isPressed: (value: string) => boolean;
  toggle: (value: string) => void;
  disabled: boolean;
  variant: "default" | "outline";
  size: "default" | "sm" | "lg";
  tabStop: string | null;
  setTabStop: (value: string) => void;
};

const ToggleGroupContext = React.createContext<ToggleGroupContextValue | null>(null);

interface FoldToggleGroupBaseProps extends Omit<React.ComponentPropsWithRef<"div">, "defaultValue"> {
  variant?: "default" | "outline";
  size?: "default" | "sm" | "lg";
  orientation?: "horizontal" | "vertical";
  disabled?: boolean;
  loop?: boolean;
  name?: string;
  grain?: number;
  speed?: number;
}

export interface FoldToggleGroupSingleProps extends FoldToggleGroupBaseProps {
  type: "single";
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}

export interface FoldToggleGroupMultipleProps extends FoldToggleGroupBaseProps {
  type: "multiple";
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
}

export type FoldToggleGroupProps = FoldToggleGroupSingleProps | FoldToggleGroupMultipleProps;

export function FoldToggleGroup(props: FoldToggleGroupProps) {
  const {
    type,
    variant = "default",
    size = "default",
    orientation = "horizontal",
    disabled = false,
    loop = true,
    name,
    grain,
    speed,
    className,
    style,
    onKeyDown,
    ref,
    children,
  } = props;

  const isControlled = props.value !== undefined;
  const [innerSingle, setInnerSingle] = React.useState<string>(
    type === "single" ? (props.defaultValue ?? "") : "",
  );
  const [innerMultiple, setInnerMultiple] = React.useState<string[]>(
    type === "multiple" ? (props.defaultValue ?? []) : [],
  );

  const activeList = React.useMemo<string[]>(() => {
    if (type === "single") {
      const val = isControlled ? (props.value as string) : innerSingle;
      return val ? [val] : [];
    }
    return isControlled ? (props.value as string[]) : innerMultiple;
  }, [type, isControlled, props.value, innerSingle, innerMultiple]);

  const [tabStop, setTabStop] = React.useState<string | null>(activeList[0] ?? null);
  const groupRef = React.useRef<HTMLDivElement>(null);

  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      groupRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  const isPressed = React.useCallback(
    (val: string) => activeList.includes(val),
    [activeList],
  );

  const toggle = React.useCallback(
    (val: string) => {
      if (disabled) return;
      if (type === "single") {
        const current = isControlled ? (props.value as string) : innerSingle;
        const next = current === val ? "" : val;
        if (!isControlled) setInnerSingle(next);
        (props as FoldToggleGroupSingleProps).onValueChange?.(next);
      } else {
        const current = isControlled ? (props.value as string[]) : innerMultiple;
        const next = current.includes(val) ? current.filter((v) => v !== val) : [...current, val];
        if (!isControlled) setInnerMultiple(next);
        (props as FoldToggleGroupMultipleProps).onValueChange?.(next);
      }
      setTabStop(val);
    },
    [disabled, type, isControlled, props, innerSingle, innerMultiple],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || disabled) return;
    const root = groupRef.current;
    if (!root) return;
    const buttons = Array.from(
      root.querySelectorAll<HTMLButtonElement>('button[data-slot="toggle-group-item"]:not(:disabled)'),
    );
    if (!buttons.length) return;
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (idx < 0) return;

    let nextIdx = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIdx = idx + 1 >= buttons.length ? (loop ? 0 : idx) : idx + 1;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIdx = idx - 1 < 0 ? (loop ? buttons.length - 1 : idx) : idx - 1;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = buttons.length - 1;
    }
    if (nextIdx < 0) return;
    e.preventDefault();
    const target = buttons[nextIdx];
    if (!target) return;
    const nextVal = target.getAttribute("data-value");
    if (nextVal) setTabStop(nextVal);
    target.focus();
  };

  // Strip component-specific props before spreading onto div
  const divProps = { ...props } as Record<string, unknown>;
  for (const k of [
    "type",
    "value",
    "defaultValue",
    "onValueChange",
    "variant",
    "size",
    "orientation",
    "disabled",
    "loop",
    "name",
    "grain",
    "speed",
    "className",
    "style",
    "onKeyDown",
    "ref",
    "children",
  ]) {
    delete divProps[k];
  }

  return (
    <ToggleGroupContext.Provider
      value={{ isPressed, toggle, disabled, variant, size, tabStop, setTabStop }}
    >
      <div
        ref={setRef}
        role="group"
        aria-disabled={disabled || undefined}
        data-slot="toggle-group"
        data-orientation={orientation}
        data-variant={variant}
        data-size={size}
        style={foldVars(grain, speed, style)}
        className={cn("fold-toggle-group", className)}
        onKeyDown={handleKeyDown}
        {...(divProps as React.HTMLAttributes<HTMLDivElement>)}
      >
        {children}
        {name
          ? activeList.map((val) => (
              <input key={val} type="hidden" name={name} value={val} />
            ))
          : null}
      </div>
    </ToggleGroupContext.Provider>
  );
}

export interface FoldToggleGroupItemProps extends React.ComponentPropsWithRef<"button"> {
  value: string;
}

export function FoldToggleGroupItem({
  value,
  disabled: itemDisabled = false,
  className,
  onClick,
  onFocus,
  children,
  ref,
  ...rest
}: FoldToggleGroupItemProps) {
  const ctx = React.useContext(ToggleGroupContext);
  const reduced = useReducedMotion();
  const pressed = ctx ? ctx.isPressed(value) : false;
  const disabled = Boolean(ctx?.disabled || itemDisabled);

  const flapRef = React.useRef<HTMLSpanElement>(null);
  useSpring(
    pressed ? 1 : 0,
    (p) => {
      const el = flapRef.current;
      if (!el) return;
      if (still()) {
        el.style.transform = "";
        return;
      }
      const a = clamp(p) * 180;
      el.style.transform = a > 0.1 ? `rotateX(-${a.toFixed(2)}deg)` : "";
    },
    { k: 220, c: 25 },
  );

  const isTabStop = !ctx || ctx.tabStop === null || ctx.tabStop === value;

  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      aria-pressed={pressed}
      tabIndex={disabled ? -1 : isTabStop ? 0 : -1}
      data-slot="toggle-group-item"
      data-value={value}
      data-state={pressed ? "on" : "off"}
      className={cn("fold-toggle-item", className)}
      onClick={(e) => {
        if (!disabled) ctx?.toggle(value);
        onClick?.(e);
      }}
      onFocus={(e) => {
        if (!disabled) ctx?.setTabStop(value);
        onFocus?.(e);
      }}
      {...rest}
    >
      <span className="fold-toggle-stage" aria-hidden="true">
        <span
          ref={flapRef}
          data-fold-paper=""
          data-state={pressed ? "on" : "off"}
          className={cn(
            "fold-toggle-flap",
            reduced && "transition-[opacity] duration-[180ms]",
          )}
        >
          <i className="fold-toggle-front" />
          <i className="fold-toggle-back" />
        </span>
      </span>
      <span className="fold-toggle-label">{children}</span>
    </button>
  );
}
