"use client";

import * as React from "react";
import { MIXED, STORAGE_KEY, THEMES, bookColours } from "@/lib/themes";

const IDS = new Set(["mixed", ...THEMES.map((t) => t.id)]);

/** Runs before first paint so a saved theme never flashes the default. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(STORAGE_KEY)});if(t&&${JSON.stringify([...IDS])}.indexOf(t)>-1)document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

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

const read = () => document.documentElement.getAttribute("data-theme") ?? "mixed";

/** Picks the Wada combination for the whole page, or keeps each section's own. */
export function ThemeSwitch({ className }: { className?: string }) {
  const theme = React.useSyncExternalStore(subscribe, read, () => "mixed");
  const swatch = bookColours((theme === "mixed" ? MIXED.page : theme) as (typeof THEMES)[number]["id"]);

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
        className="target min-h-9 cursor-pointer appearance-none border-0 bg-transparent py-1 pr-1 text-ink-2 hover:text-ink"
      >
        <option value="mixed">Wada mix</option>
        {THEMES.map((t) => (
          <option key={t.id} value={t.id}>
            No. {t.id} {t.name}
          </option>
        ))}
      </select>
    </label>
  );
}
