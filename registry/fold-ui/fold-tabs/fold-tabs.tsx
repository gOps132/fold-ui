"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Crease, Sheet, type SheetTone } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { finish, foldSwap, snapshot } from "@/registry/fold-ui/lib/fold-ui/fold-swap";

export type FoldTabItem = {
  id: string;
  code?: string;
  label: string;
  /** Panel content. Omit on every item to render only the tablist and manage panels externally. */
  panel?: React.ReactNode;
  /** Panel element ID when panels are rendered outside FoldTabs. */
  panelId?: string;
};

export type FoldTabsProps = {
  /** Base ID for deterministic tab and panel ARIA IDs (`${id}-tab-${item.id}`, `${id}-panel-${item.id}`). */
  id?: string;
  label: string;
  items: readonly FoldTabItem[];
  /** Controlled active tab ID. */
  value?: string;
  /** Initial active tab ID in uncontrolled mode. */
  defaultValue?: string;
  /** Alias for `defaultValue`. */
  defaultTab?: string;
  onValueChange?: (id: string) => void;
  /** `"default"` turns the panel like a page of a book. `"leporello"` renders full-width book leaves with a folded spine and horizontal leaf turn. */
  variant?: "default" | "leporello";
  /** `"compact"` renders compact intrinsic-width folder tabs for toolbars and workspace headers. */
  size?: "default" | "compact";
  tone?: SheetTone;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Spring speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
};

/**
 * Paper index tabs over a page that turns like a book when another is chosen.
 * Inactive panels are `inert` and `aria-hidden`. Supports controlled and uncontrolled usage,
 * ArrowLeft/ArrowRight/Home/End keyboard navigation, panel-free mode, and unique ARIA IDs.
 */
