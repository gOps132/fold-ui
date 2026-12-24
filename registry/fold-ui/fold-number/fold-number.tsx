"use client";

import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { FoldPages, foldVars } from "@/registry/fold-ui/lib/fold-ui/fold-piece";

export type FoldNumberProps = {
  /** Names the field and its two buttons. */
  label: string;
  /** The number in controlled use. */
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Form field name. */
  name?: string;
  disabled?: boolean;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
};

const decimals = (n: number) => String(n).split(".")[1]?.length ?? 0;

const BUTTON =
  "flex w-11 shrink-0 items-center justify-center bg-[var(--fold-surface)] hover:bg-[var(--fold-stage)] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--fold-accent)]";

/** A native number field between two buttons. A new number folds over the old one. */
export function FoldNumber({
  label,
  value,
  defaultValue = 0,
  onValueChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  name,
  disabled,
  grain,
  speed,
  className,
}: FoldNumberProps) {
  const [internal, setInternal] = React.useState(() => Math.min(max, Math.max(min, defaultValue)));
  const [draft, setDraft] = React.useState<string | null>(null);
  const current = value ?? internal;

  const set = (next: number) => {
    const places = Math.max(decimals(step), decimals(next === min || next === max ? next : current));
    const clamped = Math.min(max, Math.max(min, Number(next.toFixed(places))));
    setDraft(null);
    if (clamped === current) return;
    if (value === undefined) setInternal(clamped);
    onValueChange?.(clamped);
  };
  const commit = () => {
    if (draft === null) return;
    const typed = Number(draft);
    if (draft.trim() === "" || Number.isNaN(typed)) setDraft(null);
    else set(typed);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") return commit();
    const to: Record<string, number> = {
      ArrowUp: current + step,
      ArrowDown: current - step,
      PageUp: current + step * 10,
      PageDown: current - step * 10,
      Home: min,
      End: max,
    };
    const next = to[e.key];
    if (next === undefined || !Number.isFinite(next)) return;
    e.preventDefault();
    set(next);
  };

  const input = (shown: string, live: boolean) =>
    live ? (
      <input
        type="number"
        inputMode="decimal"
        name={name}
        aria-label={label}
        disabled={disabled}
        min={Number.isFinite(min) ? min : undefined}
        max={Number.isFinite(max) ? max : undefined}
        step={step}
        value={shown}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        className="h-full w-full bg-transparent text-center text-xl tabular-nums [appearance:textfield] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--fold-accent)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
    ) : (
      <span className="flex h-full w-full items-center justify-center text-xl tabular-nums">{shown}</span>
    );

  return (
    <div
      data-fold-component="number"
      className={cn("inline-flex h-12 items-stretch border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] shadow-[4px_4px_0_0_var(--fold-block-ink)]", disabled && "opacity-50", className)}
      style={foldVars(grain, speed)}
    >
      <button type="button" className={cn(BUTTON, "border-r border-[var(--fold-rule-strong)]")} aria-label={`Decrease ${label}`} disabled={disabled || current <= min} onClick={() => set(current - step)}>
        <Minus aria-hidden="true" className="h-4 w-4" />
      </button>
      <FoldPages
        className="w-20 [&>div]:h-full"
        page={current}
        render={(page, live) => input(live ? (draft ?? String(page)) : String(page), live)}
      />
      <button type="button" className={cn(BUTTON, "border-l border-[var(--fold-rule-strong)]")} aria-label={`Increase ${label}`} disabled={disabled || current >= max} onClick={() => set(current + step)}>
        <Plus aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}
