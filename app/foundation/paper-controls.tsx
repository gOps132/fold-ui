"use client";

import * as React from "react";
import { Check, Moon, SlidersHorizontal, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { DEFAULT_THEME, STORAGE_KEY, THEMES, THEME_IDS, bookColours } from "@/lib/themes";
import { Crease, Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

type ThemeId = (typeof THEMES)[number]["id"];

function subscribeTheme(onStoreChange: () => void) {
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function readTheme(): ThemeId {
  const raw = document.documentElement.getAttribute("data-theme") ?? DEFAULT_THEME;
  return (THEME_IDS.includes(raw as ThemeId) ? raw : DEFAULT_THEME) as ThemeId;
}

function applyTheme(next: ThemeId) {
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Private browsing: keep the choice for the active page session only.
  }
}

function SwatchBar({ id }: { id: ThemeId }) {
  const colours = bookColours(id).slice(0, 4);
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 border border-[var(--fold-rule)]">
      {colours.map((c) => (
        <span key={c.hex} className="block h-3.5 w-2.5" style={{ backgroundColor: c.hex }} />
      ))}
    </span>
  );
}

export type PaperControlsProps = {
  grain: number;
  speed: number;
  onGrainChange: (next: number) => void;
  onSpeedChange: (next: number) => void;
};

/**
 * Single compact paper control living inside FoldNav. Restyles the entire page
 * live across all 7 Wada palettes (ground, nav, blocks, reverse faces), light
 * and dark mode, paper grain (--fold-grain), and spring speed (--fold-speed).
 */
export function PaperControls({
  grain,
  speed,
  onGrainChange,
  onSpeedChange,
}: PaperControlsProps) {
  const themeId = React.useSyncExternalStore(subscribeTheme, readTheme, () => DEFAULT_THEME);
  const [dark, setDark] = React.useState(false);
  const [open, setOpen] = React.useState(false);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const panelId = React.useId();

  React.useEffect(() => {
    const sync = () => {
      setDark(
        document.documentElement.classList.contains("dark") ||
          document.documentElement.dataset.colorMode === "dark",
      );
    };
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-color-mode"],
    });
    return () => mo.disconnect();
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const toggleDark = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.dataset.colorMode = next ? "dark" : "light";
    setDark(next);
  };

  const activeTheme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Paper controls (${activeTheme.name})`}
        data-testid="paper-controls-trigger"
        onClick={() => setOpen((v) => !v)}
        className="press inline-flex min-h-11 items-center gap-2 border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-2.5 text-xs font-medium text-[var(--fold-ink)] hover:border-[var(--fold-rule-strong)] sm:min-h-10 sm:px-3"
      >
        <SwatchBar id={themeId} />
        <span className="hidden sm:inline">Paper</span>
        <SlidersHorizontal className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
      </button>

      <div
        id={panelId}
        className="absolute right-0 top-[calc(100%+4px)] z-50 w-[min(21rem,calc(100vw-1.5rem))]"
      >
        <Crease
          mode="hinge"
          edge="top"
          open={open}
          speed={speed}
          spring={{ damping: 1, response: 0.28 }}
          creaseOpacity={0.28}
        >
          <Sheet
            tone="surface"
            className="fold-overlay-scroll max-h-[min(32rem,75svh)] overflow-y-auto border border-[var(--fold-rule-strong)] p-4"
            data-testid="paper-controls-panel"
          >
            <div className="flex items-center justify-between gap-2 pb-3">
              <p className="font-mono text-[0.7rem] uppercase tracking-[0.06em] text-[var(--sheet-muted)]">
                Wada palettes
              </p>
              <button
                type="button"
                onClick={toggleDark}
                aria-pressed={dark}
                data-testid="color-mode-toggle"
                className="press inline-flex min-h-9 items-center gap-1.5 border border-[var(--fold-rule)] bg-[var(--fold-stage)] px-2.5 text-xs font-medium text-[var(--fold-ink)] hover:border-[var(--fold-rule-strong)]"
              >
                {dark ? (
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{dark ? "Light paper" : "Dark paper"}</span>
              </button>
            </div>

            <div role="radiogroup" aria-label="Wada colour palette" className="grid gap-1">
              {THEMES.map((t) => {
                const selected = t.id === themeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    data-palette-id={t.id}
                    onClick={() => applyTheme(t.id)}
                    className={cn(
                      "flex min-h-10 w-full items-center justify-between gap-2 border px-2.5 text-left text-xs transition-colors",
                      selected
                        ? "border-[var(--fold-rule-strong)] bg-[var(--fold-stage)] font-semibold text-[var(--fold-ink)]"
                        : "border-transparent text-[var(--fold-ink)] hover:border-[var(--fold-rule)] hover:bg-[var(--fold-stage)]/60",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <SwatchBar id={t.id} />
                      <span className="truncate">{t.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 font-mono text-[0.68rem] text-[var(--sheet-muted)]">
                      <span>
                        {t.id}+{t.companion}
                      </span>
                      {selected && <Check className="h-3.5 w-3.5 text-[var(--fold-accent)]" aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="fold-seam mt-4 grid gap-3 pt-4">
              <label className="grid gap-1 text-xs">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[0.72rem] text-[var(--sheet-muted)]">
                    --fold-grain
                  </span>
                  <span className="font-mono text-[0.72rem] font-medium text-[var(--fold-ink)]">
                    {grain.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={grain}
                  aria-label="Paper grain opacity"
                  onChange={(e) => onGrainChange(Number(e.target.value))}
                  className="h-6 w-full accent-[var(--fold-accent)]"
                />
              </label>

              <label className="grid gap-1 text-xs">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[0.72rem] text-[var(--sheet-muted)]">
                    --fold-speed
                  </span>
                  <span className="font-mono text-[0.72rem] font-medium text-[var(--fold-ink)]">
                    {speed.toFixed(2)}x
                  </span>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.25}
                  value={speed}
                  aria-label="Fold spring speed"
                  onChange={(e) => onSpeedChange(Number(e.target.value))}
                  className="h-6 w-full accent-[var(--fold-accent)]"
                />
              </label>
            </div>
          </Sheet>
        </Crease>
      </div>
    </div>
  );
}
