"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";
import { ThemeSwitch } from "./theme-switch";

export const SECTIONS = [
  { id: "components", label: "Components" },
  { id: "origami-text", label: "Origami text" },
  { id: "origami-svg", label: "Origami SVG" },
  { id: "install", label: "Install" },
] as const;

/**
 * Sticky header that marks the section you are reading. On another route
 * (`page="playground"`) the section links lead back to the landing page and
 * that route's own link is marked current.
 */
export function Header({ page = "home" }: { page?: "home" | "playground" }) {
  const home = page === "home";
  const to = (id: string) => (home ? `#${id}` : `/#${id}`);
  const [current, setCurrent] = React.useState<string | null>(null);
  const [scrolled, setScrolled] = React.useState(false);
  const [menu, setMenu] = React.useState(false);
  const ref = React.useRef<HTMLElement>(null);
  const menuButton = React.useRef<HTMLButtonElement>(null);
  const menuId = React.useId();

  // Sticky things below the header (the ScrollFoldStack demo) sit under it.
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() =>
      root.style.setProperty("--header-h", `${el.offsetHeight}px`),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    const seen = new Map<string, boolean>();
    if (!home) {
      const onScroll = () => setScrolled(window.scrollY > 8);
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => window.removeEventListener("scroll", onScroll);
    }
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
  }, [home]);

  // Escape closes the menu from anywhere inside it and returns focus to its button.
  React.useEffect(() => {
    if (!menu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(false);
      menuButton.current?.focus();
    };
    const away = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setMenu(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", away);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", away);
    };
  }, [menu]);

  const link = "target flex min-h-9 items-center whitespace-nowrap px-2 t-small text-ink-2 transition-colors hover:text-ink";

  return (
    <header
      ref={ref}
      className={cn(
        "sticky top-0 z-40 border-b bg-[var(--nav)] transition-[border-color] duration-200",
        scrolled ? "border-rule" : "border-transparent",
      )}
    >
      <div className="wrap relative flex items-center gap-x-4 lg:gap-x-8">
        <a href={to("top")} className="target -ml-1 flex min-h-12 items-center gap-2 px-1 font-semibold tracking-[-0.02em]">
          <Mark />
          fold-ui
        </a>
        <nav aria-label="Sections" className="max-lg:hidden">
          <ul className="flex gap-2">
            {SECTIONS.map(({ id, label }) => (
              <li key={id}>
                <a
                  href={to(id)}
                  aria-current={current === id ? "true" : undefined}
                  className={cn(link, "lg:px-2.5 aria-[current]:bg-stage aria-[current]:text-ink")}
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <ThemeSwitch className="ml-auto lg:relative" />
        <a
          href="/playground"
          aria-current={page === "playground" ? "page" : undefined}
          className="target flex min-h-12 items-center t-small text-ink-2 hover:text-ink aria-[current]:font-semibold aria-[current]:text-ink max-lg:hidden"
        >
          Playground
        </a>
        <a
          href="https://github.com/gOps132/fold-ui"
          className="target flex min-h-12 items-center gap-2 t-small text-ink-2 hover:text-ink max-lg:hidden"
        >
          <GitHubMark />
          GitHub
        </a>
        <button
          ref={menuButton}
          type="button"
          aria-expanded={menu}
          aria-controls={menuId}
          onClick={() => setMenu((v) => !v)}
          className="target press -mr-2 flex min-h-12 items-center px-2 t-small font-medium text-ink-2 hover:text-ink lg:hidden"
        >
          Menu
        </button>
        <FoldDrawer
          id={menuId}
          open={menu}
          className="absolute inset-x-0 top-full lg:hidden"
          flapClassName="paper-sheet"
        >
          <nav aria-label="Menu" className="px-[var(--gutter)] py-2">
            <ul>
              {[...SECTIONS, { id: "", label: "Playground" }, { id: "", label: "GitHub" }].map(({ id, label }) => (
                <li key={label}>
                  <a
                    href={id ? to(id) : label === "GitHub" ? "https://github.com/gOps132/fold-ui" : "/playground"}
                    aria-current={label === "Playground" ? (page === "playground" ? "page" : undefined) : current === id && id ? "true" : undefined}
                    onClick={() => setMenu(false)}
                    className="target flex min-h-11 items-center border-b border-rule/70 py-2 text-ink last:border-0 aria-[current]:font-semibold"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </FoldDrawer>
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

/** The GitHub mark (Octicons mark-github), unmodified. */
function GitHubMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="currentColor">
      <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
    </svg>
  );
}
