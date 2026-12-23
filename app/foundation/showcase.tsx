"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Moon, RotateCw, Sun } from "lucide-react";
import { Command } from "@/components/landing/copy";
import { Crease, Face, Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { FoldAccordion } from "@/registry/fold-ui/fold-accordion/fold-accordion";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldCard } from "@/registry/fold-ui/fold-card/fold-card";
import { FoldDialog } from "@/registry/fold-ui/fold-dialog/fold-dialog";
import { FoldField } from "@/registry/fold-ui/fold-field/fold-field";
import { FoldMenu } from "@/registry/fold-ui/fold-menu/fold-menu";
import { FoldNav } from "@/registry/fold-ui/fold-nav/fold-nav";
import { FoldSection } from "@/registry/fold-ui/fold-section/fold-section";
import { FoldTabs } from "@/registry/fold-ui/fold-tabs/fold-tabs";
import {
  OrigamiFigure,
  type OrigamiFigureHandle,
} from "@/registry/fold-ui/origami-figure/origami-figure";

const SITE = "https://fold-ui.cedrake.dev";

const STAR_SVG = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M 50 8 L 61 39 L 92 50 L 61 61 L 50 92 L 39 61 L 8 50 L 39 39 Z"/></svg>`;

type PropRow = {
  prop: string;
  type: string;
  defaultVal: string;
  note: string;
};

