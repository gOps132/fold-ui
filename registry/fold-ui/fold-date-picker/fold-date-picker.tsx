"use client";

import * as React from "react";
import { Calendar, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { FoldCalendar } from "@/registry/fold-ui/fold-calendar/fold-calendar";
import {
  FoldPopover,
  FoldPopoverContent,
  FoldPopoverTrigger,
} from "@/registry/fold-ui/fold-popover/fold-popover";
import { foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

export interface FoldDatePickerProps {
  label: string;
  hideLabel?: boolean;
  value?: Date | null;
  defaultValue?: Date | null;
  onValueChange?: (date: Date | null) => void;
  min?: Date;
  max?: Date;
  today?: Date;
  locale?: string;
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  placeholder?: string;
  formatDate?: (date: Date) => string;
  name?: string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  clearable?: boolean;
  grain?: number;
  speed?: number;
  className?: string;
  ref?: React.Ref<HTMLButtonElement>;
}

function assignRef<T>(target: React.Ref<T> | undefined, node: T | null) {
  if (typeof target === "function") target(node);
  else if (target && typeof target === "object") {
    (target as React.MutableRefObject<T | null>).current = node;
  }
}

function toIsoDate(date: Date | null | undefined): string {
  if (!date) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function FoldDatePicker({
  label,
  hideLabel = false,
  value: controlledValue,
  defaultValue = null,
  onValueChange,
  min,
  max,
  today,
  locale = "en",
  weekStartsOn = 0,
  placeholder = "Pick a date",
  formatDate,
  name,
  hint,
  error,
  disabled = false,
  clearable = false,
  grain,
  speed,
  className,
  ref,
}: FoldDatePickerProps) {
  const id = React.useId();
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  const isControlled = controlledValue !== undefined;
  const [innerValue, setInnerValue] = React.useState<Date | null>(defaultValue);
  const selected = isControlled ? controlledValue : innerValue;
  const [open, setOpen] = React.useState(false);

  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  // Each opening is a fresh calendar, on the selected month and not the one last browsed.
  const [openings, setOpenings] = React.useState(0);

  const handleOpenChange = (next: boolean) => {
    if (disabled) return;
    if (next && !open) setOpenings((n) => n + 1);
    setOpen(next);
  };

  // The popover focuses its first control; a date picker starts on the day.
  React.useEffect(() => {
    if (open) contentRef.current?.querySelector<HTMLElement>('[role="grid"] [tabindex="0"]')?.focus();
  }, [open]);

  const formatted = React.useMemo(() => {
    if (!selected) return "";
    if (formatDate) return formatDate(selected);
    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(selected);
  }, [selected, formatDate, locale]);

  const handleSelect = React.useCallback(
    (day: Date) => {
      if (!isControlled) setInnerValue(day);
      onValueChange?.(day);
      setOpen(false);
      triggerRef.current?.focus();
    },
    [isControlled, onValueChange],
  );

  const handleClear = () => {
    if (disabled) return;
    if (!isControlled) setInnerValue(null);
    onValueChange?.(null);
    triggerRef.current?.focus();
  };

  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div
      data-fold-component="date-picker"
      data-slot="date-picker"
      data-state={open ? "open" : "closed"}
      data-disabled={disabled || undefined}
      style={foldVars(grain, speed)}
      className={cn("fold-date-picker", className)}
    >
      <span id={labelId} className={hideLabel ? "sr-only" : "fold-date-picker-label"}>
        {label}
      </span>
      {name && <input type="hidden" name={name} value={toIsoDate(selected)} />}

      <FoldPopover open={disabled ? false : open} onOpenChange={handleOpenChange} grain={grain} speed={speed}>
        <div className="fold-date-picker-field">
          {/* Spread, not a literal attribute: the shadcn CLI rewrites it to `render` in Base UI projects. */}
          <FoldPopoverTrigger {...{ asChild: true }}>
            <button
              ref={(node) => {
                triggerRef.current = node;
                assignRef(ref, node);
              }}
              type="button"
              disabled={disabled}
              data-slot="date-picker-trigger"
              aria-labelledby={labelId}
              aria-describedby={describedBy}
              data-invalid={error ? true : undefined}
              className="fold-date-picker-trigger"
            >
              <Calendar aria-hidden="true" className="fold-date-picker-icon h-4 w-4 shrink-0" />
              <span className={cn("fold-date-picker-value", !selected && "fold-date-picker-placeholder")}>
                {selected ? formatted : placeholder}
              </span>
            </button>
          </FoldPopoverTrigger>
          {clearable && selected && !disabled && (
            <button
              type="button"
              data-slot="date-picker-clear"
              aria-label="Clear date"
              className="fold-date-picker-clear"
              onClick={handleClear}
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </div>

        <FoldPopoverContent
          ref={contentRef}
          align="center"
          side="bottom"
          aria-label={`${label} calendar`}
          className="fold-date-picker-content"
        >
          <FoldCalendar
            key={openings}
            value={selected}
            onValueChange={handleSelect}
            min={min}
            max={max}
            today={today}
            locale={locale}
            weekStartsOn={weekStartsOn}
            grain={grain}
            speed={speed}
          />
        </FoldPopoverContent>
      </FoldPopover>

      {hint && (
        <p id={hintId} className="fold-date-picker-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="fold-date-picker-error">
          {error}
        </p>
      )}
    </div>
  );
}
