"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Leaves, clamp, still, unfold, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { claimEscape, useLayerStyle, useOverlayTop, useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

export type FoldComboboxOption = {
  value: string;
  label: string;
  detail?: string;
  disabled?: boolean;
};

export interface FoldComboboxProps {
  label: string;
  hideLabel?: boolean;
  options: FoldComboboxOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
  name?: string;
  disabled?: boolean;
  clearable?: boolean;
  grain?: number;
  speed?: number;
  className?: string;
  ref?: React.Ref<HTMLInputElement>;
}

const subscribeNoop = () => () => {};
const useIsClient = () => React.useSyncExternalStore(subscribeNoop, () => true, () => false);

function assignRef<T>(target: React.Ref<T> | undefined, node: T | null) {
  if (typeof target === "function") target(node);
  else if (target && typeof target === "object") {
    (target as React.MutableRefObject<T | null>).current = node;
  }
}

function nextEnabledIndex(items: FoldComboboxOption[], from: number, delta: 1 | -1): number {
  if (!items.length) return -1;
  for (let step = 1; step <= items.length; step++) {
    const idx = (from + delta * step + items.length) % items.length;
    const item = items[idx];
    if (item && !item.disabled) return idx;
  }
  return -1;
}

function firstEnabledIndex(items: FoldComboboxOption[]): number {
  return items.findIndex((o) => !o.disabled);
}

function lastEnabledIndex(items: FoldComboboxOption[]): number {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item && !item.disabled) return i;
  }
  return -1;
}