function PropsTable({ id, rows }: { id: string; rows: readonly PropRow[] }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby={id}>
      <table className="w-full border-collapse text-left t-small">
        <thead>
          <tr className="border-b border-rule-strong">
            <th scope="col" className="py-2 pr-4 font-medium">Prop</th>
            <th scope="col" className="py-2 pr-4 font-medium">Type</th>
            <th scope="col" className="py-2 pr-4 font-medium">Default</th>
            <th scope="col" className="py-2 font-medium">Notes</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.prop} className="border-b border-rule last:border-0">
              <td className="py-2 pr-3 align-top font-mono text-[0.78rem]">{r.prop}</td>
              <td className="py-2 pr-3 align-top font-mono text-[0.72rem] text-ink-2">{r.type}</td>
              <td className="py-2 pr-3 align-top font-mono text-[0.72rem] text-ink-2">
                {r.defaultVal}
              </td>
              <td className="py-2 align-top text-ink-2">{r.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ComponentDoc({
  id,
  title,
  slug,
  summary,
  whenNot,
  propsRows,
  demo,
}: {
  id: string;
  title: string;
  slug: string;
  summary: string;
  whenNot: string;
  propsRows: readonly PropRow[];
  demo: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="frame scroll-mt-20 lg:grid-cols-12">
      <div className="leaf grid min-w-0 content-start gap-4 lg:col-span-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id={`${id}-title`} className="t-name">
            {title}
          </h2>
          <span className="font-mono text-[0.75rem] text-ink-2">{slug}</span>
        </div>
        <p className="max-w-[46ch] text-ink-2">{summary}</p>
        <Command command={`npx shadcn@latest add ${SITE}/r/${slug}.json`} />
        <div className="border-l-2 border-accent bg-stage px-3.5 py-2.5 t-small">
          <p className="font-medium text-ink">When not to use it</p>
          <p className="mt-1 text-ink-2">{whenNot}</p>
        </div>
      </div>

      <div className="leaf grid min-w-0 content-start gap-5 lg:col-span-7">
        <div data-demo-box className="min-w-0 border border-rule bg-paper/40 p-4 sm:p-5">
          {demo}
        </div>
        <PropsTable id={`${id}-title`} rows={propsRows} />
      </div>
    </section>
  );
}

export function ColorModeToggle() {
  const [dark, setDark] = React.useState(false);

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

  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.dataset.colorMode = next ? "dark" : "light";
    setDark(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={dark}
      data-testid="color-mode-toggle"
      className="target press inline-flex min-h-9 shrink-0 items-center gap-1.5 border border-rule bg-sheet px-2.5 t-small font-medium text-ink hover:bg-stage"
    >
      {dark ? <Sun className="h-3.5 w-3.5" aria-hidden="true" /> : <Moon className="h-3.5 w-3.5" aria-hidden="true" />}
      <span>{dark ? "Light paper" : "Dark paper"}</span>
    </button>
  );
}

const JUMP_LINKS = [
  { id: "primitives", label: "Primitives" },
  { id: "fold-button", label: "FoldButton" },
  { id: "fold-nav", label: "FoldNav" },
  { id: "fold-card", label: "FoldCard" },
  { id: "fold-dialog", label: "FoldDialog" },
  { id: "fold-accordion", label: "FoldAccordion" },
  { id: "fold-tabs", label: "FoldTabs" },
  { id: "fold-menu", label: "FoldMenu" },
  { id: "fold-field", label: "FoldField" },
  { id: "fold-section", label: "FoldSection" },
  { id: "origami-figure", label: "OrigamiFigure" },
] as const;

export function FoundationShowcase() {
  const [grain, setGrain] = React.useState(1);
  const [speed, setSpeed] = React.useState(1);

  // Primitives demo state
  const [hingeOpen, setHingeOpen] = React.useState(false);
  const [leafFlipped, setLeafFlipped] = React.useState(false);

  // FoldCard controlled demo state
  const [controlledFlip, setControlledFlip] = React.useState(false);

  // FoldDialog demos (two dialogs + nested second dialog + dynamic height)
  const [primaryDialogOpen, setPrimaryDialogOpen] = React.useState(false);
  const [nestedDialogOpen, setNestedDialogOpen] = React.useState(false);
  const [dialogExtraText, setDialogExtraText] = React.useState(false);

  // FoldAccordion dynamic height state
  const [accordionExtra, setAccordionExtra] = React.useState(false);
  const [controlledTab, setControlledTab] = React.useState("overview");

  // FoldMenu two-menus state
  const [menuChoiceA, setMenuChoiceA] = React.useState("78 gsm kozo");
  const [menuChoiceB, setMenuChoiceB] = React.useState("PDF proof");

  // FoldField state
  const [fieldEmail, setFieldEmail] = React.useState("");
  const [fieldError, setFieldError] = React.useState<string | undefined>(undefined);

  // OrigamiFigure demo
  const figRef = React.useRef<OrigamiFigureHandle>(null);
  const [figFolded, setFigFolded] = React.useState(false);

  const validateEmail = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return "Enter an address so the proof sheet has a destination.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return "Use a complete address such as press@kyoto-bindery.example (long error messages wrap cleanly without overflowing narrow viewports).";
    }
    return undefined;
  };

  return (
    <div
      className="frame"
      style={
        {
          "--fold-grain": String(grain),
          "--fold-speed": String(speed),
        } as React.CSSProperties
      }
    >
      {/* Quick index & live paper tuning strip */}
      <section aria-label="Component index and paper tuning" className="frame lg:grid-cols-12">
        <nav aria-label="Foundation components" className="leaf min-w-0 lg:col-span-7">
          <p className="t-small font-medium text-ink-2">Jump to item</p>
          <ul className="mt-2.5 flex flex-wrap gap-1.5">
            {JUMP_LINKS.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className="target inline-flex min-h-9 items-center border border-rule bg-stage px-2.5 t-small text-ink hover:border-rule-strong"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="leaf grid min-w-0 content-start gap-3 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="t-small font-medium text-ink">Paper variables</p>
            <ColorModeToggle />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 t-small">
              <span className="flex justify-between gap-2 text-ink-2">
                <code className="font-mono text-[0.75rem]">--fold-grain</code>
                <span className="font-mono text-[0.75rem] text-ink">{grain.toFixed(2)}</span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={grain}
                onChange={(e) => setGrain(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </label>
            <label className="grid gap-1 t-small">
              <span className="flex justify-between gap-2 text-ink-2">
                <code className="font-mono text-[0.75rem]">--fold-speed</code>
                <span className="font-mono text-[0.75rem] text-ink">{speed.toFixed(2)}x</span>
              </span>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.25}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Building blocks: fold-primitives */}
      <ComponentDoc
        id="primitives"
        title="Primitives (Sheet, Crease, Face)"
        slug="fold-primitives"
        summary="The four plain building blocks shared by every component below: Sheet provides paper colour, grain, and speed context; Crease hinges a panel open or turns a two-sided leaf 180 degrees; Face marks hidden sides inert; useFoldMotion runs one interruptible spring across state, drag, and scroll."
        whenNot="Skip Crease if a flat show/hide or native <details> element already communicates the state without adding spatial context. Do not nest turning leaves inside overflow-hidden containers, which flatten CSS preserve-3d."
        propsRows={[
          { prop: "Sheet.tone", type: "surface | stage | ink | accent | celadon | cypress | ochre", defaultVal: "surface", note: "Selects paper surface tokens from the active light or dark theme." },
          { prop: "Sheet.grain / speed", type: "number", defaultVal: "1 / 1", note: "Overrides --fold-grain (0..1) and --fold-speed (0.25..4) for descendants." },
          { prop: "Crease.mode", type: "\"hinge\" | \"turn\"", defaultVal: "required", note: "Hinge folds a single panel along an edge; turn flips a two-sided leaf." },
          { prop: "Face.side", type: "\"front\" | \"back\"", defaultVal: "required", note: "Automatically receives inert and aria-hidden when rotated past 90 degrees." },
        ]}
        demo={
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-3">
              <FoldButton
                variant="secondary"
                onClick={() => setHingeOpen((v) => !v)}
                aria-expanded={hingeOpen}
                data-testid="primitive-hinge-btn"
              >
                {hingeOpen ? "Fold hinge shut" : "Unfold hinge panel"}
              </FoldButton>
              <Crease mode="hinge" edge="top" open={hingeOpen} speed={speed}>
                <Sheet tone="stage" className="border border-rule p-4 t-small">
                  <p className="font-medium">Hinged leaf</p>
                  <p className="mt-1 text-ink-2">
                    Layout height tracks the perspective-foreshortened edge exactly, then strips 3D
                    transform once flat so text stays crisp.
                  </p>
                </Sheet>
              </Crease>
            </div>

            <div className="space-y-3">
              <FoldButton
                variant="secondary"
                onClick={() => setLeafFlipped((v) => !v)}
                aria-pressed={leafFlipped}
                data-testid="primitive-turn-btn"
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                <span>{leafFlipped ? "Show front face" : "Turn leaf over"}</span>
              </FoldButton>
              <Crease
                mode="turn"
                axis="y"
                flipped={leafFlipped}
                onFlippedChange={setLeafFlipped}
                speed={speed}
                className="min-h-[8.5rem]"
              >
                <Face side="front">
                  <Sheet tone="surface" className="h-full border border-rule p-4 t-small">
                    <p className="font-medium">Front face (0 deg)</p>
                    <p className="mt-1 text-ink-2">Drag sideways or click the button to turn over.</p>
                  </Sheet>
                </Face>
                <Face side="back">
                  <Sheet tone="celadon" className="h-full border border-rule p-4 t-small">
                    <p className="font-medium">Reverse face (180 deg)</p>
                    <p className="mt-1 opacity-85">
                      Front face is now marked inert and aria-hidden.
                    </p>
                  </Sheet>
                </Face>
              </Crease>
            </div>
          </div>
        }
      />

      {/* 1. FoldButton */}
      <ComponentDoc
        id="fold-button"
        title="FoldButton"
        slug="fold-button"
        summary="A sharp-edged cut-paper button with immediate pointer-down press feedback and a small dog-ear corner revealing the sheet reverse colour on hover and keyboard focus."
        whenNot="Do not use inside dense icon toolbars or data-table cells where a 44 px minimum target height and folded corner would crowd adjacent controls."
        propsRows={[
          { prop: "variant", type: "primary | ink | indigo | secondary | ghost", defaultVal: "primary", note: "Visual weight mapped to --fold-accent, --fold-block-ink, or surface ink." },
          { prop: "size", type: "\"md\" | \"sm\"", defaultVal: "\"md\"", note: "Controls padding while keeping comfortable touch targets." },
          { prop: "disabled", type: "boolean", defaultVal: "false", note: "Suppresses active press and corner fold." },
        ]}
        demo={
          <div className="flex flex-wrap items-center gap-3">
            <FoldButton variant="primary">Primary action</FoldButton>
            <FoldButton variant="ink">Ink sheet</FoldButton>
            <FoldButton variant="secondary">Secondary</FoldButton>
            <FoldButton variant="ghost">Ghost</FoldButton>
            <FoldButton variant="secondary" disabled>
              Disabled
            </FoldButton>
          </div>
        }
      />

      {/* 2. FoldNav */}
      <ComponentDoc
        id="fold-nav"
        title="FoldNav"
        slug="fold-nav"
        summary="A masthead bar with a hinged desktop index drawer and a hinged mobile menu flap. Surfaces are opaque paper with no backdrop blur; Escape closes the open drawer and returns focus to its trigger."
        whenNot="Do not use for multi-level mega-menus with nested flyouts or persistent application sidebars; keep top-level links short and flat."
        propsRows={[
          { prop: "brand / items", type: "ReactNode / FoldNavItem[]", defaultVal: "required", note: "Masthead brand mark and top-level navigation links." },
          { prop: "drawerLabel / drawerContent", type: "string / ReactNode", defaultVal: "\"Sheet Index\"", note: "Optional hinged panel unfolded beneath the desktop masthead." },
          { prop: "drawerOpen / mobileOpen", type: "boolean", defaultVal: "uncontrolled", note: "Supports controlled or uncontrolled state via onDrawerOpenChange / onMobileOpenChange." },
          { prop: "sticky", type: "boolean", defaultVal: "true", note: "Set false when embedding inside documentation previews." },
        ]}
        demo={
          <div className="border border-rule">
            <FoldNav
              sticky={false}
              speed={speed}
              containerClassName="px-4"
              brand={<span className="font-semibold tracking-[-0.02em]">ATELIER</span>}
              subtitle="Embedded preview"
              items={[
                { href: "#fold-nav", label: "Notes", code: "01" },
                { href: "#fold-card", label: "Cards", code: "02" },
                { href: "#fold-dialog", label: "Dialogs", code: "03" },
              ]}
              drawerLabel="Index"
              drawerContent={
                <div className="grid gap-3 sm:grid-cols-2 t-small">
                  <p>Desktop drawer hinged beneath the masthead crease. Press Escape to fold shut and return focus.</p>
                  <p className="opacity-80">Multiple FoldNav instances generate independent ARIA IDs via useId().</p>
                </div>
              }
              action={
                <FoldButton variant="primary" className="min-h-9 px-3 text-xs">
                  Action
                </FoldButton>
              }
            />
          </div>
        }
      />

      {/* 3. FoldCard */}
      <ComponentDoc
        id="fold-card"
        title="FoldCard"
        slug="fold-card"
        summary="A two-sided reversible sheet that turns 180 degrees via 1:1 horizontal pointer drag or an explicit keyboard toggle button. The side facing away is marked inert so hidden links never trap Tab focus."
        whenNot="Avoid for cards whose users must compare front and back data simultaneously (such as pricing tiers or spec diffs) or cards packed with nested horizontal sliders."
        propsRows={[
          { prop: "front / back", type: "ReactNode", defaultVal: "required", note: "Primary front content and contrasting reverse face content." },
          { prop: "flipped / defaultFlipped", type: "boolean", defaultVal: "false", note: "Works controlled (flipped + onFlippedChange) or uncontrolled." },
          { prop: "frontTone / backTone", type: "SheetTone", defaultVal: "surface / celadon", note: "Contrasting two-sided paper tones." },
          { prop: "grain / speed", type: "number", defaultVal: "inherited", note: "Per-card texture and spring speed overrides." },
        ]}
        demo={
          <div className="grid gap-4 sm:grid-cols-2">
            <FoldCard
              title="Uncontrolled specimen"
              frontTone="surface"
              backTone="celadon"
              speed={speed}
              front={
                <div className="space-y-2">
                  <p className="font-mono text-[0.75rem] uppercase text-ink-2">Uncontrolled</p>
                  <h3 className="font-semibold">Kozo 78 gsm sheet</h3>
                  <p className="t-small text-ink-2">
                    Drag horizontally or activate Turn over to reveal reverse technical notes.
                  </p>
                </div>
              }
              back={
                <div className="space-y-2">
                  <p className="font-mono text-[0.75rem] uppercase">Reverse face</p>
                  <h3 className="font-semibold">Crease endurance</h3>
                  <p className="t-small opacity-85">
                    4,000 fold cycles at 180 degrees. Long unbroken tokens such as
                    specimen_archive_batch_2026_echizen_kozo_mill_run wrap cleanly.
                  </p>
                </div>
              }
            />

            <div className="space-y-2">
              <FoldCard
                title="Controlled specimen"
                frontTone="stage"
                backTone="ochre"
                flipped={controlledFlip}
                onFlippedChange={setControlledFlip}
                speed={speed}
                front={
                  <div className="space-y-2">
                    <p className="font-mono text-[0.75rem] uppercase text-ink-2">Controlled</p>
                    <h3 className="font-semibold">External state toggle</h3>
                    <p className="t-small text-ink-2">
                      Controlled via <code className="font-mono">flipped</code> prop.
                    </p>
                  </div>
                }
                back={
                  <div className="space-y-2">
                    <p className="font-mono text-[0.75rem] uppercase">Controlled back</p>
                    <p className="t-small opacity-90">
                      State stays synchronized whether flipped by drag, card button, or external
                      control below.
                    </p>
                  </div>
                }
              />
              <FoldButton
                variant="secondary"
                className="min-h-9 px-3 text-xs"
                onClick={() => setControlledFlip((v) => !v)}
                data-testid="controlled-card-toggle"
              >
                External flip ({controlledFlip ? "back" : "front"})
              </FoldButton>
            </div>
          </div>
        }
      />

      {/* 4. FoldDialog */}
      <ComponentDoc
        id="fold-dialog"
        title="FoldDialog"
        slug="fold-dialog"
        summary="A letter-folio modal dialog that unfolds over a dimmed table. Supports controlled and uncontrolled usage, reference-counted body scroll locking, LIFO Escape stacking across multiple open dialogs, Tab focus trapping, focus return to the trigger on close, and upward drag-to-close."
        whenNot="Avoid for brief non-blocking confirmations (use an inline undo or toast) or full multi-step workflows that belong on their own route."
        propsRows={[
          { prop: "open / defaultOpen", type: "boolean", defaultVal: "false", note: "Controlled with onOpenChange, or uncontrolled when paired with trigger." },
          { prop: "trigger", type: "ReactNode", defaultVal: "undefined", note: "Optional inline trigger element; receives focus back when the dialog closes." },
          { prop: "title / kicker", type: "string", defaultVal: "required / none", note: "Accessible aria-labelledby heading and optional top label." },
          { prop: "tone / grain / speed", type: "SheetTone / number", defaultVal: "surface / inherited", note: "Paper appearance and fold speed." },
        ]}
        demo={
          <div className="flex flex-wrap items-center gap-3">
            <FoldButton
              variant="primary"
              onClick={() => setPrimaryDialogOpen(true)}
              data-testid="open-dialog-1"
            >
              Open controlled dialog
            </FoldButton>

            <FoldDialog
              open={primaryDialogOpen}
              onOpenChange={(next) => {
                setPrimaryDialogOpen(next);
                if (!next) setNestedDialogOpen(false);
              }}
              kicker="Dialog 01"
              title="Specimen press sheet"
              speed={speed}
            >
              <div className="space-y-4 t-small">
                <p>
                  Page scroll is locked while this folio is open and restored on close. You can also
                  open a second dialog on top to test LIFO Escape and reference-counted scroll lock.
                </p>
                {dialogExtraText && (
                  <p className="border border-rule bg-stage p-3" data-testid="dialog-dynamic-block">
                    Dynamic content added while open: ResizeObserver updates the Crease hinge height
                    without restarting or clipping the dialog folio.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <FoldButton
                    variant="secondary"
                    className="min-h-9 px-3 text-xs"
                    onClick={() => setDialogExtraText((v) => !v)}
                    data-testid="dialog-toggle-height"
                  >
                    {dialogExtraText ? "Remove extra note" : "Add extra note"}
                  </FoldButton>
                  <FoldButton
                    variant="ink"
                    className="min-h-9 px-3 text-xs"
                    onClick={() => setNestedDialogOpen(true)}
                    data-testid="open-dialog-2"
                  >
                    Open stacked dialog 2
                  </FoldButton>
                  <FoldButton
                    variant="primary"
                    className="min-h-9 px-3 text-xs"
                    onClick={() => setPrimaryDialogOpen(false)}
                  >
                    Done
                  </FoldButton>
                </div>
              </div>
            </FoldDialog>

            <FoldDialog
              open={nestedDialogOpen}
              onOpenChange={setNestedDialogOpen}
              kicker="Dialog 02 · Stacked"
              title="Stacked confirmation"
              tone="stage"
              speed={speed}
            >
              <div className="space-y-4 t-small">
                <p>
                  Pressing Escape closes only this topmost dialog first while keeping page scroll
                  locked for Dialog 01 beneath it.
                </p>
                <FoldButton
                  variant="primary"
                  className="min-h-9 px-3 text-xs"
                  onClick={() => setNestedDialogOpen(false)}
                  data-testid="close-dialog-2"
                >
                  Close stacked dialog
                </FoldButton>
              </div>
            </FoldDialog>

            <FoldDialog
              kicker="Uncontrolled"
              title="Quick paper note"
              tone="celadon"
              speed={speed}
              trigger={
                <FoldButton variant="secondary" data-testid="open-dialog-uncontrolled">
                  Open uncontrolled dialog
                </FoldButton>
              }
            >
              <p className="t-small">
                This second standalone dialog manages its own state with no external useState hook
                and returns focus to its trigger button on Escape.
              </p>
            </FoldDialog>
          </div>
        }
      />

      {/* 5. FoldAccordion */}
      <ComponentDoc
        id="fold-accordion"
        title="FoldAccordion"
        slug="fold-accordion"
        summary="A pleated concertina stack where each row unfolds from a top crease. Supports single or multi-open modes, controlled or uncontrolled state, Up/Down/Home/End keyboard navigation, and live ResizeObserver height tracking when content changes while open."
        whenNot="Avoid when readers need to scan all answers at once (use flat headings) or inside deeply nested sub-accordions where multiple 3D hinges compete."
        propsRows={[
          { prop: "items", type: "FoldAccordionItem[]", defaultVal: "required", note: "Each row has id, title, content, plus optional code and summary." },
          { prop: "allowMultiple", type: "boolean", defaultVal: "false", note: "Allows several pleats to remain open simultaneously." },
          { prop: "openIds / defaultOpenId", type: "string[] / string", defaultVal: "none", note: "Controlled via openIds + onOpenIdsChange, or uncontrolled via defaultOpenId(s)." },
          { prop: "tone / speed", type: "SheetTone / number", defaultVal: "surface / inherited", note: "Sheet colour and hinge spring speed." },
        ]}
        demo={
          <FoldAccordion
            defaultOpenId="dynamic"
            speed={speed}
            items={[
              {
                id: "dynamic",
                code: "01",
                title: "Live height adjustment while open",
                summary: "ResizeObserver",
                content: (
                  <div className="space-y-3">
                    <p>
                      Click below to insert extra copy while this pleat is open. The hinge grows to
                      fit without clipping or restarting its spring.
                    </p>
                    {accordionExtra && (
                      <p
                        data-testid="accordion-extra-content"
                        className="border border-rule bg-stage p-3 text-ink"
                      >
                        Additional archival specification paragraph: Echizen mulberry pulp pressed
                        to 78 gsm, blind-scored with a blunt brass rule, and tested across 4,000
                        full 180-degree cycles without fibre splitting.
                      </p>
                    )}
                    <FoldButton
                      variant="secondary"
                      className="min-h-9 px-3 text-xs"
                      onClick={() => setAccordionExtra((v) => !v)}
                      data-testid="accordion-toggle-extra"
                    >
                      {accordionExtra ? "Collapse extra paragraph" : "Expand extra paragraph"}
                    </FoldButton>
                  </div>
                ),
              },
              {
                id: "keyboard",
                code: "02",
                title: "Keyboard navigation and inert hidden rows",
                summary: "Arrow / Home / End",
                content: (
                  <p>
                    Move focus between headers with Arrow Up, Arrow Down, Home, and End. Links
                    inside collapsed pleats are marked inert until unfolded.{" "}
                    <a href="#fold-tabs" className="underline underline-offset-4">
                      Hidden link test
                    </a>
                    .
                  </p>
                ),
              },
              {
                id: "long-title",
                code: "03",
                title:
                  "Long heading text wraps cleanly across narrow 390 px viewports without pushing the chevron off screen",
                summary: "Wrapping check",
                content: (
                  <p>
                    Long unbroken URLs such as
                    https://fold-ui.cedrake.dev/r/fold-foundation-verification-long-path-example.json
                    break cleanly inside the sheet.
                  </p>
                ),
              },
            ]}
          />
        }
      />

      {/* 6. FoldTabs */}
      <ComponentDoc
        id="fold-tabs"
        title="FoldTabs"
        slug="fold-tabs"
        summary="Paper index tabs whose active panel unfolds from the tab seam. Implements WAI-ARIA tablist roles with roving Left/Right/Home/End keyboard navigation, controlled or uncontrolled selection, and inert inactive panels."
        whenNot="Do not use for top-level page routing (use real links) or for more than 5 to 6 tabs that force horizontal scrolling on phones."
        propsRows={[
          { prop: "label / items", type: "string / FoldTabItem[]", defaultVal: "required", note: "Accessible tablist label and array of { id, label, panel, code? }." },
          { prop: "value / defaultValue", type: "string", defaultVal: "first item", note: "Controlled via value + onValueChange, or uncontrolled via defaultValue." },
          { prop: "tone / speed", type: "SheetTone / number", defaultVal: "surface / inherited", note: "Paper surface tone and unfold speed." },
        ]}
        demo={
          <FoldTabs
            label="Paper properties"
            value={controlledTab}
            onValueChange={setControlledTab}
            speed={speed}
            items={[
              {
                id: "overview",
                code: "A",
                label: "Material",
                panel: (
                  <p className="t-small text-ink-2">
                    Default sheets follow the active light Wada palette or dark mode automatically.
                    Use Arrow Left and Arrow Right on the tab strip to step through panels.
                  </p>
                ),
              },
              {
                id: "motion",
                code: "B",
                label: "Spring motion",
                panel: (
                  <p className="t-small text-ink-2">
                    Driven by <code className="font-mono">useFoldMotion</code>. Under reduced
                    motion, panels cross-fade cleanly with zero 3D rotation.
                  </p>
                ),
              },
              {
                id: "a11y",
                code: "C",
                label: "Inert panels",
                panel: (
                  <p className="t-small text-ink-2">
                    Inactive panels keep their DOM structure for layout stability while setting{" "}
                    <code className="font-mono">inert</code> and{" "}
                    <code className="font-mono">aria-hidden</code>.{" "}
                    <a href="#fold-menu" className="underline underline-offset-4">
                      Jump to FoldMenu
                    </a>
                    .
                  </p>
                ),
              },
            ]}
          />
        }
      />

      {/* 7. FoldMenu */}
      <ComponentDoc
        id="fold-menu"
        title="FoldMenu"
        slug="fold-menu"
        summary="A compact paper action slip hinged beneath its trigger button. Supports ArrowDown, ArrowUp, Home, End, Escape, and outside-click dismissal, returning focus to its trigger on Escape or selection without stealing focus when opening a sibling menu."
        whenNot="Do not use as a searchable select or combobox with dozens of options; keep menus to 3 to 8 short actions."
        propsRows={[
          { prop: "label / items", type: "string / FoldMenuItem[]", defaultVal: "required", note: "Trigger text and list of { id, label, detail?, onSelect, disabled? }." },
          { prop: "open / defaultOpen", type: "boolean", defaultVal: "false", note: "Controlled via open + onOpenChange or uncontrolled." },
          { prop: "align / variant", type: "\"start\" | \"end\" / FoldButtonVariant", defaultVal: "\"start\" / \"secondary\"", note: "Dropdown alignment and trigger button variant." },
        ]}
        demo={
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <FoldMenu
                label="Paper weight"
                speed={speed}
                items={[
                  { id: "78", label: "78 gsm kozo", detail: "Pocket", onSelect: () => setMenuChoiceA("78 gsm kozo") },
                  { id: "90", label: "90 gsm storm stock", detail: "Alpine", onSelect: () => setMenuChoiceA("90 gsm storm stock") },
                  { id: "120", label: "120 gsm archival flat", detail: "Desk", onSelect: () => setMenuChoiceA("120 gsm archival flat") },
                ]}
              />
              <FoldMenu
                label="Export sheet"
                variant="ink"
                speed={speed}
                items={[
                  { id: "pdf", label: "PDF proof", detail: "CMYK", onSelect: () => setMenuChoiceB("PDF proof") },
                  { id: "svg", label: "Crease SVG", detail: "Vector", onSelect: () => setMenuChoiceB("Crease SVG") },
                  { id: "disabled", label: "Offset plate (locked)", disabled: true, onSelect: () => {} },
                ]}
              />
            </div>
            <p className="font-mono text-[0.75rem] text-ink-2" data-testid="menu-selection-readout">
              Selected: {menuChoiceA} / {menuChoiceB}
            </p>
          </div>
        }
      />

      {/* 8. FoldField */}
      <ComponentDoc
        id="fold-field"
        title="FoldField"
        slug="fold-field"
        summary="A form field wrapper whose validation error unfolds as a contrasting slip directly beneath the input seam, wiring aria-invalid, aria-describedby, and an aria-live polite region automatically."
        whenNot="Avoid folding the input control itself or animating every keystroke; validate on blur or submit so typing stays calm."
        propsRows={[
          { prop: "label / children", type: "string / (aria) => ReactNode", defaultVal: "required", note: "Render prop receives id, aria-invalid, and aria-describedby." },
          { prop: "id", type: "string", defaultVal: "useId()", note: "Optional explicit ID; auto-generated uniquely when omitted." },
          { prop: "error / hint / required", type: "string / string / boolean", defaultVal: "undefined / false", note: "Unfolds error slip when error is non-empty." },
        ]}
        demo={
          <div className="max-w-md space-y-3">
            <FoldField
              label="Dispatch email"
              hint="Blur empty or invalid to unfold the error slip"
              required
              error={fieldError}
              speed={speed}
            >
              {(aria) => (
                <input
                  {...aria}
                  type="email"
                  value={fieldEmail}
                  onChange={(e) => {
                    setFieldEmail(e.target.value);
                    if (fieldError) setFieldError(validateEmail(e.target.value));
                  }}
                  onBlur={() => setFieldError(validateEmail(fieldEmail))}
                  placeholder="press@kyoto-bindery.example"
                  className="min-h-11 w-full border border-rule bg-sheet px-3 text-sm text-ink"
                />
              )}
            </FoldField>
            <div className="flex flex-wrap gap-2">
              <FoldButton
                variant="secondary"
                className="min-h-9 px-3 text-xs"
                onClick={() => setFieldError(validateEmail(fieldEmail))}
                data-testid="field-validate-btn"
              >
                Validate field
              </FoldButton>
              <FoldButton
                variant="ghost"
                className="min-h-9 px-3 text-xs"
                onClick={() => {
                  setFieldEmail("press@kyoto-bindery.example");
                  setFieldError(undefined);
                }}
              >
                Fill valid value
              </FoldButton>
            </div>
          </div>
        }
      />

      {/* 9. FoldSection */}
      <ComponentDoc
        id="fold-section"
        title="FoldSection"
        slug="fold-section"
        summary="Scroll-driven section arrival that settles gently from an entry tilt down to 0 degrees as the section enters the viewport, then strips its 3D transform completely so reading stays razor-sharp."
        whenNot="Do not wrap sticky toolbars, fixed overlays, or tall tables inside FoldSection; keep entry angles subtle (6 to 10 degrees) so long pages stay calm."
        propsRows={[
          { prop: "maxAngle", type: "number", defaultVal: "8", note: "Maximum entry tilt in degrees before flattening to 0." },
          { prop: "id / ariaLabelledBy", type: "string", defaultVal: "undefined", note: "Landmark anchor and heading association." },
        ]}
        demo={
          <FoldSection maxAngle={8}>
            <Sheet tone="stage" className="border border-rule p-5 t-small">
              <p className="font-medium">Scroll-arriving section block</p>
              <p className="mt-1 text-ink-2">
                Rotates from 8 degrees down to flat 0 degrees as it enters view, drops its transform
                at rest, and stays flat under prefers-reduced-motion.
              </p>
            </Sheet>
          </FoldSection>
        }
      />

      {/* Standalone escape hatch: OrigamiFigure */}
      <ComponentDoc
        id="origami-figure"
        title="OrigamiFigure (Optional Engine)"
        slug="origami-figure"
        summary="The standalone escape hatch into the uncut-sheet canvas engine. Inherits paper colours from any enclosing Sheet, supports scroll tracks and drag, and renders an inline SVG fallback until the worker solver finishes. Kept separate so plain fold-foundation installs stay lightweight."
        whenNot="Never use for live interactive HTML, forms, links, or complex multi-path logos with hundreds of curves (worker compilation grows with vertex count). Keep targets to clean 5 to 12 vertex silhouettes."
        propsRows={[
          { prop: "targets / label", type: "FoldInput | FoldInput[] / string", defaultVal: "required", note: "SVG string(s), letter(s), or standard target shapes plus accessible label." },
          { prop: "surface / preset", type: "\"table\" | \"flat\" / \"crisp\" | ...", defaultVal: "\"table\" / \"crisp\"", note: "Table lighting and paper stiffness preset." },
          { prop: "face / back / grain", type: "string / string / number", defaultVal: "inherited / 0.12", note: "Inherits Sheet colours unless explicitly overridden." },
          { prop: "scroll / autoplay", type: "boolean | string / boolean", defaultVal: "false", note: "Drive progress from a scroll track or autoplay on mount." },
        ]}
        demo={
          <div className="space-y-3">
            <div className="relative h-64 w-full border border-rule bg-stage">
              <OrigamiFigure
                ref={figRef}
                targets={STAR_SVG}
                label="Eight-point paper star folded from one uncut square"
                surface="table"
                preset="crisp"
                grain={Math.min(0.6, grain * 0.45)}
                speed={speed}
                autoplay
                fallbackSvg={STAR_SVG}
                onProgress={(p) => {
                  if (p > 0.85) setFigFolded(true);
                  else if (p < 0.15) setFigFolded(false);
                }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FoldButton
                variant="primary"
                className="min-h-9 px-3 text-xs"
                onClick={() => {
                  if (figFolded) {
                    figRef.current?.reverse();
                    setFigFolded(false);
                  } else {
                    figRef.current?.play();
                    setFigFolded(true);
                  }
                }}
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                <span>{figFolded ? "Unfold flat sheet" : "Fold uncut star"}</span>
              </FoldButton>
              <Link
                href="/concept"
                className="inline-flex items-center gap-1 t-small font-medium underline underline-offset-4 hover:text-accent"
              >
                <span>See all 10 items together in the /concept example</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        }
      />
    </div>
  );
}
