"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";
import { DEFAULT_THEME, STORAGE_KEY, THEMES, THEME_IDS, bookColours } from "@/lib/themes";

/** Runs before first paint so a saved theme never flashes the default. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(STORAGE_KEY)});if(t&&${JSON.stringify(THEME_IDS)}.indexOf(t)>-1)document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

const textilePreview = process.env.NODE_ENV === "development"
  ? `;{const v=new URLSearchParams(location.search).get('textile');if(v==='a'||v==='c')document.documentElement.dataset.textile=v}`
  : "";

/** An inline script React does not warn about: it only runs from the server HTML. */
export function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT + textilePreview }}
    />
  );
}

function subscribe(change: () => void) {
  const observer = new MutationObserver(change);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

type Id = (typeof THEMES)[number]["id"];

const read = () => (document.documentElement.getAttribute("data-theme") ?? DEFAULT_THEME) as Id;

function Swatches({ id, className }: { id: Id; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex shrink-0", className)}>
      {bookColours(id).map((c) => (
        <span key={c.hex} className="size-3 outline outline-1 -outline-offset-1 outline-rule" style={{ background: c.hex }} />
      ))}
    </span>
  );
}

function apply(next: Id) {
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
}

/**
 * Picks the Wada combination the whole page is printed in. The list is a
 * FoldDrawer that hinges open under the button. Arrows move, Enter or Space
 * chooses, Escape closes, and focus goes back to the button.
 */
type SwitchProps = { className?: string; inline?: boolean };

export function ThemeSwitch(props: SwitchProps) {
  return <PaletteDrawer key={usePathname()} {...props} />;
}

function PaletteDrawer({ className, inline }: SwitchProps) {
  const theme = React.useSyncExternalStore(subscribe, read, () => DEFAULT_THEME);
  const current = THEME_IDS.includes(theme) ? theme : DEFAULT_THEME;
  const [open, setOpen] = React.useState(false);
  const root = React.useRef<HTMLDivElement>(null);
  const button = React.useRef<HTMLButtonElement>(null);
  const list = React.useRef<HTMLDivElement>(null);
  const menuId = React.useId();

  const items = () => Array.from(list.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? []);

  const close = React.useCallback((restore: boolean) => {
    setOpen(false);
    if (restore) button.current?.focus();
  }, []);

  // Focus the chosen colours once the drawer has started to open: it is hidden
  // until its first frame.
  React.useEffect(() => {
    if (!open) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const all = items();
        const selected = all.find((el) => el.getAttribute("aria-checked") === "true") ?? all[0];
        selected?.focus({ preventScroll: true });
        if (selected && list.current) list.current.scrollTop = selected.offsetTop - list.current.clientHeight / 2;
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close(false);
    };
    const dismiss = () => close(false);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) dismiss();
    });
    if (button.current) observer.observe(button.current);
    document.addEventListener("pointerdown", away);
    window.addEventListener("hashchange", dismiss);
    window.addEventListener("pagehide", dismiss);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", away);
      window.removeEventListener("hashchange", dismiss);
      window.removeEventListener("pagehide", dismiss);
    };
  }, [open, close]);

  const keys = (event: React.KeyboardEvent) => {
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => {
      event.preventDefault();
      all[(i + all.length) % all.length]?.focus();
    };
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "ArrowDown") go(at + 1);
    else if (event.key === "ArrowUp") go(at - 1);
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(all.length - 1);
    else if (event.key === "Tab") close(false);
  };

  return (
    <div ref={root} className={className} onKeyDown={keys}>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Colours: ${THEMES.find((t) => t.id === current)?.name}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className="target press flex min-h-9 max-w-full cursor-pointer items-center gap-2 px-1 t-small text-ink-2 hover:text-ink"
      >
        <Swatches id={current} className="max-sm:[&>span]:size-2.5" />
        <span className="truncate max-sm:hidden lg:max-xl:hidden" aria-hidden="true">
          {THEMES.find((t) => t.id === current)?.name}
        </span>
        <Chevron up={open} />
      </button>
      <FoldDrawer
        id={menuId}
        open={open}
        className={inline ? "w-full" : "absolute right-[var(--gutter)] top-full z-50 mt-px w-[min(19rem,calc(100vw-2*var(--gutter)))] lg:right-0 lg:mt-[7px]"}
        flapClassName="palette-paper"
      >
        <div ref={list} role="menu" aria-label="Colour palettes" className="grid max-h-[calc(100dvh-5rem)] overflow-y-auto p-1">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="menuitemradio"
              aria-checked={t.id === current}
              tabIndex={-1}
              onClick={() => {
                apply(t.id);
                close(true);
              }}
              className="target flex min-h-11 items-center gap-3 px-3 py-2 text-left t-small text-ink hover:bg-stage aria-checked:bg-stage aria-checked:font-medium"
            >
              <Swatches id={t.id} className="w-18" />
              <span className="min-w-0 flex-1">
                {t.name}
              </span>
              <span aria-hidden="true" className={cn("size-1.5 bg-accent", t.id !== current && "invisible")} />
            </button>
          ))}
        </div>
      </FoldDrawer>
    </div>
  );
}

function Chevron({ up }: { up: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={cn("size-3.5 shrink-0 transition-transform duration-300 ease-[var(--ease-out)] motion-reduce:transition-none", up && "rotate-180")}
    >
      <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Credit both source plates for the selected palette. */
export function Combination({ className }: { className?: string }) {
  const theme = React.useSyncExternalStore(subscribe, read, () => DEFAULT_THEME);
  const palette = THEMES.find((t) => t.id === theme) ?? THEMES[0];
  return (
    <div className={`flex min-h-28 flex-col items-end justify-end gap-1 text-right ${className ?? ""}`}>
      <p className="t-small">Printed in</p>
      <div>
        <p className="t-text font-medium">{palette.name}</p>
        <p className="t-small mt-1">Wada {palette.id} + {palette.companion}</p>
      </div>
    </div>
  );
}
