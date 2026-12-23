"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Crease, Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

export type FoldTabItem = {
  id: string;
  code?: string;
  label: string;
  panel: React.ReactNode;
};

export type FoldTabsProps = {
  label: string;
  items: readonly FoldTabItem[];
  /** Controlled active tab ID. */
  value?: string;
  /** Initial active tab ID in uncontrolled mode. */
  defaultValue?: string;
  /** Alias for `defaultValue`. */
  defaultTab?: string;
  onValueChange?: (id: string) => void;
  tone?: SheetTone;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
};

/**
 * Paper index tabs that unfold the selected panel while folding inactive panels
 * shut (`inert` + `aria-hidden`). Supports controlled and uncontrolled usage,
 * ArrowLeft/ArrowRight/Home/End keyboard navigation, and unique ARIA IDs.
 */
export function FoldTabs({
  label,
  items,
  value: controlledValue,
  defaultValue,
  defaultTab,
  onValueChange,
  tone = "surface",
  grain,
  speed,
  className,
}: FoldTabsProps) {
  const [internalValue, setInternalValue] = React.useState(
    defaultValue ?? defaultTab ?? items[0]?.id ?? "",
  );
  const activeId = controlledValue ?? internalValue;
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = React.useId();

  const select = React.useCallback(
    (id: string) => {
      if (controlledValue === undefined) setInternalValue(id);
      onValueChange?.(id);
    },
    [controlledValue, onValueChange],
  );

  const onTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (!items.length) return;
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + 1) % items.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      select(items[next].id);
      tabRefs.current[next]?.focus();
    }
  };

  return (
    <div data-fold-component="tabs" className={cn("min-w-0", className)}>
      <div
        role="tablist"
        aria-label={label}
        className="flex flex-wrap gap-[var(--fold-seam)] border-b-2 border-[var(--fold-rule-strong)]"
      >
        {items.map((item, idx) => {
          const selected = item.id === activeId;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`${baseId}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(item.id)}
              onKeyDown={(e) => onTabKeyDown(e, idx)}
              className={cn(
                "relative flex min-h-12 min-w-0 items-baseline gap-2.5 px-4 py-2.5 text-left transition-colors sm:px-5",
                selected
                  ? "bg-[var(--fold-block-ink)] text-[var(--fold-on-ink)]"
                  : "bg-[var(--fold-stage)] text-[var(--fold-ink)] hover:bg-[var(--fold-surface)]",
              )}
            >
              {item.code && (
                <span
                  className={cn(
                    "shrink-0 font-mono text-xs uppercase tracking-[0.04em]",
                    selected ? "text-[var(--fold-block-3)]" : "text-[var(--fold-ink-muted)]",
                  )}
                >
                  {item.code}
                </span>
              )}
              <span className="break-words text-sm font-semibold sm:text-base">{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-[var(--fold-seam)]">
        {items.map((item) => {
          const selected = item.id === activeId;
          return (
            <Crease
              key={item.id}
              mode="hinge"
              edge="top"
              open={selected}
              speed={speed}
              spring={{ damping: 1, response: 0.28 }}
              creaseOpacity={0.24}
            >
              <div
                id={`${baseId}-panel-${item.id}`}
                role="tabpanel"
                aria-labelledby={`${baseId}-tab-${item.id}`}
                tabIndex={selected ? 0 : -1}
              >
                <Sheet tone={tone} grain={grain} speed={speed} padded className="break-words">
                  {item.panel}
                </Sheet>
              </div>
            </Crease>
          );
        })}
      </div>
    </div>
  );
}
