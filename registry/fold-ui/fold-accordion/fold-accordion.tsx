"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { PleatBox } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";
import { Crease, Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

export type FoldAccordionItem = {
  id: string;
  code?: string;
  title: string;
  summary?: string;
  content?: React.ReactNode;
  /** The answer as panels that unfold on alternating creases. Used instead of `content`. */
  pleats?: readonly React.ReactNode[];
};

export type FoldAccordionProps = {
  items: readonly FoldAccordionItem[];
  /** Controlled open item IDs. */
  openIds?: readonly string[];
  /** Initial open item ID in uncontrolled mode. */
  defaultOpenId?: string;
  /** Initial open item IDs in uncontrolled mode (for `allowMultiple`). */
  defaultOpenIds?: readonly string[];
  onOpenIdsChange?: (ids: string[]) => void;
  allowMultiple?: boolean;
  /** `"timetable"` promotes `item.code` to display-scale tabular typography. */
  variant?: "default" | "timetable";
  tone?: SheetTone;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
};

/**
 * Ruled rows on one `<Sheet>` whose answers unfold from under the question. Supports controlled and
 * uncontrolled modes, ArrowUp/ArrowDown/Home/End keyboard navigation, unique
 * instance IDs, and dynamic content height changes while open.
 */
export function FoldAccordion({
  items,
  openIds: controlledOpenIds,
  defaultOpenId,
  defaultOpenIds,
  onOpenIdsChange,
  allowMultiple = false,
  variant = "default",
  tone = "surface",
  grain,
  speed,
  className,
}: FoldAccordionProps) {
  const [internalOpenIds, setInternalOpenIds] = React.useState<string[]>(() => {
    if (defaultOpenIds) return [...defaultOpenIds];
    return defaultOpenId ? [defaultOpenId] : [];
  });

  const openIds = controlledOpenIds ?? internalOpenIds;
  const triggerRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const baseId = React.useId();

  const toggle = (id: string) => {
    const exists = openIds.includes(id);
    const next = allowMultiple
      ? exists
        ? openIds.filter((item) => item !== id)
        : [...openIds, id]
      : exists
        ? []
        : [id];

    if (controlledOpenIds === undefined) {
      setInternalOpenIds(next);
    }
    onOpenIdsChange?.(next);
  };

  const onHeaderKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (!items.length) return;
    let next = -1;
    if (e.key === "ArrowDown") next = (idx + 1) % items.length;
    else if (e.key === "ArrowUp") next = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      triggerRefs.current[next]?.focus();
    }
  };

  const isTimetable = variant === "timetable";
  const ruled = !isTimetable && tone === "surface";

  return (
    <Sheet
      tone={tone}
      grain={grain}
      speed={speed}
      data-fold-component="accordion"
      data-variant={variant}
      className={cn(
        ruled
          ? "border-0 border-b border-[var(--fold-ink)] bg-transparent shadow-none [background-image:none]"
          : "divide-y divide-[var(--sheet-rule,var(--fold-rule))]",
        className,
      )}
    >
      {items.map((item, idx) => {
        const isOpen = openIds.includes(item.id);
        const headingId = `${baseId}-head-${item.id}`;
        const panelId = `${baseId}-panel-${item.id}`;
        return (
          <div
            key={item.id}
            data-state={isOpen ? "open" : "closed"}
          >
            <h3>
              <button
                ref={(el) => {
                  triggerRefs.current[idx] = el;
                }}
                id={headingId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
                onKeyDown={(e) => onHeaderKeyDown(e, idx)}
                className={cn(
                  "flex min-h-14 w-full items-center justify-between gap-4 text-left transition-colors hover:bg-[var(--fold-stage)]/60",
                  isTimetable ? "px-4 py-5 sm:px-8 sm:py-6" : "py-4",
                  ruled ? "relative z-[1] min-h-[4.5rem] border-t border-[var(--fold-ink)]" : !isTimetable && "px-5 sm:px-6",
                  ruled && isOpen && "[&_[data-title]]:text-[var(--fold-accent)] [&_[data-arrow]]:text-[var(--fold-accent)]",
                )}
              >
                <span
                  className={cn(
                    "flex min-w-0 items-baseline",
                    isTimetable ? "flex-wrap gap-x-6 gap-y-1 sm:flex-nowrap sm:items-center" : "gap-3",
                  )}
                >
                  {item.code && (
                    <span
                      className={cn(
                        "shrink-0 font-mono tabular-nums",
                        isTimetable
                          ? "font-semibold leading-none tracking-[-0.04em] text-[var(--fold-accent)]"
                          : "text-sm text-[var(--fold-accent)]",
                      )}
                      style={
                        isTimetable
                          ? { fontSize: "clamp(1.75rem, 1.15rem + 2.2vw, 3.25rem)" }
                          : undefined
                      }
                    >
                      {item.code}
                    </span>
                  )}
                  <span
                    data-title=""
                    className={cn(
                      "min-w-0 break-words text-[var(--sheet-fg,var(--fold-ink))]",
                      isTimetable ? "text-lg font-semibold sm:text-xl" : "text-[1.375rem] font-medium leading-snug",
                    )}
                  >
                    {item.title}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  {item.summary && (
                    <span className="hidden text-sm text-[var(--sheet-muted,var(--fold-ink-muted))] md:inline">
                      {item.summary}
                    </span>
                  )}
                  <span
                    aria-hidden="true"
                    data-arrow=""
                    className={cn(
                      "h-[0.7rem] w-[0.7rem] border-b-[1.5px] border-r-[1.5px] border-current text-[var(--sheet-fg,var(--fold-ink))] transition-[rotate,translate] duration-[260ms]",
                      isOpen ? "translate-y-[0.2rem] rotate-[225deg]" : "-translate-y-[0.2rem] rotate-45",
                    )}
                  />
                </span>
              </button>
            </h3>
            {item.pleats ? (
              <PleatBox
                open={isOpen}
                id={panelId}
                role="region"
                aria-labelledby={headingId}
                className="fold-accordion-pleats min-w-0 break-words text-[var(--sheet-fg,var(--fold-ink))]"
              >
                {[...item.pleats]}
              </PleatBox>
            ) : (
              <Crease
                mode="hinge"
                edge="top"
                open={isOpen}
                speed={speed}
                spring={{ damping: 1, response: 0.36 }}
                creaseOpacity={0.28}
              >
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={headingId}
                  className={cn(
                    "min-w-0 break-words text-base leading-relaxed text-[var(--sheet-fg,var(--fold-ink))]",
                    ruled ? "bg-[var(--fold-back)] px-6 py-5" : "border-t border-[var(--sheet-rule,var(--fold-rule))] bg-[var(--fold-stage)]/55",
                    isTimetable ? "px-4 py-5 sm:px-8 sm:py-6" : !ruled && "px-5 py-5 sm:px-6",
                  )}
                >
                  {item.content}
                </div>
              </Crease>
            )}
          </div>
        );
      })}
    </Sheet>
  );
}
