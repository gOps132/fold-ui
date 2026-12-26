"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { claimEscape, useOverlayTop, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { Leaves, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

export type FoldSelectOption = {
  value: string;
  label: string;
  /** A short second fact, shown at the end of the row. */
  detail?: string;
  /** A small picture shown before the label. It is decoration: the label has to say it all. */
  art?: React.ReactNode;
};

export type FoldSelectProps = {
  /** Names the control and is shown above it. */
  label: string;
  /** Keeps the label as the accessible name without showing it. */
  hideLabel?: boolean;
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
const ROW = 60;
const EDGE = 8;

/**
 * A listbox that unfolds from its button: the chosen row starts where the button
 * was, the other rows hang from it leaf by leaf above and below, and the open
 * list settles centred on that spot. With reduced motion, or with more rows than
 * the window holds, the list lies flat and fades in.
 */
export function FoldSelect({
  label,
  hideLabel,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = "Choose",
  name,
  disabled,
  grain,
  speed = 1,
  className,
}: FoldSelectProps) {
  const id = React.useId();
  const reduced = useReducedMotion();
  const [internal, setInternal] = React.useState(defaultValue);
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const [top, setTop] = React.useState(0);
  const [tall, setTall] = React.useState(false);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const list = React.useRef<HTMLDivElement>(null);
  const typed = React.useRef({ text: "", at: -Infinity });
  const current = value ?? internal;
  const chosen = options.findIndex((o) => o.value === current);
  const last = options.length - 1;
  useOverlayTop(id, open);
  /** The option the leaves hang around: the one chosen when the list was last opened. */
  const [around, setAround] = React.useState(() => Math.max(0, chosen));
  const base = Math.max(0, Math.min(around, last));
  const flat = reduced || tall;
  const anchor = React.useRef<HTMLDivElement>(null);
  const sheet = React.useRef<HTMLDivElement>(null);
  const up = React.useRef<(HTMLElement | null)[]>([]);
  const down = React.useRef<(HTMLElement | null)[]>([]);
  const shift = React.useRef(0);
  const fast = Math.max(0.25, Math.min(4, speed));
  const draw = (p: number) => {
    if (sheet.current) sheet.current.style.transform = flat || p < 0.001 ? "" : `translateY(${(p * shift.current).toFixed(2)}px)`;
    if (flat) return;
    unfold(up.current, base, p, "up");
    unfold(down.current, last - base, p);
  };
  const spring = useSpring(open ? 1 : 0, draw, { k: 110 * fast * fast, c: 19 * fast });

  /** The option a typed letter leads to. Letters typed quickly spell a longer start. */
  const search = ({ key: char, timeStamp: now }: React.KeyboardEvent, from: number) => {
    const text = (now - typed.current.at < 500 ? typed.current.text : "") + char.toLowerCase();
    typed.current = { text, at: now };
    // The same letter again steps through the options that start with it.
    const firstChar = text[0] ?? "";
    const repeat = [...text].every((c) => c === firstChar);
    const needle = repeat ? firstChar : text;
    const start = repeat ? from + 1 : Math.max(0, from);
    for (let n = 0; n < options.length; n++) {
      const i = (start + n) % options.length;
      const opt = options[i];
      if (opt && opt.label.toLowerCase().startsWith(needle)) return i;
    }
    return -1;
  };

  const show = (at = Math.max(0, chosen)) => {
    if (disabled || !options.length) return;
    setActive(at);
    setAround(Math.max(0, chosen));
    setTall(options.length * ROW > window.innerHeight - EDGE * 2);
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
    if (!open || !anchor.current || !list.current) return;
    const at = anchor.current.getBoundingClientRect().top;
    const height = Math.min(options.length * ROW + 2, window.innerHeight - EDGE * 2);
    const wanted = flat ? at - base * ROW : at - (last / 2) * ROW;
    const listTop = Math.max(EDGE, Math.min(wanted, window.innerHeight - EDGE - height));
    if (flat) setTop(listTop - at);
    else shift.current = listTop - (at - base * ROW);
    list.current.focus({ preventScroll: true });
  }, [open, flat, base, last, options.length]);

  // New leaves have to be folded as far as the spring already is.
  React.useLayoutEffect(() => draw(spring.get()));

  React.useEffect(() => {
    if (open && flat) document.getElementById(`${id}-option-${active}`)?.scrollIntoView?.({ block: "nearest" });
  }, [open, flat, active, id]);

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
    } else if (claimEscape(e)) {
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

  const face = (o: FoldSelectOption) => (
    <>
      {o.art && <span aria-hidden="true" className="relative grid shrink-0 place-items-center">{o.art}</span>}
      <span className="fold-select-name">{o.label}</span>
      {o.detail && <small>{o.detail}</small>}
    </>
  );

  const option = (i: number) => {
    const o = options[i];
    if (!o) return null;
    return (
      <div
        key={o.value}
        id={`${id}-option-${i}`}
        role="option"
        aria-selected={i === chosen}
        aria-posinset={i + 1}
        aria-setsize={options.length}
        data-active={i === active}
        className="fold-select-row"
        style={flat ? { height: ROW, opacity: open ? 1 : 0, transition: "opacity 180ms" } : undefined}
        onPointerMove={() => setActive(i)}
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => close(i)}
      >
        <Grain />
        {face(o)}
        {flat && i === chosen && <Check aria-hidden="true" className="relative h-4 w-4 shrink-0" />}
      </div>
    );
  };

  return (
    <div data-fold-component="select" data-state={open ? "open" : "closed"} className={cn("fold-select grid w-full gap-2", className)} style={foldVars(grain, fast)}>
      <span id={`${id}-label`} className={hideLabel ? "sr-only" : "text-sm font-medium"}>{label}</span>
      {name && <input type="hidden" name={name} value={current ?? ""} />}
      <div ref={anchor}>
        <div ref={sheet} className="relative">
          <button
            ref={trigger}
            type="button"
            disabled={disabled}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            aria-labelledby={`${id}-label ${id}-value`}
            className="fold-select-trigger"
            onClick={() => show()}
            onKeyDown={onTriggerKey}
          >
            {options[chosen]?.art && <span aria-hidden="true" className="grid shrink-0 place-items-center">{options[chosen].art}</span>}
            <span id={`${id}-value`} className="fold-select-name">{options[chosen]?.label ?? placeholder}</span>
            {options[chosen]?.detail && <small>{options[chosen].detail}</small>}
            <i aria-hidden="true" className="fold-menu-arrow" data-open={open} />
          </button>
          <div
            ref={list}
            id={`${id}-list`}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={`${id}-label`}
            aria-activedescendant={open ? `${id}-option-${active}` : undefined}
            aria-hidden={open ? undefined : true}
            inert={!open}
            data-open={open}
            className={cn("fold-select-list", flat ? "fold-select-flat fold-overlay-scroll" : "fold-select-leaves")}
            style={flat ? { top, maxHeight: `calc(100vh - ${EDGE * 2}px)`, visibility: open ? "visible" : "hidden", transition: open ? undefined : "visibility 0s linear 180ms" } : undefined}
            onBlur={() => setOpen(false)}
            onKeyDown={onListKey}
          >
            {flat ? (
              options.map((_, i) => option(i))
            ) : options.length ? (
              <>
                <Leaves key={`up-${base}`} at={up} dir="up" items={Array.from({ length: base }, (_, k) => option(base - 1 - k))} />
                <div role="none" className="fold-select-mid">{option(base)}</div>
                <Leaves key={`down-${base}`} at={down} items={Array.from({ length: last - base }, (_, k) => option(base + 1 + k))} />
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