export function FoldCombobox({
  label,
  hideLabel = false,
  options,
  value: controlledValue,
  defaultValue = "",
  onValueChange,
  placeholder = "Search...",
  emptyText = "No matches.",
  name,
  disabled = false,
  clearable = false,
  grain,
  speed = 1,
  className,
  ref,
}: FoldComboboxProps) {
  const id = React.useId();
  const labelId = `${id}-label`;
  const listId = `${id}-list`;
  const isClient = useIsClient();
  const reduced = useReducedMotion();

  const isControlled = controlledValue !== undefined;
  const [innerValue, setInnerValue] = React.useState(defaultValue);
  const current = isControlled ? controlledValue : innerValue;
  const selectedOption = React.useMemo(
    () => options.find((o) => o.value === current) ?? null,
    [options, current],
  );

  const [open, setOpen] = React.useState(false);
  const [isTyping, setIsTyping] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [activeValue, setActiveValue] = React.useState<string | null>(null);

  const isTop = useOverlayTop(id, open);
  const layerStyle = useLayerStyle(id, open);
  const fieldRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const leavesRef = React.useRef<(HTMLElement | null)[]>([]);
  const dirRef = React.useRef<"down" | "up">("down");

  const inputValue = isTyping ? draft : (selectedOption?.label ?? "");

  const filtered = React.useMemo(() => {
    if (!isTyping) return options;
    const needle = draft.trim().toLowerCase();
    if (!needle) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(needle) ||
        (o.detail ? o.detail.toLowerCase().includes(needle) : false),
    );
  }, [options, isTyping, draft]);

  const activeIndex = React.useMemo(() => {
    if (!filtered.length) return -1;
    if (activeValue !== null) {
      const idx = filtered.findIndex((o) => o.value === activeValue && !o.disabled);
      if (idx >= 0) return idx;
    }
    return firstEnabledIndex(filtered);
  }, [filtered, activeValue]);

  const flat = reduced || filtered.length > 8;
  const leafCount = Math.max(1, filtered.length);
  const fast = Math.max(0.25, Math.min(4, speed));

  const paint = React.useCallback(
    (p: number) => {
      const panel = panelRef.current;
      const clamped = clamp(p);
      if (flat || still()) {
        if (panel) {
          panel.style.visibility = open ? "visible" : "hidden";
          panel.style.opacity = open ? "1" : "0";
        }
        return;
      }
      if (panel) panel.style.opacity = "";
      unfold(leavesRef.current, leafCount, clamped, dirRef.current);
      if (panel) panel.style.visibility = clamped < 0.004 && !open ? "hidden" : "visible";
    },
    [flat, leafCount, open],
  );

  const spring = useSpring(open ? 1 : 0, paint, { k: 150 * fast * fast, c: 22 * fast });

  React.useLayoutEffect(() => {
    paint(spring.get());
  }, [paint, spring, filtered.length]);

  const place = React.useCallback(() => {
    const panel = panelRef.current;
    const field = fieldRef.current;
    if (!panel || !field) return;
    const rect = field.getBoundingClientRect();
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const pad = 8;
    const offset = 4;
    const width = Math.min(rect.width || 240, vw - pad * 2);
    const estHeight = Math.min(Math.max(filtered.length, 1) * 44, 300);

    const spaceBelow = vh - rect.bottom - offset - pad;
    const spaceAbove = rect.top - offset - pad;
    const side = spaceBelow < estHeight && spaceAbove > spaceBelow ? "top" : "bottom";
    dirRef.current = side === "top" ? "up" : "down";
    panel.dataset.side = side;
    panel.querySelectorAll<HTMLElement>(".fold-leaf").forEach((el) => {
      el.dataset.dir = dirRef.current;
    });

    const left = Math.max(pad, Math.min(vw - width - pad, rect.left));
    const top =
      side === "bottom"
        ? Math.min(vh - pad - 48, rect.bottom + offset)
        : Math.max(pad, rect.top - estHeight - offset);

    panel.style.width = `${Math.round(width)}px`;
    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(top)}px`;
  }, [filtered.length]);

  React.useLayoutEffect(() => {
    if (!open) return;
    place();
    const onReflow = () => place();
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);
    return () => {
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [open, place]);

  const commit = React.useCallback(
    (next: string) => {
      if (!isControlled) setInnerValue(next);
      onValueChange?.(next);
      setIsTyping(false);
      setDraft("");
      setOpen(false);
      inputRef.current?.focus();
    },
    [isControlled, onValueChange],
  );

  const dismiss = React.useCallback(() => {
    setIsTyping(false);
    setDraft("");
    setOpen(false);
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (fieldRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      dismiss();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open, dismiss]);

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        const initial = selectedOption && !selectedOption.disabled
          ? selectedOption.value
          : (filtered[firstEnabledIndex(filtered)]?.value ?? null);
        setActiveValue(initial);
      } else {
        const next = nextEnabledIndex(filtered, activeIndex < 0 ? -1 : activeIndex, 1);
        const nextOpt = next >= 0 ? filtered[next] : undefined;
        if (nextOpt) setActiveValue(nextOpt.value);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        const lastIdx = lastEnabledIndex(filtered);
        setActiveValue(lastIdx >= 0 ? (filtered[lastIdx]?.value ?? null) : null);
      } else {
        const prev = nextEnabledIndex(filtered, activeIndex < 0 ? 0 : activeIndex, -1);
        const prevOpt = prev >= 0 ? filtered[prev] : undefined;
        if (prevOpt) setActiveValue(prevOpt.value);
      }
      return;
    }
    if (e.key === "Home" && open) {
      e.preventDefault();
      const first = firstEnabledIndex(filtered);
      const firstOpt = first >= 0 ? filtered[first] : undefined;
      if (firstOpt) setActiveValue(firstOpt.value);
      return;
    }
    if (e.key === "End" && open) {
      e.preventDefault();
      const last = lastEnabledIndex(filtered);
      const lastOpt = last >= 0 ? filtered[last] : undefined;
      if (lastOpt) setActiveValue(lastOpt.value);
      return;
    }
    if (e.key === "Enter" && open) {
      e.preventDefault();
      const activeOpt = activeIndex >= 0 ? filtered[activeIndex] : undefined;
      if (activeOpt && !activeOpt.disabled) {
        commit(activeOpt.value);
      }
      return;
    }
    if (open && isTop() && claimEscape(e)) {
      e.stopPropagation();
      dismiss();
    }
  };

  const renderOption = (o: FoldComboboxOption, i: number) => {
    const isSelected = o.value === current;
    const isActive = i === activeIndex;
    return (
      <div
        key={o.value}
        id={`${id}-opt-${i}`}
        role="option"
        aria-selected={isSelected}
        aria-disabled={o.disabled || undefined}
        data-active={isActive || undefined}
        data-selected={isSelected || undefined}
        data-disabled={o.disabled || undefined}
        className="fold-sheet fold-combobox-option"
        onPointerMove={() => {
          if (!o.disabled) setActiveValue(o.value);
        }}
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => {
          if (!o.disabled) commit(o.value);
        }}
      >
        <span className="fold-combobox-option-label">{o.label}</span>
        {o.detail && <span className="fold-combobox-option-detail">{o.detail}</span>}
        {isSelected && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
      </div>
    );
  };

  const emptyNode = (
    <div key="empty" data-slot="combobox-empty" className="fold-sheet fold-combobox-empty">
      {emptyText}
    </div>
  );

  const listItems = filtered.length ? filtered.map(renderOption) : [emptyNode];
  const activeId = open && activeIndex >= 0 ? `${id}-opt-${activeIndex}` : undefined;

  const panel = isClient
    ? createPortal(
        <div
          ref={panelRef}
          data-slot="combobox-panel"
          data-state={open ? "open" : "closed"}
          data-side="bottom"
          inert={!open}
          style={foldVars(grain, fast, {
            ...layerStyle,
            visibility: open ? "visible" : "hidden",
            "--fold-leaves": String(leafCount),
          } as React.CSSProperties)}
          className={cn("fold-combobox-panel", flat && "fold-combobox-flat")}
        >
          <div
            id={listId}
            role="listbox"
            aria-labelledby={labelId}
            className={cn("fold-combobox-list", flat && "fold-overlay-scroll")}
          >
            {flat ? (
              listItems
            ) : (
              <Leaves
                key={`leaves-${filtered.length}`}
                at={leavesRef}
                dir="down"
                items={listItems}
              />
            )}
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <div
      data-fold-component="combobox"
      data-state={open ? "open" : "closed"}
      data-disabled={disabled || undefined}
      style={foldVars(grain, fast)}
      className={cn("fold-combobox", className)}
    >
      <label
        id={labelId}
        htmlFor={`${id}-input`}
        className={hideLabel ? "sr-only" : "fold-combobox-label"}
      >
        {label}
      </label>
      {name && <input type="hidden" name={name} value={current} />}
      <div ref={fieldRef} className="fold-combobox-field">
        <input
          ref={(node) => {
            inputRef.current = node;
            assignRef(ref, node);
          }}
          id={`${id}-input`}
          type="text"
          role="combobox"
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={inputValue}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-labelledby={labelId}
          className="fold-combobox-input"
          onClick={() => {
            if (disabled || open) return;
            setIsTyping(false);
            setDraft("");
            setActiveValue(selectedOption?.value ?? null);
            setOpen(true);
          }}
          onChange={(e) => {
            setIsTyping(true);
            setDraft(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            if (!disabled && !open) {
              setActiveValue(selectedOption?.value ?? null);
            }
          }}
          onKeyDown={onInputKeyDown}
        />
        {clearable && current && !disabled && (
          <button
            type="button"
            data-slot="combobox-clear"
            aria-label="Clear selection"
            className="fold-combobox-btn"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => commit("")}
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          data-slot="combobox-toggle"
          aria-label={open ? "Close options" : "Open options"}
          className="fold-combobox-btn"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            if (disabled) return;
            if (open) {
              dismiss();
            } else {
              setIsTyping(false);
              setDraft("");
              setActiveValue(selectedOption?.value ?? null);
              setOpen(true);
              inputRef.current?.focus();
            }
          }}
        >
          <ChevronDown
            aria-hidden="true"
            className={cn("fold-combobox-chevron h-4 w-4", open && "fold-combobox-chevron-open")}
          />
        </button>
      </div>
      {panel}
    </div>
  );
}
