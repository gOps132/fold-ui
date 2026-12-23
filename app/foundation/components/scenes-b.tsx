"use client";

import * as React from "react";
import { MailOpen, MapPin, Minus, Plus } from "lucide-react";
import { FoldAccordion } from "@/registry/fold-ui/fold-accordion/fold-accordion";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldDialog } from "@/registry/fold-ui/fold-dialog/fold-dialog";
import { FoldMenu } from "@/registry/fold-ui/fold-menu/fold-menu";
import { FoldTabs } from "@/registry/fold-ui/fold-tabs/fold-tabs";
import { Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { COMPONENT_SPECS } from "./data";
import {
  ReferencePanel,
  ReferenceToggle,
  useReferenceDrawer,
} from "./reference-drawer";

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
    gridCell: { x: 670, y: 196 },
    note: "Cold snowmelt stream; winter-harvested kozo beaten on granite blocks.",
  },
  mino: {
    name: "Mino",
    prefecture: "Gifu",
    coords: "35.54 N · 136.91 E",
    river: "Nagara River",
    gridCell: { x: 960, y: 248 },
    note: "Even fibre scatter from four-way sugeta screen shaking; crisp fold memory.",
  },
  kurotani: {
    name: "Kurotani",
    prefecture: "Kyoto",
    coords: "35.33 N · 135.38 E",
    river: "Kurotani Valley",
    gridCell: { x: 540, y: 404 },
    note: "Thick unbleached sheets dried on cedar boards in mountain shade.",
  },
  tosa: {
    name: "Tosa",
    prefecture: "Kochi",
    coords: "33.55 N · 133.43 E",
    river: "Niyodo River",
    gridCell: { x: 890, y: 442 },
    note: "Translucent tengujo tissue alongside heavy dyed cover stocks.",
  },
};

const STOCK_CHOICES = [
  { id: "kozo-78", label: "Unbleached kozo 78 gsm", detail: "Natural cream, crisp crease" },
  { id: "mitsumata-64", label: "Mitsumata satin 64 gsm", detail: "Smooth face for small type" },
  { id: "gampi-42", label: "Gampi glazed 42 gsm", detail: "Dense sheen, water resistant" },
] as const;

/**
 * Scenes 03 to 06, each on its own contrasting full-frame ground:
 * - Scene 03 (FoldDialog): leaf-3 ground with one large sealed envelope
 * - Scene 04 (FoldMenu): --stage edge-to-edge folded pocket map
 * - Scene 05 (FoldTabs): leaf-2 ground with a full-width leporello specimen book
 * - Scene 06 (FoldAccordion): --sheet bright paper with a giant-time ferry timetable
 */
