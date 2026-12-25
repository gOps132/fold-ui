import type { Metadata } from "next";
import { ThemeSwitch } from "@/components/landing/theme-switch";
import ContextMenuDemo from "@/app/_landing/demos/context-menu";
import HoverCardDemo from "@/app/_landing/demos/hover-card";
import MenubarDemo from "@/app/_landing/demos/menubar";
import NavigationMenuDemo from "@/app/_landing/demos/navigation-menu";
import SheetDemo from "@/app/_landing/demos/sheet";
import SidebarDemo from "@/app/_landing/demos/sidebar";
import BreadcrumbDemo from "@/app/_landing/demos/breadcrumb";
import SonnerDemo from "@/app/_landing/demos/sonner";

export const metadata: Metadata = {
  title: "Menus batch fixtures: fold-ui",
  robots: { index: false, follow: false },
};

const DEMOS = [
  { id: "context-menu", title: "Context Menu", note: "Cascading paper leaves from pointer or Shift+F10.", Component: ContextMenuDemo },
  { id: "hover-card", title: "Hover Card", note: "Two-sided hinged paper card on hover, focus, or tap.", Component: HoverCardDemo },
  { id: "menubar", title: "Menubar", note: "Horizontal crease bar with cascading paper leaf menus.", Component: MenubarDemo },
  { id: "navigation-menu", title: "Navigation Menu", note: "Top-edge hinged two-sided paper sheets.", Component: NavigationMenuDemo },
  { id: "sheet", title: "Sheet", note: "Edge-hinged modal sheet on any viewport side.", Component: SheetDemo },
  { id: "sidebar", title: "Sidebar", note: "Single-crease desktop rail and mobile modal sheet.", Component: SidebarDemo },
  { id: "breadcrumb", title: "Breadcrumb", note: "Paper path trail with unfolding ellipsis leaves.", Component: BreadcrumbDemo },
  { id: "sonner", title: "Sonner", note: "Stacked paper toast slips with hinged action flaps.", Component: SonnerDemo },
] as const;

export default function MenusFixturesPage() {
  return (
    <div className="min-h-dvh w-full overflow-x-clip bg-[var(--fold-stage)] text-[var(--fold-ink)]">
      <header className="sticky top-0 z-30 border-b border-[var(--fold-ink)] bg-[var(--fold-nav)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight">Menus batch fixtures</h1>
            <p className="text-xs text-[var(--fold-ink-muted)]">8 components for verification</p>
          </div>
          <div className="relative shrink-0">
            <ThemeSwitch />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-8 px-4 pt-8 pb-72 sm:px-6">
        {DEMOS.map(({ id, title, note, Component }) => (
          <section
            key={id}
            id={`fixture-${id}`}
            data-fixture={id}
            aria-labelledby={`heading-${id}`}
            className="grid gap-5 border border-[var(--fold-ink)] bg-[var(--fold-surface)] p-5 sm:p-8"
          >
            <div className="grid gap-1 border-b border-[var(--fold-rule)] pb-3 text-center">
              <h2 id={`heading-${id}`} className="text-base font-semibold tracking-tight">
                {title}
              </h2>
              <p className="text-sm text-[var(--fold-ink-muted)]">{note}</p>
            </div>
            <div className="flex min-w-0 w-full flex-col items-center justify-center py-2">
              <Component />
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
