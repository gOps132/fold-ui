"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export const SECTIONS = [
  { id: "components", label: "Components" },
  { id: "origami-text", label: "Origami text" },
  { id: "fold-synth", label: "Fold Synth" },
  { id: "install", label: "Install" },
] as const;

/** Sticky header that marks the section you are reading. */
export function Header() {
  const [current, setCurrent] = React.useState<string | null>(null);
  const [scrolled, setScrolled] = React.useState(false);

  React.useEffect(() => {
    const seen = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) seen.set(entry.target.id, entry.isIntersecting);
        setCurrent(SECTIONS.find(({ id }) => seen.get(id))?.id ?? null);
      },
      // A thin band across the middle of the viewport decides which section is current.
      { rootMargin: "-40% 0px -55% 0px" },
    );
    for (const { id } of SECTIONS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b bg-paper transition-[border-color] duration-200",
        scrolled ? "border-rule" : "border-transparent",
      )}
    >
      <div className="wrap flex flex-wrap items-center gap-x-8 sm:flex-nowrap">
        <a href="#top" className="target -ml-1 flex min-h-12 items-center gap-2 px-1 font-semibold tracking-[-0.02em]">
          <Mark />
          fold-ui
        </a>
        <nav
          aria-label="Sections"
          className="no-scrollbar order-last -mx-[var(--gutter)] w-[calc(100%+2*var(--gutter))] overflow-x-auto px-[var(--gutter)] sm:order-none sm:mx-0 sm:w-auto sm:px-0"
        >
          <ul className="-ml-2 flex pb-2 sm:ml-0 sm:gap-2 sm:pb-0">
            {SECTIONS.map(({ id, label }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  aria-current={current === id ? "true" : undefined}
                  className="target flex min-h-9 items-center whitespace-nowrap rounded-[var(--radius)] px-2 t-small sm:px-2.5 text-ink-2 transition-colors hover:text-ink aria-[current]:bg-stage aria-[current]:text-ink"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <a
          href="/playground"
          className="target ml-auto flex min-h-12 items-center t-small text-ink-2 hover:text-ink"
        >
          Playground
        </a>
        <a
          href="https://github.com/gOps132/fold-ui"
          className="target flex min-h-12 items-center t-small text-ink-2 hover:text-ink"
        >
          GitHub
        </a>
      </div>
    </header>
  );
}

/** A square of paper with one corner folded over. */
function Mark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5">
      <path d="M2 2h16v9L11 18H2z" fill="var(--ink)" />
      <path d="M18 11l-7 7v-7z" fill="var(--accent)" />
    </svg>
  );
}
