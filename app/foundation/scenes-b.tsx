"use client";

import * as React from "react";
import { MailOpen, MapPin, Plus, Minus } from "lucide-react";
import { FoldAccordion } from "@/registry/fold-ui/fold-accordion/fold-accordion";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldDialog } from "@/registry/fold-ui/fold-dialog/fold-dialog";
import { FoldMenu } from "@/registry/fold-ui/fold-menu/fold-menu";
import { FoldTabs } from "@/registry/fold-ui/fold-tabs/fold-tabs";
import { COMPONENT_SPECS } from "./data";
import { ReferenceDrawer } from "./reference-drawer";

export type ScenesBProps = {
  speed: number;
};

type DistrictKey = "echizen" | "mino" | "kurotani" | "tosa";

const DISTRICTS: Record<
  DistrictKey,
  {
    name: string;
    prefecture: string;
    coords: string;
    river: string;
    gridCell: { x: number; y: number };
    note: string;
  }
> = {
  echizen: {
    name: "Echizen",
    prefecture: "Fukui",
    coords: "35.90 N · 136.22 E",
    river: "Okamoto River",
    gridCell: { x: 184, y: 88 },
    note: "Cold snowmelt stream; winter-harvested kozo beaten on granite blocks.",
  },
  mino: {
    name: "Mino",
    prefecture: "Gifu",
    coords: "35.54 N · 136.91 E",
    river: "Nagara River",
    gridCell: { x: 294, y: 128 },
    note: "Even fibre scatter from four-way sugeta screen shaking; crisp fold memory.",
  },
  kurotani: {
    name: "Kurotani",
    prefecture: "Kyoto",
    coords: "35.33 N · 135.38 E",
    river: "Kurotani Valley",
    gridCell: { x: 112, y: 162 },
    note: "Thick unbleached sheets dried on cedar boards in mountain shade.",
  },
  tosa: {
    name: "Tosa",
    prefecture: "Kochi",
    coords: "33.55 N · 133.43 E",
    river: "Niyodo River",
    gridCell: { x: 382, y: 196 },
    note: "Translucent tengujo tissue down to 9 gsm alongside heavy dyed cover stocks.",
  },
};

const STOCK_CHOICES = [
  { id: "kozo-78", label: "Unbleached kozo 78 gsm", detail: "Natural cream, crisp crease" },
  { id: "mitsumata-64", label: "Mitsumata satin 64 gsm", detail: "Smooth face for small type" },
  { id: "gampi-42", label: "Gampi glazed 42 gsm", detail: "Dense sheen, water resistant" },
] as const;

/**
 * Scenes 03 to 06:
 * - Scene 03 (FoldDialog): 8 left envelope workbench / 4 right lacquer caption (letter unfolding from envelope)
 * - Scene 04 (FoldMenu): Full-width 12-col pocket-map workbench with two sibling menus
 * - Scene 05 (FoldTabs): 4 left caption / 8 right 4-leaf leporello specimen book
 * - Scene 06 (FoldAccordion): Full-width 12-col pleated Seto ferry timetable
 */