export function ScenesB({ speed }: ScenesBProps) {
  const [letterOpen, setLetterOpen] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [showPostscript, setShowPostscript] = React.useState(false);

  const [district, setDistrict] = React.useState<DistrictKey>("echizen");
  const [stockId, setStockId] = React.useState<string>("kozo-78");

  const [showConnectingStops, setShowConnectingStops] = React.useState(false);

  const dialogSpec = COMPONENT_SPECS["fold-dialog"];
  const menuSpec = COMPONENT_SPECS["fold-menu"];
  const tabsSpec = COMPONENT_SPECS["fold-tabs"];
  const accordionSpec = COMPONENT_SPECS["fold-accordion"];

  const dialogRef = useReferenceDrawer(dialogSpec.id);
  const menuRef = useReferenceDrawer(menuSpec.id);
  const tabsRef = useReferenceDrawer(tabsSpec.id);
  const accordionRef = useReferenceDrawer(accordionSpec.id);

  const activeDistrict = DISTRICTS[district];
  const activeStock =
    STOCK_CHOICES.find((s) => s.id === stockId) ?? STOCK_CHOICES[0];

  return (
    <>
      {/* SCENE 03: FoldDialog — Full-frame celadon/third-dye block with one large envelope */}
      <section id="fold-dialog" aria-labelledby="fold-dialog-title" className="frame scroll-mt-20">
        <div className="leaf leaf-3 flex min-w-0 flex-col justify-between gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:min-h-[84svh] lg:px-14 lg:py-14">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-[46ch] space-y-2">
              <h2
                id="fold-dialog-title"
                className="font-semibold tracking-[-0.035em]"
                style={{ fontSize: "clamp(2rem, 3.8vw, 3.25rem)", lineHeight: 1.04 }}
              >
                {dialogSpec.name}
              </h2>
              <p className="text-base opacity-90 sm:text-lg">{dialogSpec.summary}</p>
            </div>
            <ReferenceToggle
              specId={dialogSpec.id}
              open={dialogRef.open}
              panelId={dialogRef.panelId}
              onToggle={dialogRef.toggle}
            />
          </div>

          {/* Dominant object: one large sealed envelope filling ~66% of the frame */}
          <div
            data-demo-box="fold-dialog"
            className="mx-auto flex w-full max-w-[52rem] flex-col gap-5 py-2 lg:w-[68%]"
          >
            <Sheet
              tone="surface"
              className="relative min-h-[21rem] w-full overflow-hidden border border-[var(--rule-strong)] sm:min-h-[25rem]"
            >
              {/* Tactile triangular envelope flap and diagonal pocket creases */}
              <svg
                aria-hidden="true"
                viewBox="0 0 800 380"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                <polygon
                  points="0,0 800,0 400,192"
                  fill="var(--stage)"
                  fillOpacity="0.88"
                />
                <polyline
                  points="0,0 400,192 800,0"
                  fill="none"
                  stroke="var(--rule-strong)"
                  strokeOpacity="0.65"
                  strokeWidth="1.5"
                />
                <line
                  x1="0"
                  y1="380"
                  x2="310"
                  y2="148"
                  stroke="var(--rule)"
                  strokeWidth="1.2"
                />
                <line
                  x1="800"
                  y1="380"
                  x2="490"
                  y2="148"
                  stroke="var(--rule)"
                  strokeWidth="1.2"
                />
              </svg>

              <div className="relative z-10 flex min-h-[21rem] flex-col justify-between p-6 sm:min-h-[25rem] sm:p-10">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <span className="text-sm font-medium text-ink-2">Echizen Mill to Kyoto Bindery</span>
                  <span className="text-sm text-ink-2">Winter vat</span>
                </div>

                {/* Central vermilion seal / primary open trigger */}
                <div className="my-auto flex flex-col items-center justify-center py-6 text-center">
                  <FoldButton
                    variant="primary"
                    size="lg"
                    onClick={() => setLetterOpen(true)}
                    data-testid="open-controlled-dialog"
                  >
                    <MailOpen className="h-5 w-5" aria-hidden="true" />
                    <span>Open letter</span>
                  </FoldButton>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[var(--rule)] pt-4">
                  <p className="text-xl font-semibold tracking-[-0.025em] text-ink sm:text-2xl">
                    Winter Kozo Proofing Letter
                  </p>
                  <span className="text-sm text-ink-2">Twelve square quires · 78 gsm</span>
                </div>
              </div>
            </Sheet>

            {/* Quiet secondary uncontrolled telegram dialog trigger */}
            <div className="flex justify-end">
              <FoldDialog
                title="Telegram receipt · Lot 19"
                tone="surface"
                speed={speed}
                footerHint="Press Escape or click outside to close"
                trigger={
                  <FoldButton
                    variant="secondary"
                    size="sm"
                    data-testid="open-uncontrolled-dialog"
                    className="text-sm"
                  >
                    Open telegram receipt
                  </FoldButton>
                }
              >
                <p className="text-base text-ink-2">
                  Lot 19 left Okamoto River mill by morning courier. Closing this sheet folds it
                  away and places keyboard focus back on the receipt trigger.
                </p>
              </FoldDialog>
            </div>

            {/* Controlled letter dialog with dynamic postscript and stacked seal check */}
            <FoldDialog
              open={letterOpen}
              onOpenChange={setLetterOpen}
              title="Winter Kozo Proofing Letter"
              tone="surface"
              speed={speed}
              footerHint="Press Escape or drag upward to fold shut"
            >
              <div className="space-y-5">
                <p className="text-base text-ink-2">
                  The winter vat of unbleached kozo finished drying on cedar boards this morning.
                  Twelve quires are cut square at 78 gsm and ready for folding into the autumn
                  timetable.
                </p>

                <div className="flex flex-wrap gap-2.5">
                  <FoldButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowPostscript((v) => !v)}
                    data-testid="dialog-toggle-extra"
                    className="text-sm"
                  >
                    {showPostscript ? "Fold away postscript" : "Add shipping postscript"}
                  </FoldButton>
                  <FoldButton
                    variant="primary"
                    size="sm"
                    onClick={() => setConfirmOpen(true)}
                    data-testid="open-stacked-dialog"
                    className="text-sm"
                  >
                    Open seal check
                  </FoldButton>
                </div>

                {showPostscript && (
                  <div
                    data-testid="dialog-extra-body"
                    className="border border-[var(--rule)] bg-[var(--stage)] p-4 text-sm text-ink-2"
                  >
                    Postscript: include two spare test strips from vat 03 so the bindery can score
                    both grain directions before trimming.
                  </div>
                )}
              </div>
            </FoldDialog>

            {/* Stacked confirmation dialog */}
            <FoldDialog
              open={confirmOpen}
              onOpenChange={setConfirmOpen}
              title="Wax seal check"
              tone="ochre"
              speed={speed}
              footerHint="Pressing Escape closes this sheet first"
            >
              <div className="space-y-4">
                <p className="text-base">
                  Two sheets are open at once. Dismissing this upper slip returns you to the letter
                  underneath while keeping the background page steady.
                </p>
                <FoldButton
                  variant="ink"
                  size="sm"
                  onClick={() => setConfirmOpen(false)}
                  data-testid="close-stacked-dialog"
                  className="text-sm"
                >
                  Seal and close top sheet
                </FoldButton>
              </div>
            </FoldDialog>
          </div>

          <ReferencePanel
            spec={dialogSpec}
            open={dialogRef.open}
            hashId={dialogRef.hashId}
            panelId={dialogRef.panelId}
            anchorRef={dialogRef.anchorRef}
            onOpen={() => dialogRef.setOpen(true)}
            speed={speed}
          />
        </div>
      </section>

      {/* SCENE 04: FoldMenu — Full-bleed folded pocket map filling the entire block */}
      <section id="fold-menu" aria-labelledby="fold-menu-title" className="frame scroll-mt-20">
        <div
          data-demo-box="fold-menu"
          className="leaf relative flex min-w-0 flex-col justify-between bg-[var(--stage)] px-5 py-8 sm:px-8 sm:py-12 lg:min-h-[86svh] lg:px-14 lg:py-14"
        >
          {/* Full-bleed architectural folded pocket map covering the entire block */}
          <svg
            viewBox="0 0 1200 660"
            preserveAspectRatio="xMidYMid slice"
            role="img"
            aria-label={`Folded pocket map centred on ${activeDistrict.name}, ${activeDistrict.prefecture}`}
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {/* Subtle alternate folded-panel shading (4x2 map sheet) */}
            <rect x="0" y="0" width="300" height="330" fill="var(--stage)" />
            <rect x="300" y="0" width="300" height="330" fill="var(--sheet)" fillOpacity="0.65" />
            <rect x="600" y="0" width="300" height="330" fill="var(--stage)" />
            <rect x="900" y="0" width="300" height="330" fill="var(--sheet)" fillOpacity="0.6" />
            <rect x="0" y="330" width="300" height="330" fill="var(--sheet)" fillOpacity="0.6" />
            <rect x="300" y="330" width="300" height="330" fill="var(--stage)" />
            <rect x="600" y="330" width="300" height="330" fill="var(--sheet)" fillOpacity="0.65" />
            <rect x="900" y="330" width="300" height="330" fill="var(--stage)" />

            {/* Soft architectural pocket-map fold creases */}
            <line x1="300" y1="0" x2="300" y2="660" stroke="var(--rule)" strokeWidth="1" />
            <line x1="600" y1="0" x2="600" y2="660" stroke="var(--rule)" strokeWidth="1.2" />
            <line x1="900" y1="0" x2="900" y2="660" stroke="var(--rule)" strokeWidth="1" />
            <line x1="0" y1="330" x2="1200" y2="330" stroke="var(--rule)" strokeWidth="1.2" />

            {/* Topographic river & ridge paths strictly in the open right map basin */}
            <polyline
              points="540,404 670,196 820,224 960,248 1120,214 1200,228"
              fill="none"
              stroke="var(--block-1)"
              strokeOpacity="0.52"
              strokeWidth="2.4"
            />
            <polyline
              points="540,404 715,436 890,442 1060,418 1200,450"
              fill="none"
              stroke="var(--block-1)"
              strokeOpacity="0.38"
              strokeWidth="1.8"
            />
            <polyline
              points="480,126 650,148 870,132 1090,158 1200,140"
              fill="none"
              stroke="var(--rule-strong)"
              strokeOpacity="0.28"
              strokeDasharray="6 6"
              strokeWidth="1.2"
            />

            {/* Subtle crosshair over active mill district */}
            <line
              x1={activeDistrict.gridCell.x}
              y1="0"
              x2={activeDistrict.gridCell.x}
              y2="520"
              stroke="var(--accent)"
              strokeOpacity="0.24"
              strokeWidth="1"
            />
            <line
              x1="460"
              y1={activeDistrict.gridCell.y}
              x2="1200"
              y2={activeDistrict.gridCell.y}
              stroke="var(--accent)"
              strokeOpacity="0.24"
              strokeWidth="1"
            />

            {/* Mill district pins */}
            {(Object.keys(DISTRICTS) as DistrictKey[]).map((key) => {
              const d = DISTRICTS[key];
              const selected = key === district;
              return (
                <g key={key}>
                  {selected && (
                    <rect
                      x={d.gridCell.x - 16}
                      y={d.gridCell.y - 16}
                      width="32"
                      height="32"
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="1.8"
                    />
                  )}
                  <rect
                    x={d.gridCell.x - (selected ? 8 : 5)}
                    y={d.gridCell.y - (selected ? 8 : 5)}
                    width={selected ? 16 : 10}
                    height={selected ? 16 : 10}
                    fill={selected ? "var(--accent)" : "var(--sheet)"}
                    stroke="var(--ink)"
                    strokeWidth={selected ? "2" : "1.4"}
                  />
                  <text
                    x={d.gridCell.x + 22}
                    y={d.gridCell.y + 5}
                    fill="var(--ink)"
                    fontSize="16"
                    fontWeight={selected ? "700" : "500"}
                  >
                    {d.name}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Top area: scene header + triggers sitting in the upper-left open paper margin */}
          <div className="relative z-20 space-y-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-[44ch] space-y-2">
                <h2
                  id="fold-menu-title"
                  className="font-semibold tracking-[-0.035em] text-ink"
                  style={{ fontSize: "clamp(2rem, 3.8vw, 3.25rem)", lineHeight: 1.04 }}
                >
                  {menuSpec.name}
                </h2>
                <p className="text-base text-ink-2 sm:text-lg">{menuSpec.summary}</p>
              </div>
              <ReferenceToggle
                specId={menuSpec.id}
                open={menuRef.open}
                panelId={menuRef.panelId}
                onToggle={menuRef.toggle}
              />
            </div>

            {/* Menu triggers positioned high enough that open slips drop into clear open space */}
            <div className="flex flex-wrap items-start gap-3 pb-44 sm:pb-56">
              <FoldMenu
                label={`District: ${activeDistrict.name}`}
                variant="ink"
                tone="surface"
                speed={speed}
                panelClassName="w-72 sm:w-80"
                items={(Object.keys(DISTRICTS) as DistrictKey[]).map((key) => ({
                  id: key,
                  label: `${DISTRICTS[key].name} (${DISTRICTS[key].prefecture})`,
                  detail: DISTRICTS[key].river,
                  onSelect: () => setDistrict(key),
                }))}
              />

              <FoldMenu
                label={`Stock: ${activeStock.label.split(" ")[0]}`}
                variant="secondary"
                tone="surface"
                speed={speed}
                panelClassName="w-72 sm:w-80"
                items={STOCK_CHOICES.map((stock) => ({
                  id: stock.id,
                  label: stock.label,
                  detail: stock.detail,
                  onSelect: () => setStockId(stock.id),
                }))}
              />
            </div>
          </div>

          {/* Bottom map legend line (no nested cards, well below opened menu slip) */}
          <div className="relative z-10 flex flex-wrap items-end justify-between gap-6 border-t border-[var(--rule)] pt-5">
            <div className="max-w-[48ch] space-y-1">
              <p className="flex items-center gap-2 text-lg font-semibold tracking-[-0.02em] text-ink">
                <MapPin className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span data-testid="menu-selected-readout">
                  {activeDistrict.name} · {activeStock.label}
                </span>
              </p>
              <p className="text-base text-ink-2">{activeDistrict.note}</p>
            </div>

            <dl className="flex flex-wrap gap-6 text-sm">
              <div>
                <dt className="text-ink-2">Water</dt>
                <dd className="mt-0.5 font-semibold text-ink">{activeDistrict.river}</dd>
              </div>
              <div>
                <dt className="text-ink-2">Coordinates</dt>
                <dd className="mt-0.5 font-mono font-medium text-ink">{activeDistrict.coords}</dd>
              </div>
            </dl>
          </div>

          <ReferencePanel
            spec={menuSpec}
            open={menuRef.open}
            hashId={menuRef.hashId}
            panelId={menuRef.panelId}
            anchorRef={menuRef.anchorRef}
            onOpen={() => menuRef.setOpen(true)}
            speed={speed}
            className="relative z-10"
          />
        </div>
      </section>

      {/* SCENE 05: FoldTabs — Full-frame second-dye block with an open leporello book */}
      <section id="fold-tabs" aria-labelledby="fold-tabs-title" className="frame scroll-mt-20">
        <div className="leaf leaf-2 flex min-w-0 flex-col justify-between gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:min-h-[84svh] lg:px-14 lg:py-14">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-[46ch] space-y-2">
              <h2
                id="fold-tabs-title"
                className="font-semibold tracking-[-0.035em]"
                style={{ fontSize: "clamp(2rem, 3.8vw, 3.25rem)", lineHeight: 1.04 }}
              >
                {tabsSpec.name}
              </h2>
              <p className="text-base opacity-90 sm:text-lg">{tabsSpec.summary}</p>
            </div>
            <ReferenceToggle
              specId={tabsSpec.id}
              open={tabsRef.open}
              panelId={tabsRef.panelId}
              onToggle={tabsRef.toggle}
            />
          </div>

          {/* Open leporello book spanning the full frame */}
          <div data-demo-box="fold-tabs" className="min-w-0">
            <FoldTabs
              variant="leporello"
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
                    <div className="grid gap-8 lg:grid-cols-12">
                      <div className="space-y-4 lg:col-span-8">
                        <p className="text-sm font-medium text-ink-2">Broussonetia papyrifera</p>
                        <h3
                          className="font-semibold tracking-[-0.03em] text-ink"
                          style={{ fontSize: "clamp(1.65rem, 3vw, 2.5rem)", lineHeight: 1.08 }}
                        >
                          Long bast fibre built for repeated creases
                        </h3>
                        <p className="max-w-[52ch] text-base text-ink-2">
                          Mulberry bark strands run long and supple. Sheets folded and unfolded over
                          years hold a sharp hinge line without splitting along the spine.
                        </p>
                      </div>
                      <dl className="grid grid-cols-2 gap-6 border-t border-[var(--rule)] pt-5 text-sm lg:col-span-4 lg:grid-cols-1 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                        <div>
                          <dt className="text-ink-2">Weight</dt>
                          <dd className="mt-1 text-xl font-semibold text-ink">78 gsm</dd>
                        </div>
                        <div>
                          <dt className="text-ink-2">Grain</dt>
                          <dd className="mt-1 text-xl font-semibold text-ink">Long-grain bast</dd>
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
                    <div className="grid gap-8 lg:grid-cols-12">
                      <div className="space-y-4 lg:col-span-8">
                        <p className="text-sm font-medium text-ink-2">Edgeworthia chrysantha</p>
                        <h3
                          className="font-semibold tracking-[-0.03em] text-ink"
                          style={{ fontSize: "clamp(1.65rem, 3vw, 2.5rem)", lineHeight: 1.08 }}
                        >
                          Fine satin grain for dense typography
                        </h3>
                        <p className="max-w-[52ch] text-base text-ink-2">
                          Shorter, softer fibres settle into a smooth warm sheet favoured for pocket
                          timetables, banknotes, and letterpress folios.
                        </p>
                      </div>
                      <dl className="grid grid-cols-2 gap-6 border-t border-[var(--rule)] pt-5 text-sm lg:col-span-4 lg:grid-cols-1 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                        <div>
                          <dt className="text-ink-2">Weight</dt>
                          <dd className="mt-1 text-xl font-semibold text-ink">64 gsm</dd>
                        </div>
                        <div>
                          <dt className="text-ink-2">Finish</dt>
                          <dd className="mt-1 text-xl font-semibold text-ink">Calendered satin</dd>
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
                    <div className="grid gap-8 lg:grid-cols-12">
                      <div className="space-y-4 lg:col-span-8">
                        <p className="text-sm font-medium text-ink-2">Wikstroemia sikokiana</p>
                        <h3
                          className="font-semibold tracking-[-0.03em] text-ink"
                          style={{ fontSize: "clamp(1.65rem, 3vw, 2.5rem)", lineHeight: 1.08 }}
                        >
                          Wild mountain shrub with natural sheen
                        </h3>
                        <p className="max-w-[52ch] text-base text-ink-2">
                          Gampi resists ink feathering without extra sizing. Its dense fibre wall
                          gives crisp tonal contrast under shallow side lighting.
                        </p>
                      </div>
                      <dl className="grid grid-cols-2 gap-6 border-t border-[var(--rule)] pt-5 text-sm lg:col-span-4 lg:grid-cols-1 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                        <div>
                          <dt className="text-ink-2">Weight</dt>
                          <dd className="mt-1 text-xl font-semibold text-ink">42 gsm</dd>
                        </div>
                        <div>
                          <dt className="text-ink-2">Sizing</dt>
                          <dd className="mt-1 text-xl font-semibold text-ink">Natural mucilage</dd>
                        </div>
                      </dl>
                    </div>
                  ),
                },
                {
                  id: "inert-check",
                  code: "04",
                  label: "Tengujo",
                  panel: (
                    <div className="grid gap-8 lg:grid-cols-12">
                      <div className="space-y-4 lg:col-span-8">
                        <p className="text-sm font-medium text-ink-2">Tosa conservation tissue</p>
                        <h3
                          className="font-semibold tracking-[-0.03em] text-ink"
                          style={{ fontSize: "clamp(1.65rem, 3vw, 2.5rem)", lineHeight: 1.08 }}
                        >
                          Gossamer mending sheet beaten in clear river water
                        </h3>
                        <p className="max-w-[52ch] text-base text-ink-2">
                          Laid thin enough to read ink right through the fibre web, yet strong
                          enough to hinge archival plates and folded maps.
                        </p>
                      </div>
                      <div className="flex flex-col justify-between gap-4 border-t border-[var(--rule)] pt-5 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                        <div>
                          <p className="text-sm text-ink-2">Weight</p>
                          <p className="mt-1 text-xl font-semibold text-ink">12 gsm</p>
                        </div>
                        <a
                          href="#fold-accordion"
                          data-testid="hidden-tab-link"
                          className="inline-flex min-h-11 items-center justify-center border border-[var(--rule-strong)] px-4 text-sm font-medium text-ink underline-offset-4 hover:underline"
                        >
                          Read the ferry timetable
                        </a>
                      </div>
                    </div>
                  ),
                },
              ]}
            />
          </div>

          <ReferencePanel
            spec={tabsSpec}
            open={tabsRef.open}
            hashId={tabsRef.hashId}
            panelId={tabsRef.panelId}
            anchorRef={tabsRef.anchorRef}
            onOpen={() => tabsRef.setOpen(true)}
            speed={speed}
          />
        </div>
      </section>

      {/* SCENE 06: FoldAccordion — Full-frame paper block with giant-time timetable */}
      <section id="fold-accordion" aria-labelledby="fold-accordion-title" className="frame scroll-mt-20">
        <div className="leaf flex min-w-0 flex-col justify-between gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:min-h-[84svh] lg:px-14 lg:py-14">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-[46ch] space-y-2">
              <h2
                id="fold-accordion-title"
                className="font-semibold tracking-[-0.035em] text-ink"
                style={{ fontSize: "clamp(2rem, 3.8vw, 3.25rem)", lineHeight: 1.04 }}
              >
                {accordionSpec.name}
              </h2>
              <p className="text-base text-ink-2 sm:text-lg">{accordionSpec.summary}</p>
            </div>
            <ReferenceToggle
              specId={accordionSpec.id}
              open={accordionRef.open}
              panelId={accordionRef.panelId}
              onToggle={accordionRef.toggle}
            />
          </div>

          {/* Full-width timetable with large tabular times as the typography, no outer box */}
          <div data-demo-box="fold-accordion" className="min-w-0">
            <FoldAccordion
              variant="timetable"
              defaultOpenId="departure-0812"
              speed={speed}
              items={[
                {
                  id: "departure-0812",
                  code: "08:12",
                  title: "Takamatsu to Miyanoura (Asahi Ferry)",
                  summary: "Berth 02 · 50 min crossing",
                  content: (
                    <div className="space-y-5">
                      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <dt className="text-sm text-ink-2">Boarding</dt>
                          <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-ink">
                            07:55 · Pier 02
                          </dd>
                        </div>
                        <div>
                          <dt className="text-sm text-ink-2">Cargo deck</dt>
                          <dd className="mt-1 text-base font-semibold text-ink">
                            Bicycles and press crates
                          </dd>
                        </div>
                        <div>
                          <dt className="text-sm text-ink-2">Arrival</dt>
                          <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-ink">
                            09:02 · Miyanoura
                          </dd>
                        </div>
                      </dl>

                      <div>
                        <FoldButton
                          variant="secondary"
                          size="sm"
                          onClick={() => setShowConnectingStops((v) => !v)}
                          data-testid="accordion-grow-btn"
                          className="text-sm"
                        >
                          {showConnectingStops ? (
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>
                            {showConnectingStops
                              ? "Hide connecting island stops"
                              : "Add connecting island stops"}
                          </span>
                        </FoldButton>
                      </div>

                      {showConnectingStops && (
                        <div
                          data-testid="accordion-extra-lines"
                          className="grid gap-3 border-t border-[var(--rule)] pt-4 text-sm text-ink-2 sm:grid-cols-2"
                        >
                          <p>
                            <span className="font-mono font-medium tabular-nums text-ink">09:20</span>{" "}
                            Miyanoura to Uno Port (20 min local shuttle)
                          </p>
                          <p>
                            <span className="font-mono font-medium tabular-nums text-ink">10:15</span>{" "}
                            Honmura Pier to Teshima Ieura (25 min crossing)
                          </p>
                          <p>
                            <span className="font-mono font-medium tabular-nums text-ink">11:40</span>{" "}
                            Ieura to Shodoshima Tonosho (35 min coastal run)
                          </p>
                          <p>
                            <span className="font-mono font-medium tabular-nums text-ink">13:10</span>{" "}
                            Return post boat to Takamatsu Sunport
                          </p>
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  id: "departure-1014",
                  code: "10:14",
                  title: "Takamatsu to Ogijima and Megijima",
                  summary: "Berth 01 · Island post run",
                  content: (
                    <div className="flex flex-wrap items-center justify-between gap-4 text-base text-ink-2">
                      <p className="max-w-[54ch]">
                        Calls at Megijima at 10:34 and Ogijima at 10:54. Mail sacks and parcel
                        folios unload at the stone quay.
                      </p>
                      <a
                        href="#fold-field"
                        data-testid="hidden-accordion-link"
                        className="inline-flex min-h-11 items-center border border-[var(--rule-strong)] px-4 text-sm font-medium text-ink underline-offset-4 hover:underline"
                      >
                        Open dispatch slip
                      </a>
                    </div>
                  ),
                },
                {
                  id: "departure-1240",
                  code: "12:40",
                  title: "Midday freight and press crate transfer via Shodoshima Sakate",
                  summary: "Berth 04 · Heavy freight",
                  content: (
                    <p className="max-w-[56ch] text-base text-ink-2">
                      Palletized kozo stock loads 25 minutes before departure. Present bills of
                      lading at the harbor office counter before boarding.
                    </p>
                  ),
                },
                {
                  id: "departure-1650",
                  code: "16:50",
                  title:
                    "Late afternoon winter schedule with extra deck wrapping for wet sea spray across the eastern channel",
                  summary: "Berth 02 · Winter crossing",
                  content: (
                    <p className="max-w-[56ch] text-base text-ink-2">
                      Evening crossing slows through the eastern channel when north winds pick up;
                      bicycles load at Pier 02 fifteen minutes prior to departure.
                    </p>
                  ),
                },
              ]}
            />
          </div>

          <ReferencePanel
            spec={accordionSpec}
            open={accordionRef.open}
            hashId={accordionRef.hashId}
            panelId={accordionRef.panelId}
            anchorRef={accordionRef.anchorRef}
            onOpen={() => accordionRef.setOpen(true)}
            speed={speed}
          />
        </div>
      </section>
    </>
  );
}
