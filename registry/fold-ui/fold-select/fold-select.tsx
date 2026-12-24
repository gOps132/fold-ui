"use client";

import * as React from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { useOverlayTop, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";

export type FoldSelectOption = { value: string; label: string };

export type FoldSelectProps = {
  /** Names the control and is shown above it. */
  label: string;
  options: FoldSelectOption[];
  /** The chosen value in controlled use. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  /** Form field name. */
  name?: string;
  disabled?: boolean;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
};

/** Every row is this tall, so the chosen one can sit exactly over the button. */
const ROW = 44;
const EDGE = 8;

/**
 * A listbox that unfolds from its button: the chosen row lies where the button
 * was, and the other rows hinge away above and below it.
 */
export function FoldSelect({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = "Choose",
  name,
  disabled,
  grain,
  speed,
  className,
}: FoldSelectProps) {
  const id = React.useId();
  const reduced = useReducedMotion();
  const [internal, setInternal] = React.useState(defaultValue);
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const [top, setTop] = React.useState(0);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const list = React.useRef<HTMLUListElement>(null);
  const typed = React.useRef({ text: "", at: -Infinity });
  const current = value ?? internal;
  const chosen = options.findIndex((o) => o.value === current);
  const last = options.length - 1;
  useOverlayTop(id, open);

  /** The option a typed letter leads to. Letters typed quickly spell a longer start. */
  const search = ({ key: char, timeStamp: now }: React.KeyboardEvent, from: number) => {
    const text = (now - typed.current.at < 500 ? typed.current.text : "") + char.toLowerCase();
    typed.current = { text, at: now };
    // The same letter again steps through the options that start with it.
    const repeat = [...text].every((c) => c === text[0]);
    const needle = repeat ? text[0] : text;
    const start = repeat ? from + 1 : Math.max(0, from);
    for (let n = 0; n < options.length; n++) {
      const i = (start + n) % options.length;
      if (options[i].label.toLowerCase().startsWith(needle)) return i;
    }
    return -1;
  };

  const show = (at = Math.max(0, chosen)) => {
    if (disabled || !options.length) return;
    setActive(at);
    setOpen(true);
  };
  const close = (pick?: number) => {
    const option = pick === undefined ? undefined : options[pick];
    if (option && option.value !== current) {
      if (value === undefined) setInternal(option.value);
      onValueChange?.(option.value);
    }
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };

  React.useLayoutEffect(() => {
    if (!open || !trigger.current || !list.current) return;
    const at = trigger.current.getBoundingClientRect().top;
    const height = Math.min(options.length * ROW + 2, window.innerHeight - EDGE * 2);
    const wanted = at - Math.max(0, chosen) * ROW;
    setTop(Math.max(EDGE, Math.min(wanted, window.innerHeight - EDGE - height)) - at);
    list.current.focus({ preventScroll: true });
  }, [open, chosen, options.length]);

  React.useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);

  const isChar = (e: React.KeyboardEvent) => e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey;

  const onTriggerKey = (e: React.KeyboardEvent) => {
    const at = { ArrowDown: Math.max(0, chosen), ArrowUp: Math.max(0, chosen), Home: 0, End: last }[e.key];
    if (at !== undefined) {
      e.preventDefault();
      show(at);
    } else if (isChar(e)) {
      const found = search(e, chosen);
      if (found >= 0) show(found);
    }
  };

  const onListKey = (e: React.KeyboardEvent) => {
    const to = { ArrowDown: Math.min(active + 1, last), ArrowUp: Math.max(active - 1, 0), Home: 0, End: last }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      setActive(to);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      close(active);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      // Focus is back on the button before the browser moves on from it.
      close(active);
    } else if (isChar(e)) {
      const found = search(e, active);
      if (found >= 0) setActive(found);
    }
  };

  const row = (i: number): React.CSSProperties => {
    if (reduced) return { opacity: open ? 1 : 0, transition: "opacity 180ms" };
    const from = Math.max(0, chosen);
    const angle = i < from ? -90 : i > from ? 90 : 0;
    const time = "calc(280ms / var(--fold-speed, 1))";
    const delay = `calc(${open ? Math.min(Math.abs(i - from), 5) * 45 : 0}ms / var(--fold-speed, 1))`;
    return {
      transform: `rotateX(${open ? 0 : angle}deg)`,
      transformOrigin: i < from ? "50% 100%" : "50% 0%",
      opacity: open || i === from ? 1 : 0,
      transition: `transform ${time} cubic-bezier(.3,.1,.2,1) ${delay}, opacity ${time} linear ${delay}`,
    };
  };

  return (
    <div data-fold-component="select" data-state={open ? "open" : "closed"} className={cn("grid w-full gap-2", className)} style={foldVars(grain, speed)}>
      <span id={`${id}-label`} className="text-sm font-medium">{label}</span>
      {name && <input type="hidden" name={name} value={current ?? ""} />}
      <div className="relative">
        <button
          ref={trigger}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-labelledby={`${id}-label ${id}-value`}
          className="flex h-11 w-full items-center justify-between gap-3 border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] px-3 text-left shadow-[4px_4px_0_0_var(--fold-block-ink)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--fold-accent)] disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => show()}
          onKeyDown={onTriggerKey}
        >
          <span id={`${id}-value`} className="min-w-0 truncate">{options[chosen]?.label ?? placeholder}</span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
        </button>
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          tabIndex={-1}
          aria-labelledby={`${id}-label`}
          aria-activedescendant={open ? `${id}-option-${active}` : undefined}
          aria-hidden={open ? undefined : true}
          inert={!open}
          className="absolute inset-x-0 z-50 m-0 list-none overflow-y-auto overflow-x-hidden p-0 focus:outline-none"
          style={{
            top,
            maxHeight: `calc(100vh - ${EDGE * 2}px)`,
            perspective: 600,
            visibility: open ? "visible" : "hidden",
            transition: open ? undefined : `visibility 0s linear calc(${reduced ? "180ms" : "280ms / var(--fold-speed, 1)"})`,
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={onListKey}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-option-${i}`}
              role="option"
              aria-selected={i === chosen}
              className={cn(
                "relative flex cursor-pointer select-none items-center justify-between gap-3 border-x border-b border-[var(--fold-rule-strong)] px-3 [backface-visibility:hidden] first:border-t",
                i === active ? "bg-[var(--fold-ink)] text-[var(--fold-surface)]" : "bg-[var(--fold-surface)]",
              )}
              style={{ height: ROW, ...row(i) }}
              onPointerMove={() => setActive(i)}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => close(i)}
            >
              <Grain />
              <span className="relative min-w-0 truncate">{o.label}</span>
              {i === chosen && <Check aria-hidden="true" className="relative h-4 w-4 shrink-0" />}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