export function ScenesB({ speed }: ScenesBProps) {
  // Scene 03: FoldDialog state (controlled letter + stacked confirmation + dynamic postscript)
  const [letterOpen, setLetterOpen] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [showPostscript, setShowPostscript] = React.useState(false);

  // Scene 04: FoldMenu pocket map state
  const [district, setDistrict] = React.useState<DistrictKey>("echizen");
  const [stockId, setStockId] = React.useState<string>("kozo-78");

  // Scene 06: FoldAccordion dynamic height state
  const [showConnectingStops, setShowConnectingStops] = React.useState(false);

  const dialogSpec = COMPONENT_SPECS["fold-dialog"];
  const menuSpec = COMPONENT_SPECS["fold-menu"];
  const tabsSpec = COMPONENT_SPECS["fold-tabs"];
  const accordionSpec = COMPONENT_SPECS["fold-accordion"];

  const activeDistrict = DISTRICTS[district];
  const activeStock =
    STOCK_CHOICES.find((s) => s.id === stockId) ?? STOCK_CHOICES[0];

  return (
    <>
      {/* SCENE 03: FoldDialog — 8 left envelope workbench / 4 right dark lacquer caption */}
      <section
        id="fold-dialog"
        aria-labelledby="fold-dialog-title"
        className="frame scroll-mt-20 lg:grid-cols-12"
      >
        {/* 8-col interactive envelope stage (~67% width) */}
        <div className="leaf grid min-w-0 content-start gap-4 bg-[var(--stage)] p-3.5 sm:gap-5 sm:p-[var(--pad)] lg:col-span-8">
          <div
            data-demo-box="fold-dialog"
            className="grid min-w-0 gap-4 border border-[var(--rule-strong)] bg-[var(--sheet)] p-3.5 sm:gap-5 sm:p-8"
          >
            {/* Architectural folded envelope face */}
            <div className="relative border border-[var(--rule-strong)] bg-[var(--paper)] p-3.5 sm:p-7">
              <svg
                aria-hidden="true"
                viewBox="0 0 640 200"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                <polyline
                  points="0,0 320,108 640,0"
                  fill="none"
                  stroke="var(--rule-strong)"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                />
                <line
                  x1="0"
                  y1="200"
                  x2="255"
                  y2="86"
                  stroke="var(--rule)"
                  strokeWidth="1"
                  strokeDasharray="5 5"
                />
                <line
                  x1="640"
                  y1="200"
                  x2="385"
                  y2="86"
                  stroke="var(--rule)"
                  strokeWidth="1"
                  strokeDasharray="5 5"
                />
              </svg>

              <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-mono text-[0.7rem] uppercase tracking-[0.06em] text-ink-2">
                    DISPATCH 14 · ECHIZEN MILL TO KYOTO BINDERY
                  </p>
                  <p className="text-xl font-semibold tracking-[-0.025em] text-ink sm:text-2xl">
                    Winter Kozo Proofing Letter
                  </p>
                </div>
                <span className="border border-[var(--rule-strong)] bg-[var(--fold-back)] px-2.5 py-1 font-mono text-[0.68rem] uppercase text-[var(--fold-on-back)]">
                  SEALED FOLIO
                </span>
              </div>

              <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--rule)] pt-3.5 sm:mt-8 sm:gap-3 sm:pt-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <FoldButton
                    variant="primary"
                    onClick={() => setLetterOpen(true)}
                    data-testid="open-controlled-dialog"
                  >
                    <MailOpen className="h-4 w-4" aria-hidden="true" />
                    <span>Open letter folio</span>
                  </FoldButton>

                  <FoldDialog
                    title="Telegram receipt · Lot 19"
                    kicker="Uncontrolled FoldDialog"
                    tone="surface"
                    speed={speed}
                    footerHint="Escape or backdrop closes and returns focus"
                    trigger={
                      <FoldButton
                        variant="secondary"
                        data-testid="open-uncontrolled-dialog"
                      >
                        Uncontrolled telegram
                      </FoldButton>
                    }
                  >
                    <p className="t-small text-ink-2">
                      This second sheet manages its own open state through the{" "}
                      <code>trigger</code> prop. Closing it returns focus straight to the button
                      that opened it.
                    </p>
                  </FoldDialog>
                </div>

                <span className="hidden font-mono text-[0.68rem] uppercase text-ink-2 sm:inline">
                  Focus trap · Scroll lock · LIFO Escape
                </span>
              </div>
            </div>

            {/* Controlled letter FoldDialog with dynamic postscript + stacked confirmation */}
            <FoldDialog
              open={letterOpen}
              onOpenChange={setLetterOpen}
              title="Winter Kozo Proofing Letter"
              kicker="Folio 14 · Controlled FoldDialog"
              tone="surface"
              speed={speed}
              footerHint="Escape closes the top sheet first"
            >
              <div className="space-y-4">
                <p className="text-ink-2">
                  The winter vat of unbleached kozo finished drying on cedar boards this morning.
                  Twelve quires are cut square at 78 gsm and ready for folding into the autumn
                  timetable.
                </p>

                <div className="flex flex-wrap gap-2">
                  <FoldButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowPostscript((v) => !v)}
                    data-testid="dialog-toggle-extra"
                    className="text-xs"
                  >
                    {showPostscript ? "Fold away postscript" : "Add shipping postscript"}
                  </FoldButton>
                  <FoldButton
                    variant="primary"
                    size="sm"
                    onClick={() => setConfirmOpen(true)}
                    data-testid="open-stacked-dialog"
                    className="text-xs"
                  >
                    Open stacked seal check
                  </FoldButton>
                </div>

                {showPostscript && (
                  <div
                    data-testid="dialog-extra-body"
                    className="border border-[var(--rule)] bg-[var(--stage)] p-3.5 t-small text-ink-2"
                  >
                    Postscript: include two spare test strips from vat 03 so the bindery can score
                    both grain directions before trimming. The dialog grows smoothly in place while
                    open via ResizeObserver.
                  </div>
                )}
              </div>
            </FoldDialog>

            {/* Stacked confirmation FoldDialog testing LIFO Escape & ref-counted scroll lock */}
            <FoldDialog
              open={confirmOpen}
              onOpenChange={setConfirmOpen}
              title="Stacked seal confirmation"
              kicker="Top layer · LIFO Escape"
              tone="ochre"
              speed={speed}
              footerHint="Pressing Escape dismisses only this sheet"
            >
              <div className="space-y-4">
                <p className="t-small">
                  Two FoldDialogs are mounted at once. Pressing Escape closes only this upper slip,
                  leaving the underlying letter open and body scroll locked until the last sheet
                  folds away.
                </p>
                <FoldButton
                  variant="ink"
                  size="sm"
                  onClick={() => setConfirmOpen(false)}
                  data-testid="close-stacked-dialog"
                >
                  Seal and close top sheet
                </FoldButton>
              </div>
            </FoldDialog>
          </div>
        </div>

        {/* 4-col lacquer editorial caption */}
        <div className="leaf leaf-1 fold-corner flex min-w-0 flex-col justify-between gap-4 p-4 sm:gap-6 sm:p-[var(--pad)] lg:col-span-4">
          <div className="space-y-2 pr-6 sm:space-y-3">
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] opacity-80">
              {dialogSpec.number} · {dialogSpec.verb}
            </p>
            <h2 id="fold-dialog-title" className="t-title">
              {dialogSpec.name}
            </h2>
            <p className="opacity-90">{dialogSpec.summary}</p>
          </div>

          <dl className="grid grid-cols-2 gap-3 border-t border-current/25 pt-4 font-mono text-[0.7rem] uppercase">
            <div>
              <dt className="opacity-65">Stacking</dt>
              <dd className="mt-0.5 font-semibold">LIFO Escape</dd>
            </div>
            <div>
              <dt className="opacity-65">Body scroll</dt>
              <dd className="mt-0.5 font-semibold">Ref-counted</dd>
            </div>
          </dl>
        </div>

        <div className="leaf lg:col-span-12">
          <ReferenceDrawer spec={dialogSpec} speed={speed} />
        </div>
      </section>

      {/* SCENE 04: FoldMenu — Full-width 12-col pocket-map workbench */}
      <section id="fold-menu" aria-labelledby="fold-menu-title" className="frame scroll-mt-20">
        <div className="leaf grid min-w-0 gap-3.5 p-4 sm:gap-5 sm:p-[var(--pad)]">
          <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
            <div className="max-w-[56ch]">
              <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2">
                {menuSpec.number} · {menuSpec.verb}
              </p>
              <h2 id="fold-menu-title" className="t-title mt-1">
                {menuSpec.name}
              </h2>
              <p className="mt-2 text-ink-2">{menuSpec.summary}</p>
            </div>

            <div className="font-mono text-xs text-ink-2">
              Active sheet:{" "}
              <strong data-testid="menu-selected-readout" className="text-ink">
                {activeDistrict.name} · {activeStock.label}
              </strong>
            </div>
          </div>

          {/* 12-col pocket-map workbench with two real sibling FoldMenus */}
          <div
            data-demo-box="fold-menu"
            className="grid min-w-0 gap-3.5 border border-[var(--rule-strong)] bg-[var(--stage)] p-3.5 sm:gap-5 sm:p-6"
          >
            {/* Top control rail holding two sibling menus */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--rule)] pb-3 sm:gap-3 sm:pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <FoldMenu
                  label={`District: ${activeDistrict.name}`}
                  variant="ink"
                  tone="surface"
                  speed={speed}
                  items={(Object.keys(DISTRICTS) as DistrictKey[]).map((key) => ({
                    id: key,
                    label: `${DISTRICTS[key].name} (${DISTRICTS[key].prefecture})`,
                    detail: DISTRICTS[key].coords,
                    onSelect: () => setDistrict(key),
                  }))}
                />

                <FoldMenu
                  label={`Stock: ${activeStock.label.split(" ")[0]}`}
                  variant="secondary"
                  tone="surface"
                  speed={speed}
                  items={STOCK_CHOICES.map((stock) => ({
                    id: stock.id,
                    label: stock.label,
                    detail: stock.detail,
                    onSelect: () => setStockId(stock.id),
                  }))}
                />
              </div>

              <span className="hidden font-mono text-[0.7rem] uppercase text-ink-2 sm:inline">
                Arrow keys · Home / End · Escape returns focus
              </span>
            </div>

            {/* Folded pocket map body updating live from both menus */}
            <div className="grid gap-3.5 sm:gap-4 lg:grid-cols-12">
              <div className="relative border border-[var(--rule-strong)] bg-[var(--sheet)] p-3 sm:p-4 lg:col-span-7">
                <svg
                  viewBox="0 0 480 240"
                  role="img"
                  aria-label={`Pocket map pin pointing to ${activeDistrict.name}, ${activeDistrict.prefecture}`}
                  className="h-32 w-full sm:h-52"
                >
                  {/* 4x2 pocket-map fold creases */}
                  <rect x="0" y="0" width="480" height="240" fill="var(--paper)" />
                  <line x1="120" y1="0" x2="120" y2="240" stroke="var(--rule)" strokeWidth="1" />
                  <line x1="240" y1="0" x2="240" y2="240" stroke="var(--rule-strong)" strokeWidth="1.2" />
                  <line x1="360" y1="0" x2="360" y2="240" stroke="var(--rule)" strokeWidth="1" />
                  <line x1="0" y1="120" x2="480" y2="120" stroke="var(--rule-strong)" strokeWidth="1.2" />

                  {/* Stylized topographic contour lines */}
                  <polyline
                    points="24,188 112,162 184,88 294,128 382,196 458,154"
                    fill="none"
                    stroke="var(--fold-back)"
                    strokeWidth="2.5"
                  />
                  <polyline
                    points="18,62 128,48 220,76 340,42 464,86"
                    fill="none"
                    stroke="var(--rule)"
                    strokeDasharray="4 4"
                    strokeWidth="1.2"
                  />

                  {/* All 4 mill district markers */}
                  {(Object.keys(DISTRICTS) as DistrictKey[]).map((key) => {
                    const d = DISTRICTS[key];
                    const selected = key === district;
                    return (
                      <g key={key}>
                        <rect
                          x={d.gridCell.x - (selected ? 8 : 5)}
                          y={d.gridCell.y - (selected ? 8 : 5)}
                          width={selected ? 16 : 10}
                          height={selected ? 16 : 10}
                          fill={selected ? "var(--accent)" : "var(--sheet)"}
                          stroke="var(--ink)"
                          strokeWidth={selected ? "1.8" : "1.2"}
                        />
                        <text
                          x={d.gridCell.x + 14}
                          y={d.gridCell.y + 4}
                          fill="var(--ink)"
                          fontSize="11"
                          fontFamily="monospace"
                          fontWeight={selected ? "700" : "400"}
                        >
                          {d.name.toUpperCase()}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="flex flex-col justify-between gap-4 border border-[var(--rule)] bg-[var(--sheet)] p-4 sm:p-5 lg:col-span-5">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-mono text-[0.7rem] uppercase text-ink-2">
                    <MapPin className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                    <span>
                      {activeDistrict.prefecture} · {activeDistrict.coords}
                    </span>
                  </div>
                  <p className="text-xl font-semibold tracking-[-0.025em] text-ink">
                    {activeDistrict.name} Mill Sheet
                  </p>
                  <p className="t-small text-ink-2">{activeDistrict.note}</p>
                </div>

                <dl className="fold-seam grid grid-cols-2 gap-3 pt-3 font-mono text-xs">
                  <div>
                    <dt className="text-[0.65rem] uppercase text-ink-2">Water source</dt>
                    <dd className="mt-0.5 font-semibold text-ink">{activeDistrict.river}</dd>
                  </div>
                  <div>
                    <dt className="text-[0.65rem] uppercase text-ink-2">Selected stock</dt>
                    <dd className="mt-0.5 font-semibold text-ink">{activeStock.label}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>

          <ReferenceDrawer spec={menuSpec} speed={speed} />
        </div>
      </section>

      {/* SCENE 05: FoldTabs — 4 left caption / 8 right 4-leaf leporello specimen book */}
      <section
        id="fold-tabs"
        aria-labelledby="fold-tabs-title"
        className="frame scroll-mt-20 lg:grid-cols-12"
      >
        <div className="leaf flex min-w-0 flex-col justify-between gap-4 p-4 sm:gap-6 sm:p-[var(--pad)] lg:col-span-4">
          <div className="space-y-2 sm:space-y-3">
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2">
              {tabsSpec.number} · {tabsSpec.verb}
            </p>
            <h2 id="fold-tabs-title" className="t-title">
              {tabsSpec.name}
            </h2>
            <p className="text-ink-2">{tabsSpec.summary}</p>
          </div>

          <div className="hidden border-t border-[var(--rule)] pt-4 font-mono text-[0.7rem] uppercase text-ink-2 sm:block">
            Use Left / Right arrows across the four leporello leaves; hidden leaves stay inert.
          </div>
        </div>

        {/* 8-col leporello book stage (~67% width) */}
        <div className="leaf grid min-w-0 content-start gap-4 bg-[var(--stage)] p-3.5 sm:gap-5 sm:p-[var(--pad)] lg:col-span-8">
          <div data-demo-box="fold-tabs" className="min-w-0">
            <FoldTabs
              label="Leporello fibre specimen book"
              defaultValue="kozo"
              tone="surface"
              speed={speed}
              items={[
                {
                  id: "kozo",
                  code: "01",
                  label: "Kozo",
                  panel: (
                    <div className="grid gap-4 sm:grid-cols-12">
                      <div className="space-y-2 sm:col-span-8">
                        <p className="font-mono text-[0.7rem] uppercase text-ink-2">
                          Leaf 01 · Broussonetia papyrifera
                        </p>
                        <h3 className="text-xl font-semibold tracking-[-0.025em]">
                          Long bast fibre for repeated creases
                        </h3>
                        <p className="t-small text-ink-2">
                          Kozo strands run up to ten millimetres long. Sheets folded and unfolded
                          hundreds of times hold their hinge line without tearing along the spine.
                        </p>
                      </div>
                      <dl className="grid grid-cols-2 gap-3 border-t border-[var(--rule)] pt-3 font-mono text-xs sm:col-span-4 sm:grid-cols-1 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                        <div>
                          <dt className="text-[0.65rem] uppercase text-ink-2">Weight</dt>
                          <dd className="font-semibold">78 gsm</dd>
                        </div>
                        <div>
                          <dt className="text-[0.65rem] uppercase text-ink-2">Fold endurance</dt>
                          <dd className="font-semibold">3,200 cycles</dd>
                        </div>
                      </dl>
                    </div>
                  ),
                },
                {
                  id: "mitsumata",
                  code: "02",
                  label: "Mitsumata",
                  panel: (
                    <div className="grid gap-4 sm:grid-cols-12">
                      <div className="space-y-2 sm:col-span-8">
                        <p className="font-mono text-[0.7rem] uppercase text-ink-2">
                          Leaf 02 · Edgeworthia chrysantha
                        </p>
                        <h3 className="text-xl font-semibold tracking-[-0.025em]">
                          Fine satin grain for dense typography
                        </h3>
                        <p className="t-small text-ink-2">
                          Shorter, softer bast fibres lay flat into a smooth warm sheet. Favoured
                          for pocket reference tables, banknotes, and letterpress editions.
                        </p>
                      </div>
                      <dl className="grid grid-cols-2 gap-3 border-t border-[var(--rule)] pt-3 font-mono text-xs sm:col-span-4 sm:grid-cols-1 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                        <div>
                          <dt className="text-[0.65rem] uppercase text-ink-2">Weight</dt>
                          <dd className="font-semibold">64 gsm</dd>
                        </div>
                        <div>
                          <dt className="text-[0.65rem] uppercase text-ink-2">Surface</dt>
                          <dd className="font-semibold">Calendered</dd>
                        </div>
                      </dl>
                    </div>
                  ),
                },
                {
                  id: "gampi",
                  code: "03",
                  label: "Gampi",
                  panel: (
                    <div className="grid gap-4 sm:grid-cols-12">
                      <div className="space-y-2 sm:col-span-8">
                        <p className="font-mono text-[0.7rem] uppercase text-ink-2">
                          Leaf 03 · Wikstroemia sikokiana
                        </p>
                        <h3 className="text-xl font-semibold tracking-[-0.025em]">
                          Wild mountain shrub with natural gloss
                        </h3>
                        <p className="t-small text-ink-2">
                          Gampi resists ink feathering without extra sizing. Its tight fibre wall
                          gives crisp optical contrast under sharp crease lighting.
                        </p>
                      </div>
                      <dl className="grid grid-cols-2 gap-3 border-t border-[var(--rule)] pt-3 font-mono text-xs sm:col-span-4 sm:grid-cols-1 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                        <div>
                          <dt className="text-[0.65rem] uppercase text-ink-2">Weight</dt>
                          <dd className="font-semibold">42 gsm</dd>
                        </div>
                        <div>
                          <dt className="text-[0.65rem] uppercase text-ink-2">Sizing</dt>
                          <dd className="font-semibold">Natural mucilage</dd>
                        </div>
                      </dl>
                    </div>
                  ),
                },
                {
                  id: "inert-check",
                  code: "04",
                  label: "Hidden leaf",
                  panel: (
                    <div className="space-y-3">
                      <p className="font-mono text-[0.7rem] uppercase text-ink-2">
                        Leaf 04 · Accessibility & inert handoff
                      </p>
                      <p className="t-small text-ink-2">
                        When another leaf is selected, this panel receives the{" "}
                        <code>inert</code> attribute so the link below is completely skipped by
                        keyboard Tab traversal.
                      </p>
                      <a
                        href="#fold-accordion"
                        data-testid="hidden-tab-link"
                        className="inline-block border border-[var(--rule-strong)] px-3 py-1.5 font-mono text-xs underline-offset-4 hover:underline"
                      >
                        Jump to timetable scene
                      </a>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </div>

        <div className="leaf lg:col-span-12">
          <ReferenceDrawer spec={tabsSpec} speed={speed} />
        </div>
      </section>

      {/* SCENE 06: FoldAccordion — Full-width 12-col pleated timetable */}
      <section id="fold-accordion" aria-labelledby="fold-accordion-title" className="frame scroll-mt-20">
        <div className="leaf grid min-w-0 gap-3.5 p-4 sm:gap-5 sm:p-[var(--pad)]">
          <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
            <div className="max-w-[58ch]">
              <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2">
                {accordionSpec.number} · {accordionSpec.verb}
              </p>
              <h2 id="fold-accordion-title" className="t-title mt-1">
                {accordionSpec.name}
              </h2>
              <p className="mt-2 text-ink-2">{accordionSpec.summary}</p>
            </div>
            <span className="hidden border border-[var(--rule)] bg-[var(--stage)] px-3 py-1.5 font-mono text-[0.7rem] uppercase text-ink-2 sm:inline-block">
              Seto Inland Timetable · 4 pleated rows
            </span>
          </div>

          <div
            data-demo-box="fold-accordion"
            className="min-w-0 border border-[var(--rule-strong)] bg-[var(--stage)] p-2.5 sm:p-6"
          >
            <FoldAccordion
              defaultOpenId="departure-0812"
              speed={speed}
              items={[
                {
                  id: "departure-0812",
                  code: "08:12",
                  title: "Takamatsu to Miyanoura (Asahi Ferry)",
                  summary: "Berth 02 · 50 min crossing",
                  content: (
                    <div className="space-y-3 sm:space-y-4">
                      <div className="grid grid-cols-3 gap-2 font-mono text-[0.7rem] sm:gap-3 sm:text-xs">
                        <div className="border border-[var(--rule)] bg-[var(--stage)] p-2 sm:p-3">
                          <span className="block text-[0.62rem] uppercase text-ink-2 sm:text-[0.65rem]">Boarding</span>
                          <strong className="mt-0.5 block text-ink">07:55 Pier 02</strong>
                        </div>
                        <div className="border border-[var(--rule)] bg-[var(--stage)] p-2 sm:p-3">
                          <span className="block text-[0.62rem] uppercase text-ink-2 sm:text-[0.65rem]">Cargo deck</span>
                          <strong className="mt-0.5 block text-ink">Bikes &amp; crates</strong>
                        </div>
                        <div className="border border-[var(--rule)] bg-[var(--stage)] p-2 sm:p-3">
                          <span className="block text-[0.62rem] uppercase text-ink-2 sm:text-[0.65rem]">Arrival</span>
                          <strong className="mt-0.5 block text-ink">09:02 Miyanoura</strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <FoldButton
                          variant="secondary"
                          size="sm"
                          onClick={() => setShowConnectingStops((v) => !v)}
                          data-testid="accordion-grow-btn"
                          className="text-xs"
                        >
                          {showConnectingStops ? (
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {showConnectingStops
                              ? "Hide connecting island stops"
                              : "Add connecting island stops"}
                          </span>
                        </FoldButton>
                        <span className="font-mono text-[0.7rem] text-ink-2">
                          Tests ResizeObserver height adjustment while open
                        </span>
                      </div>

                      {showConnectingStops && (
                        <div
                          data-testid="accordion-extra-lines"
                          className="grid gap-2 border-t border-[var(--rule)] pt-3 font-mono text-xs text-ink-2 sm:grid-cols-2"
                        >
                          <p>09:20 · Miyanoura to Uno Port (20 min local shuttle)</p>
                          <p>10:15 · Honmura Pier to Teshima Ieura (25 min high-speed)</p>
                          <p>11:40 · Ieura to Shodoshima Tonosho (35 min coastal run)</p>
                          <p>13:10 · Return post boat to Takamatsu Sunport</p>
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  id: "departure-1014",
                  code: "10:14",
                  title: "Takamatsu to Ogijima & Megijima",
                  summary: "Berth 01 · Island post run",
                  content: (
                    <div className="space-y-3 t-small text-ink-2">
                      <p>
                        Calls at Megijima at 10:34 and Ogijima at 10:54. Collapsed rows carry{" "}
                        <code>inert</code> so focusable links inside never trap keyboard users.
                      </p>
                      <a
                        href="#fold-field"
                        data-testid="hidden-accordion-link"
                        className="inline-block border border-[var(--rule-strong)] px-3 py-1 font-mono text-xs text-ink underline-offset-4 hover:underline"
                      >
                        Jump to dispatch slip
                      </a>
                    </div>
                  ),
                },
                {
                  id: "departure-1240",
                  code: "12:40",
                  title: "Midday freight & press crate transfer via Shodoshima Sakate",
                  summary: "Berth 04 · Heavy freight",
                  content: (
                    <p className="t-small text-ink-2">
                      Palletized kozo stock loads 25 minutes before departure. Check bills of lading
                      at the harbor office counter before boarding.
                    </p>
                  ),
                },
                {
                  id: "departure-1650",
                  code: "16:50",
                  title:
                    "Late afternoon winter schedule with extra deck wrapping for wet sea spray across the eastern channel",
                  summary: "Berth 02 · Long wrapping title check",
                  content: (
                    <p className="t-small text-ink-2">
                      Long headers wrap cleanly onto multiple lines at 390 px without clipping the
                      chevron or widening the table beyond the viewport.
                    </p>
                  ),
                },
              ]}
            />
          </div>

          <ReferenceDrawer spec={accordionSpec} speed={speed} />
        </div>
      </section>
    </>
  );
}
