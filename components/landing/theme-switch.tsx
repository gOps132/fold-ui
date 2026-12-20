"use client";

import * as React from "react";
import { DEFAULT_THEME, STORAGE_KEY, THEMES, THEME_IDS, bookColours } from "@/lib/themes";

/** Runs before first paint so a saved theme never flashes the default. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(STORAGE_KEY)});if(t&&${JSON.stringify(THEME_IDS)}.indexOf(t)>-1)document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

/** An inline script React does not warn about: it only runs from the server HTML. */
export function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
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

/** Picks the Wada combination the whole page is printed in. */
export function ThemeSwitch({ className }: { className?: string }) {
  const theme = React.useSyncExternalStore(subscribe, read, () => DEFAULT_THEME);
  const swatch = bookColours(THEME_IDS.includes(theme) ? theme : DEFAULT_THEME);

  const choose = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Private mode: the choice lasts for this page only.
    }
  };

  return (
    <label className={`relative flex items-center gap-2 t-small text-ink-2 ${className ?? ""}`}>
      <span aria-hidden="true" className="flex">
        {swatch.map((c) => (
          <span key={c.hex} className="size-2.5 outline outline-1 -outline-offset-1 outline-rule" style={{ background: c.hex }} />
        ))}
      </span>
      <span className="sr-only">Colours</span>
      <select
        value={theme}
        onChange={choose}
        className="target min-h-9 min-w-0 max-w-full cursor-pointer appearance-none truncate border-0 bg-transparent py-1 pr-1 text-ink-2 hover:text-ink"
      >
        {THEMES.map((t) => (
          <option key={t.id} value={t.id}>
            No. {t.id} {t.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The combination the page is printed in, named the way the book names it. */
export function Combination({ className }: { className?: string }) {
  const theme = React.useSyncExternalStore(subscribe, read, () => DEFAULT_THEME);
  const id = THEME_IDS.includes(theme) ? theme : DEFAULT_THEME;
  return (
    <div className={`flex flex-col justify-between gap-6 ${className ?? ""}`}>
      <p className="t-small">Printed in</p>
      <div>
        <p className="t-lead font-medium">Wada No. {id}</p>
        <p className="t-small mt-1">{bookColours(id).map((c) => c.name).join(", ")}</p>
      </div>
    </div>
  );
}