export function FoldTabs({
  id,
  label,
  items,
  value: controlledValue,
  defaultValue,
  defaultTab,
  onValueChange,
  variant = "default",
  size = "default",
  tone = "surface",
  grain,
  speed,
  className,
}: FoldTabsProps) {
  const [internalValue, setInternalValue] = React.useState(
    defaultValue ?? defaultTab ?? items[0]?.id ?? "",
  );
  // Fall back to the first item when the requested value matches none (items that
  // arrive after mount, or removal of the active item). FoldTabItem has no
  // `disabled` flag, so the first item is the first enabled item.
  const requestedId = controlledValue ?? internalValue;
  const activeId = items.some((item) => item.id === requestedId)
    ? requestedId
    : (items[0]?.id ?? "");
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const generatedId = React.useId();
  const baseId = id ?? generatedId;
  const isLeporello = variant === "leporello";
  const isCompact = size === "compact";
  const hasPanels = items.some((item) => item.panel !== undefined);
  const scene = React.useRef<HTMLDivElement>(null);
  const pages = React.useRef<HTMLDivElement>(null);
  // The page as it was, held from the last render so it can turn away whoever changed the tab.
  const before = React.useRef<{ old: HTMLElement; id: string } | null>(null);

  const select = React.useCallback(
    (id: string) => {
      if (hasPanels && id !== activeId && scene.current && pages.current) {
        finish(scene.current);
        before.current = { old: snapshot(pages.current), id: activeId };
      }
      if (controlledValue === undefined) setInternalValue(id);
      onValueChange?.(id);
    },
    [activeId, controlledValue, hasPanels, onValueChange],
  );

  React.useLayoutEffect(() => {
    const was = before.current;
    const box = scene.current;
    if (!was || !box || was.id === activeId) return;
    before.current = null;
    if (typeof box.animate !== "function") return;
    const at = (id: string) => items.findIndex((item) => item.id === id);
    foldSwap(box, pages.current!, was.old, { kind: "book", from: at(activeId) > at(was.id) ? "right" : "left" }, 520 / (speed ?? 1));
  }, [activeId, items, speed]);
  React.useEffect(() => {
    const box = scene.current;
    return () => {
      if (box) finish(box);
    };
  }, []);

  const onTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (!items.length) return;
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + 1) % items.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    const nextItem = next >= 0 ? items[next] : undefined;
    if (nextItem) {
      e.preventDefault();
      select(nextItem.id);
      tabRefs.current[next]?.focus();
    }
  };

  return (
    <div
      data-fold-component="tabs"
      data-variant={variant}
      data-size={size}
      className={cn("min-w-0", className)}
    >
      <div
        role="tablist"
        aria-label={label}
        className={cn(
          isLeporello
            ? "grid grid-cols-2 gap-[var(--fold-seam)] sm:grid-cols-4"
            : "flex gap-1",
        )}
      >
        {items.map((item, idx) => {
          const selected = item.id === activeId;
          const controls = item.panelId ?? (hasPanels || id !== undefined ? `${baseId}-panel-${item.id}` : undefined);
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
              aria-controls={controls}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(item.id)}
              onKeyDown={(e) => onTabKeyDown(e, idx)}
              className={cn(
                "relative flex min-w-0 gap-2.5 transition-colors",
                isLeporello
                  ? cn(
                      "min-h-12 items-baseline justify-between px-4 py-3.5 text-left sm:px-6 sm:py-4",
                      selected
                        ? "bg-[var(--fold-block-ink)] text-[var(--fold-on-ink)]"
                        : "bg-[var(--fold-stage)] text-[var(--fold-ink)] hover:bg-[var(--fold-surface)]",
                    )
                  : cn(
                      // A folder tab with its corner turned down. The clip cuts the border there, so a line closes it.
                      isCompact
                        ? "min-h-11 shrink-0 cursor-pointer items-center justify-center border border-b-0 border-[var(--fold-ink)] px-4 [clip-path:polygon(0_0,calc(100%-0.65rem)_0,100%_0.65rem,100%_100%,0_100%)] after:pointer-events-none after:absolute after:-top-px after:left-[calc(100%+1px-0.65rem)] after:h-px after:w-[calc(0.65rem*1.4142)] after:origin-top-left after:rotate-45 after:bg-[var(--fold-ink)] after:content-[''] focus-visible:after:h-0.5 focus-visible:after:bg-[var(--fold-accent)] focus-visible:outline-2 focus-visible:-outline-offset-4! focus-visible:outline-[var(--fold-accent)]"
                        : "min-h-13 flex-1 cursor-pointer items-center justify-center border border-b-0 border-[var(--fold-ink)] px-3 [clip-path:polygon(0_0,calc(100%-0.9rem)_0,100%_0.9rem,100%_100%,0_100%)] after:pointer-events-none after:absolute after:-top-px after:left-[calc(100%+1px-0.9rem)] after:h-px after:w-[calc(0.9rem*1.4142)] after:origin-top-left after:rotate-45 after:bg-[var(--fold-ink)] after:content-[''] focus-visible:after:h-0.5 focus-visible:after:bg-[var(--fold-accent)] focus-visible:outline-2 focus-visible:-outline-offset-4! focus-visible:outline-[var(--fold-accent)]",
                      selected ? "bg-[var(--fold-ink)] text-[var(--fold-surface)]" : "bg-[rgb(var(--fold-shade)/0.08)] text-[var(--fold-ink)]",
                    ),
              )}
            >
              <span
                className={cn(
                  "break-words",
                  isCompact && !isLeporello
                    ? "text-sm font-medium"
                    : cn("text-base sm:text-lg", isLeporello ? "font-semibold" : "font-medium"),
                )}
              >
                {item.label}
              </span>
              {item.code && (
                <span
                  className={cn(
                    "shrink-0 text-sm",
                    selected ? (isLeporello ? "text-[var(--fold-block-3)]" : "text-[var(--fold-back)]") : "text-[var(--fold-ink-muted)]",
                  )}
                >
                  {item.code}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {hasPanels ? (
        isLeporello ? (
          <div className="mt-[var(--fold-seam)]">
            {items.map((item, idx) => {
              const selected = item.id === activeId;
              return (
                <Crease
                  key={item.id}
                  mode="hinge"
                  edge="top"
                  open={selected}
                  speed={speed}
                  spring={{ damping: 1, response: 0.34 }}
                  creaseOpacity={0.34}
                >
                  <div
                    id={item.panelId ?? `${baseId}-panel-${item.id}`}
                    role="tabpanel"
                    aria-labelledby={`${baseId}-tab-${item.id}`}
                    tabIndex={selected ? 0 : -1}
                  >
                    <div className="grid min-w-0 md:grid-cols-12">
                      <Sheet
                        tone="stage"
                        grain={grain}
                        speed={speed}
                        className="hidden border-r border-[var(--fold-rule)] p-6 md:col-span-3 md:flex md:flex-col md:justify-between"
                      >
                        <span className="text-sm text-[var(--sheet-muted)]">
                          Leaf {idx + 1} of {items.length}
                        </span>
                        <span
                          className="font-semibold leading-none tracking-[-0.04em] text-[var(--sheet-fg)]"
                          style={{ fontSize: "clamp(2.5rem, 4vw, 4.25rem)" }}
                        >
                          {item.code ?? `0${idx + 1}`}
                        </span>
                      </Sheet>
                      <Sheet
                        tone={tone}
                        grain={grain}
                        speed={speed}
                        className="min-w-0 break-words p-6 sm:p-10 md:col-span-9"
                      >
                        {item.panel}
                      </Sheet>
                    </div>
                  </div>
                </Crease>
              );
            })}
          </div>
        ) : (
          <div ref={scene} data-fold-swap="" className="relative">
            {/* Every page sits in the same place, so the tallest sets the height and nothing below moves. */}
            <div ref={pages} className="grid">
              {items.map((item) => {
                const selected = item.id === activeId;
                return (
                  <div
                    key={item.id}
                    id={item.panelId ?? `${baseId}-panel-${item.id}`}
                    role="tabpanel"
                    aria-labelledby={`${baseId}-tab-${item.id}`}
                    tabIndex={selected ? 0 : -1}
                    inert={!selected}
                    aria-hidden={selected ? undefined : true}
                    className={cn("min-w-0 [grid-area:1/1]", !selected && "invisible")}
                  >
                    <Sheet tone={tone} grain={grain} speed={speed} padded className="h-full break-words border border-[var(--fold-ink)]">
                      {item.panel}
                    </Sheet>
                  </div>
                );
              })}
            </div>
          </div>
        )
      ) : null}
    </div>
  );
}
