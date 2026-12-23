"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Compass, Layers, MapPin, RotateCw } from "lucide-react";
import type { ChainReport } from "@/registry/fold-ui/lib/fold-ui/origami/chain";
import { standardTarget, type OrigamiTarget } from "@/registry/fold-ui/lib/fold-ui/origami/morph";
import type { FoldStep } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import { Crease, Face, Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import {
  OrigamiFigure,
  type OrigamiFigureHandle,
} from "@/registry/fold-ui/origami-figure/origami-figure";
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
  COMPASS_SVG,
  FOLD_SYSTEMS,
  HERO_SPECIMENS,
  LEDGER_ENTRIES,
  MAP_EDITIONS,
  NAV_ITEMS,
  PAVILION_SVG,
  RIDGE_SVG,
  SCROLL_STAGES,
  type MapEdition,
} from "./editions";

/** Small cartographic elevation diagram for each edition's front face. */
function EditionPlanDiagram({ variant }: { variant: MapEdition["contourVariant"] }) {
  if (variant === "canal") {
    return (
      <svg
        viewBox="0 0 280 116"
        className="h-28 w-full border border-[var(--c-rule)] bg-[var(--c-ground)]/75"
        aria-hidden="true"
      >
        <path
          d="M0 32 H280 M0 64 H280 M0 96 H280 M70 0 V116 M140 0 V116 M210 0 V116"
          stroke="#bdb196"
          strokeWidth="0.8"
          strokeDasharray="3 3"
        />
        <path
          d="M12 88 C68 82, 92 48, 146 46 C200 44, 226 24, 272 28"
          fill="none"
          stroke="#1f463d"
          strokeWidth="4"
        />
        <path
          d="M12 96 C70 90, 96 56, 148 54 C202 52, 228 32, 272 36"
          fill="none"
          stroke="#16202a"
          strokeWidth="1.2"
        />
        <rect x="132" y="36" width="16" height="22" fill="#b83b2a" />
        <circle cx="70" cy="70" r="4" fill="#16202a" />
        <circle cx="210" cy="36" r="4" fill="#b83b2a" />
        <text x="12" y="20" fontSize="9" fontFamily="monospace" fill="#434b45">
          SHIRAKAWA SLUICE · +46m
        </text>
      </svg>
    );
  }
  if (variant === "pier") {
    return (
      <svg
        viewBox="0 0 280 116"
        className="h-28 w-full border border-[var(--c-rule)] bg-[var(--c-ground)]/75"
        aria-hidden="true"
      >
        <path
          d="M0 29 H280 M0 58 H280 M0 87 H280 M56 0 V116 M112 0 V116 M168 0 V116 M224 0 V116"
          stroke="#bdb196"
          strokeWidth="0.8"
          strokeDasharray="3 3"
        />
        <path
          d="M0 78 Q60 66 118 76 T236 62 L280 56 L280 116 L0 116 Z"
          fill="#a8c2b9"
          opacity="0.55"
        />
        <path
          d="M44 74 L44 38 L108 38 M154 70 L154 24 L224 24"
          fill="none"
          stroke="#16202a"
          strokeWidth="2.4"
        />
        <path
          d="M108 38 L154 24"
          fill="none"
          stroke="#b83b2a"
          strokeWidth="1.6"
          strokeDasharray="5 3"
        />
        <rect x="98" y="32" width="12" height="12" fill="#b83b2a" />
        <text x="12" y="20" fontSize="9" fontFamily="monospace" fill="#434b45">
          MIYANOURA BREAKWATER · 2.4m TIDE
        </text>
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 280 116"
      className="h-28 w-full border border-[var(--c-rule)] bg-[var(--c-ground)]/75"
      aria-hidden="true"
    >
      <path
        d="M0 38 H280 M0 76 H280 M70 0 V116 M140 0 V116 M210 0 V116"
        stroke="#bdb196"
        strokeWidth="0.8"
        strokeDasharray="3 3"
      />
      <path
        d="M10 102 L72 44 L118 72 L176 22 L230 62 L270 96"
        fill="none"
        stroke="#16202a"
        strokeWidth="2.4"
      />
      <path
        d="M28 102 L76 58 L118 82 L176 38 L226 74 L258 102"
        fill="none"
        stroke="#1f463d"
        strokeWidth="1.2"
      />
      <polygon points="176,14 182,25 170,25" fill="#b83b2a" />
      <text x="12" y="20" fontSize="9" fontFamily="monospace" fill="#434b45">
        ŌNANJIYAMA CREST · 3,015m
      </text>
    </svg>
  );
}

/** Crisp mountain/valley crease pattern diagram for FoldTabs. */
function CreasePatternDiagram({ systemId }: { systemId: string }) {
  return (
    <div className="border border-[var(--c-rule)] bg-[var(--c-stage)] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="orihon-meta text-[var(--c-indigo)]">Crease pattern</span>
        <span className="font-mono text-[0.7rem] text-[var(--c-ink-muted)]">
          — Mountain · - - Valley
        </span>
      </div>
      <svg viewBox="0 0 320 180" className="h-44 w-full bg-[var(--c-sheet)]" aria-hidden="true">
        <rect x="8" y="8" width="304" height="164" fill="none" stroke="#16202a" strokeWidth="1.5" />
        {systemId === "miura" && (
          <>
            {/* Horizontal zig-zag pleats */}
            <path
              d="M8 54 L84 42 L160 54 L236 42 L312 54"
              fill="none"
              stroke="#b83b2a"
              strokeWidth="1.8"
            />
            <path
              d="M8 100 L84 88 L160 100 L236 88 L312 100"
              fill="none"
              stroke="#1f463d"
              strokeWidth="1.8"
              strokeDasharray="6 4"
            />
            <path
              d="M8 146 L84 134 L160 146 L236 134 L312 146"
              fill="none"
              stroke="#b83b2a"
              strokeWidth="1.8"
            />
            {/* Vertical alternating mountain / valley ribs */}
            <path
              d="M84 8 L84 172 M236 8 L236 172"
              fill="none"
              stroke="#1f463d"
              strokeWidth="1.6"
              strokeDasharray="6 4"
            />
            <path d="M160 8 L160 172" fill="none" stroke="#b83b2a" strokeWidth="1.8" />
          </>
        )}
        {systemId === "orihon" && (
          <>
            {[58, 109, 160, 211, 262].map((x, i) => (
              <line
                key={x}
                x1={x}
                y1="8"
                x2={x}
                y2="172"
                stroke={i % 2 === 0 ? "#b83b2a" : "#1f463d"}
                strokeWidth="1.8"
                strokeDasharray={i % 2 === 0 ? undefined : "6 4"}
              />
            ))}
            <line
              x1="8"
              y1="90"
              x2="312"
              y2="90"
              stroke="#1f463d"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
          </>
        )}
        {systemId === "gatefold" && (
          <>
            <line x1="84" y1="8" x2="84" y2="172" stroke="#b83b2a" strokeWidth="1.8" />
            <line
              x1="160"
              y1="8"
              x2="160"
              y2="172"
              stroke="#1f463d"
              strokeWidth="1.8"
              strokeDasharray="6 4"
            />
            <line x1="236" y1="8" x2="236" y2="172" stroke="#b83b2a" strokeWidth="1.8" />
            <line
              x1="8"
              y1="90"
              x2="312"
              y2="90"
              stroke="#1f463d"
              strokeWidth="1.8"
              strokeDasharray="6 4"
            />
            <rect x="84" y="8" width="152" height="164" fill="#a8c2b9" opacity="0.16" />
          </>
        )}
      </svg>
    </div>
  );
}

const SCROLL_TARGETS: readonly (string | OrigamiTarget)[] = [
  standardTarget("square"),
  RIDGE_SVG,
  PAVILION_SVG,
  COMPASS_SVG,
];

const SCROLL_STEPS: readonly FoldStep[] = [
  { at: 0, scene: { paper: "#a8c2b9", back: "#f8f3e6" }, view: { tilt: 28, turn: -12 } },
  { at: 1, scene: { paper: "#1f463d", back: "#c99b49" }, view: { tilt: 38, turn: 10 } },
  { at: 2, scene: { paper: "#16202a", back: "#a8c2b9" }, view: { tilt: 42, turn: -16 } },
  { at: 3, scene: { paper: "#b83b2a", back: "#a8c2b9" }, view: { tilt: 34, turn: 18 } },
];

const HERO_VIEW = { tilt: 38, turn: -16 } as const;
const SCROLL_VIEW = { tilt: 36, turn: 14 } as const;

export function OrihonPage() {
  const heroFigRef = React.useRef<OrigamiFigureHandle>(null);
  const [specimenIdx, setSpecimenIdx] = React.useState(0);
  const [heroProgress, setHeroProgress] = React.useState(0);
  const [heroFolded, setHeroFolded] = React.useState(false);
  const [heroMetrics, setHeroMetrics] = React.useState<{ panels: number; ms: number } | null>(null);
  const [scaleNote, setScaleNote] = React.useState("Metric · 1:4,000–1:12,500");

  const [scrollStep, setScrollStep] = React.useState(0);
  const [scrollProgress, setScrollProgress] = React.useState(0);
  const [scrollMetrics, setScrollMetrics] = React.useState<{ panels: number; ms: number } | null>(null);

  const [dossierEdition, setDossierEdition] = React.useState<MapEdition | null>(null);

  // Commission / press proof form state
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [studio, setStudio] = React.useState("");
  const [editionChoice, setEditionChoice] = React.useState(MAP_EDITIONS[0].id);
  const [foldChoice, setFoldChoice] = React.useState(FOLD_SYSTEMS[0].id);
  const [notes, setNotes] = React.useState("");
  const [errors, setErrors] = React.useState<{ name?: string; email?: string }>({});
  const [submitted, setSubmitted] = React.useState(false);
  const [receiptCode, setReceiptCode] = React.useState("ORH-2604");

  const activeSpecimen = HERO_SPECIMENS[specimenIdx];

  const handleHeroReport = React.useCallback((report: ChainReport, compileMs: number) => {
    const panels = report.steps.reduce((acc, s) => Math.max(acc, s.panels), 0);
    setHeroMetrics({ panels, ms: compileMs });
  }, []);

  const handleScrollReport = React.useCallback((report: ChainReport, compileMs: number) => {
    const panels = report.steps.reduce((acc, s) => Math.max(acc, s.panels), 0);
    setScrollMetrics({ panels, ms: compileMs });
  }, []);

  const toggleHeroFold = () => {
    if (heroFolded) {
      heroFigRef.current?.reverse();
      setHeroFolded(false);
    } else {
      heroFigRef.current?.play();
      setHeroFolded(true);
    }
  };

  const selectSpecimen = (idx: number) => {
    setSpecimenIdx(idx);
    setHeroFolded(true);
    requestAnimationFrame(() => heroFigRef.current?.play());
  };

  const validateField = (field: "name" | "email", value: string) => {
    if (field === "name") {
      return value.trim().length < 2 ? "Enter your name so we can address the proof slip." : undefined;
    }
    const trimmed = value.trim();
    if (!trimmed) return "Enter an email address for dispatch confirmation.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return "Enter a valid email address (for example studio@practice.jp).";
    }
    return undefined;
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = {
      name: validateField("name", name),
      email: validateField("email", email),
    };
    setErrors(nextErrors);
    if (nextErrors.name || nextErrors.email) return;

    const hash = Math.abs(
      Array.from(email.trim()).reduce((sum, ch) => sum * 31 + ch.charCodeAt(0), 7),
    )
      .toString(36)
      .toUpperCase()
      .slice(0, 4)
      .padStart(4, "0");
    setReceiptCode(`ORH-${hash}`);
    setSubmitted(true);
  };

  const chosenEdition = MAP_EDITIONS.find((ed) => ed.id === editionChoice) ?? MAP_EDITIONS[0];
  const chosenSystem = FOLD_SYSTEMS.find((sys) => sys.id === foldChoice) ?? FOLD_SYSTEMS[0];

  const heroMenuItems = React.useMemo(
    () => [
      {
        id: "metric-jp",
        label: "Metric · Kyoto Bindery",
        detail: "mm · ¥",
        onSelect: () => setScaleNote("Metric · Kyoto Bindery (¥)"),
      },
      {
        id: "metric-ch",
        label: "Metric · Basel Press",
        detail: "mm · CHF",
        onSelect: () => setScaleNote("Metric · Basel Press (CHF)"),
      },
      {
        id: "archival-flat",
        label: "Unscored Archival Sheet",
        detail: "540 × 540 mm",
        onSelect: () => setScaleNote("Unscored flat · 540 × 540 mm"),
      },
      {
        id: "jump-commission",
        label: "Request Sample Proof",
        detail: "Form ↓",
        onSelect: () => {
          document.getElementById("commission")?.scrollIntoView({ behavior: "smooth" });
        },
      },
    ],
    [],
  );

  return (
    <Sheet
      face="#b83b2a"
      back="#a8c2b9"
      className="bg-transparent shadow-none before:hidden"
      style={{ backgroundImage: "none", boxShadow: "none" }}
    >
      {/* Skip link for keyboard visitors */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[var(--c-indigo)] focus:px-4 focus:py-2 focus:text-[var(--c-sheet)]"
      >
        Skip to content
      </a>

      {/* 1. Navigation — FoldNav with desktop hinged Sheet Index + mobile hinged menu */}
      <FoldNav
        brand={
          <span className="inline-flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 items-center justify-center bg-[var(--c-vermilion)] font-mono text-xs font-bold text-[var(--c-sheet)]"
            >
              折
            </span>
            <span className="text-lg font-bold tracking-[-0.04em]">ORIHON</span>
          </span>
        }
        subtitle="Uncut-sheet field maps · Kyoto / Basel"
        items={NAV_ITEMS}
        containerClassName="orihon-wrap"
        drawerTone="indigo"
        mobileTone="cream"
        drawerLabel="Sheet Index"
        drawerContent={
          <div className="grid gap-6 md:grid-cols-3">
            {MAP_EDITIONS.map((ed) => (
              <div
                key={ed.id}
                className="flex flex-col justify-between border border-[var(--c-sheet)]/20 p-4"
              >
                <div>
                  <p className="orihon-meta text-[var(--c-ochre)]">
                    {ed.code} · {ed.scale}
                  </p>
                  <p className="mt-1 text-lg font-semibold text-[var(--c-sheet)]">{ed.title}</p>
                  <p className="mt-1 text-sm text-[#c7d0cc]">{ed.foldPattern}</p>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--c-sheet)]/15 pt-3">
                  <span className="font-mono text-xs text-[var(--c-celadon)]">{ed.foldedSize}</span>
                  <button
                    type="button"
                    onClick={() => setDossierEdition(ed)}
                    className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[var(--c-sheet)] underline decoration-[var(--c-vermilion)] underline-offset-4 hover:text-[var(--c-ochre)]"
                  >
                    Inspect dossier
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        }
        action={
          <a
            href="#commission"
            className="fold-btn min-h-10 whitespace-nowrap px-4 text-sm"
            data-variant="primary"
          >
            Order sample
          </a>
        }
      />

      <main id="main-content">
        {/* 2. Hero — Contained two-column cut-paper block with live uncut OrigamiFigure */}
        <section className="orihon-wrap py-6 sm:py-8">
          <div className="orihon-grid lg:grid-cols-12">
            {/* Editorial sheet */}
            <Sheet
              tone="cream"
              className="flex flex-col justify-between p-6 sm:p-10 lg:col-span-7"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--c-rule)] pb-4">
                  <span className="orihon-meta text-[var(--c-vermilion)]">
                    Issue 04 · Kyoto &amp; Basel Cartography Press
                  </span>
                  <span className="orihon-meta text-[var(--c-ink-muted)]" data-testid="scale-note">
                    {scaleNote}
                  </span>
                </div>

                <h1 className="orihon-display mt-6 text-[var(--c-indigo)]">
                  Field maps folded from one uncut sheet.
                </h1>

                <p className="orihon-lead mt-5 max-w-xl text-[var(--c-ink-muted)]">
                  ORIHON prints pocket architectural and topographic folios on two-sided Takeo kōzo
                  paper. Pull two corners to open the full watershed; turn any leaf over for
                  sections, tidal swings, and ridge bearings.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <FoldButton variant="primary" onClick={toggleHeroFold} data-testid="hero-fold-btn">
                    <RotateCw className="h-4 w-4" aria-hidden="true" />
                    <span>{heroFolded ? "Unfold flat sheet" : "Fold uncut sheet"}</span>
                  </FoldButton>

                  <a
                    href="#editions"
                    className="fold-btn"
                    data-variant="indigo"
                  >
                    <span>Browse 3 editions</span>
                    <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                  </a>

                  <FoldMenu label="Press & scale" items={heroMenuItems} variant="secondary" />
                </div>
              </div>

              {/* Compact specification bar separated by a crease seam */}
              <dl className="fold-seam mt-8 grid grid-cols-2 gap-4 pt-5 sm:grid-cols-4">
                <div>
                  <dt className="orihon-meta text-[var(--c-ink-muted)]">Paper stock</dt>
                  <dd className="mt-1 font-mono text-sm font-medium text-[var(--c-indigo)]">
                    Kōzo 78–90 gsm
                  </dd>
                </div>
                <div>
                  <dt className="orihon-meta text-[var(--c-ink-muted)]">Binding</dt>
                  <dd className="mt-1 font-mono text-sm font-medium text-[var(--c-indigo)]">
                    Zero glue / uncut
                  </dd>
                </div>
                <div>
                  <dt className="orihon-meta text-[var(--c-ink-muted)]">Pocket size</dt>
                  <dd className="mt-1 font-mono text-sm font-medium text-[var(--c-indigo)]">
                    90 × 135 mm
                  </dd>
                </div>
                <div>
                  <dt className="orihon-meta text-[var(--c-ink-muted)]">Crease rating</dt>
                  <dd className="mt-1 font-mono text-sm font-medium text-[var(--c-indigo)]">
                    4,000+ cycles
                  </dd>
                </div>
              </dl>
            </Sheet>

            {/* Interactive uncut-sheet origami specimen stage */}
            <Sheet
              tone="stage"
              face={activeSpecimen.face}
              back={activeSpecimen.back}
              className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="orihon-meta text-[var(--c-vermilion)]">
                    {activeSpecimen.code} · Live uncut sheet
                  </p>
                  <p className="mt-0.5 text-lg font-semibold text-[var(--c-indigo)]">
                    {activeSpecimen.name}
                  </p>
                </div>
                <span className="border border-[var(--c-rule)] bg-[var(--c-sheet)] px-2.5 py-1 font-mono text-xs text-[var(--c-indigo)]">
                  {Math.round(heroProgress * 100)}% folded
                </span>
              </div>

              <div className="relative my-3 h-72 w-full border border-[var(--c-rule)] bg-[var(--c-ground)]/60 sm:h-80">
                <OrigamiFigure
                  ref={heroFigRef}
                  targets={activeSpecimen.svg}
                  label={`${activeSpecimen.name} — interactive uncut folded sheet`}
                  surface="table"
                  preset="crisp"
                  view={HERO_VIEW}
                  autoplay
                  face={activeSpecimen.face}
                  back={activeSpecimen.back}
                  grain={0.55}
                  shading={0.76}
                  shadow={0.46}
                  fallbackSvg={activeSpecimen.svg}
                  onProgress={(p) => {
                    setHeroProgress(p);
                    if (p > 0.85) setHeroFolded(true);
                    else if (p < 0.15) setHeroFolded(false);
                  }}
                  onReport={handleHeroReport}
                />
                <span className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-[0.6875rem] uppercase tracking-wider text-[var(--c-ink-muted)]">
                  Drag paper horizontally or click Fold
                </span>
              </div>

              <div>
                <div
                  className="grid grid-cols-3 gap-1.5"
                  role="group"
                  aria-label="Choose folded specimen"
                >
                  {HERO_SPECIMENS.map((spec, idx) => {
                    const active = idx === specimenIdx;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => selectSpecimen(idx)}
                        className={
                          active
                            ? "min-h-11 border border-[var(--c-indigo)] bg-[var(--c-indigo)] px-2.5 py-2 text-left text-[var(--c-sheet)]"
                            : "min-h-11 border border-[var(--c-rule)] bg-[var(--c-sheet)] px-2.5 py-2 text-left text-[var(--c-indigo)] transition-colors hover:border-[var(--c-indigo)]"
                        }
                      >
                        <span className="block font-mono text-[0.65rem] uppercase opacity-80">
                          {spec.code}
                        </span>
                        <span className="block truncate text-xs font-semibold">{spec.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--c-ink-muted)]">
                  <span>{activeSpecimen.note}</span>
                  {heroMetrics && (
                    <span className="font-mono text-[0.7rem] text-[var(--c-indigo)]" data-testid="hero-engine-metrics">
                      {heroMetrics.panels} facets · {heroMetrics.ms} ms solve
                    </span>
                  )}
                </div>
              </div>
            </Sheet>
          </div>
        </section>

        {/* 3. Signature Scroll Moment — Sticky uncut sheet folding across 4 stages */}
        <section
          id="folding"
          aria-labelledby="folding-heading"
          className="orihon-wrap scroll-mt-20 py-8 sm:py-12"
        >
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="orihon-meta text-[var(--c-vermilion)]">01 · Anatomy of the sheet</p>
              <h2 id="folding-heading" className="orihon-heading mt-1 text-[var(--c-indigo)]">
                One uncut square, four field states.
              </h2>
            </div>
            <p className="max-w-md text-sm text-[var(--c-ink-muted)]">
              Scroll to crease the continuous sheet from flat mill stock through alpine profile,
              architectural elevation, and pocket-sealed cardinal index.
            </p>
          </div>

          <div
            data-orihon-scroll-track
            className="orihon-grid relative lg:grid-cols-12"
          >
            {/* Sticky origami drafting table */}
            <div className="lg:col-span-6">
              <div className="lg:sticky lg:top-20">
                <Sheet tone="indigo" className="p-5 sm:p-7">
                  <div className="flex items-center justify-between gap-3 border-b border-[var(--c-sheet)]/20 pb-3">
                    <span className="orihon-meta text-[var(--c-ochre)]">
                      {SCROLL_STAGES[scrollStep]?.code ?? SCROLL_STAGES[0].code}
                    </span>
                    <span className="font-mono text-xs text-[var(--c-celadon)]">
                      {Math.round((scrollProgress / (SCROLL_TARGETS.length - 1)) * 100)}% track
                    </span>
                  </div>

                  <div className="relative my-4 h-72 w-full border border-[var(--c-sheet)]/15 bg-[#1e2c39] sm:h-96">
                    <OrigamiFigure
                      targets={SCROLL_TARGETS}
                      steps={SCROLL_STEPS}
                      scroll="[data-orihon-scroll-track]"
                      label="Scroll-driven uncut sheet folding through four states"
                      surface="table"
                      preset="crisp"
                      view={SCROLL_VIEW}
                      grain={0.5}
                      shading={0.78}
                      shadow={0.45}
                      fallbackSvg={COMPASS_SVG}
                      onStep={setScrollStep}
                      onProgress={setScrollProgress}
                      onReport={handleScrollReport}
                    />
                  </div>

                  {/* Step progress strip */}
                  <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                    {SCROLL_STAGES.map((stage) => (
                      <div
                        key={stage.step}
                        className="h-1.5 transition-colors duration-200"
                        style={{
                          backgroundColor:
                            stage.step <= scrollStep ? "var(--c-vermilion)" : "rgb(248 243 230 / 0.18)",
                        }}
                      />
                    ))}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#c7d0cc]">
                    <span>Single uncut square · no cuts, no added layers</span>
                    {scrollMetrics && (
                      <span className="font-mono text-[0.7rem] text-[var(--c-ochre)]" data-testid="scroll-engine-metrics">
                        {scrollMetrics.panels} facets · {scrollMetrics.ms} ms
                      </span>
                    )}
                  </div>
                </Sheet>
              </div>
            </div>

            {/* Synchronized editorial stages */}
            <div className="orihon-grid lg:col-span-6">
              {SCROLL_STAGES.map((stage) => {
                const active = scrollStep === stage.step;
                return (
                  <Sheet
                    key={stage.code}
                    tone={active ? "cream" : "stage"}
                    className="flex min-h-[16rem] flex-col justify-between border-l-4 p-6 transition-colors duration-200 sm:min-h-[19rem] lg:min-h-[24rem] sm:p-8"
                    style={{
                      borderLeftColor: active ? "var(--c-vermilion)" : "var(--c-rule)",
                    }}
                  >
                    <div>
                      <p className="orihon-meta text-[var(--c-vermilion)]">{stage.code}</p>
                      <h3 className="orihon-subhead mt-2 text-[var(--c-indigo)]">{stage.title}</h3>
                      <p className="mt-3 text-[0.98rem] leading-relaxed text-[var(--c-ink-muted)]">
                        {stage.body}
                      </p>
                    </div>
                    <div className="fold-seam mt-6 flex items-center justify-between pt-3">
                      <span className="orihon-meta text-[var(--c-ink-muted)]">Measured tolerance</span>
                      <span className="font-mono text-xs font-semibold text-[var(--c-indigo)]">
                        {stage.metric}
                      </span>
                    </div>
                  </Sheet>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Editions — Two-sided reversible FoldCards + FoldDialog Dossier */}
        <FoldSection id="editions" ariaLabelledBy="editions-heading" className="orihon-wrap py-8 sm:py-12">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="orihon-meta text-[var(--c-vermilion)]">02 · Current pressings</p>
              <h2 id="editions-heading" className="orihon-heading mt-1 text-[var(--c-indigo)]">
                Two sides to every folio.
              </h2>
            </div>
            <p className="max-w-md text-sm text-[var(--c-ink-muted)]">
              Drag any edition card sideways—or press Turn over—to inspect the reverse paper colour,
              stock weight, and field-note index.
            </p>
          </div>

          <div className="orihon-grid md:grid-cols-2 lg:grid-cols-3">
            {MAP_EDITIONS.map((edition) => (
              <FoldCard
                key={edition.id}
                title={edition.title}
                frontTone="cream"
                backTone={edition.backTone}
                frontActionLabel="Turn over"
                backActionLabel="Front plan"
                front={
                  <div className="flex h-full flex-col">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="orihon-meta text-[var(--c-vermilion)]">{edition.code}</span>
                      <span className="font-mono text-xs text-[var(--c-ink-muted)]">
                        {edition.scale}
                      </span>
                    </div>

                    <h3 className="orihon-subhead mt-2 text-[var(--c-indigo)]">{edition.title}</h3>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--c-ink-muted)]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {edition.region} · {edition.coordinates}
                      </span>
                    </p>

                    <div className="mt-4">
                      <EditionPlanDiagram variant={edition.contourVariant} />
                    </div>

                    <p className="mt-4 text-sm leading-relaxed text-[var(--c-ink-muted)]">
                      {edition.summary}
                    </p>

                    <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                      <span className="font-mono text-sm font-semibold text-[var(--c-indigo)]">
                        {edition.price}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDossierEdition(edition)}
                        className="inline-flex min-h-10 items-center gap-1 border-b border-[var(--c-indigo)] text-xs font-semibold uppercase tracking-wider text-[var(--c-indigo)] hover:border-[var(--c-vermilion)] hover:text-[var(--c-vermilion)]"
                      >
                        <span>Specimen dossier</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                }
                back={
                  <div className="flex h-full flex-col">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="orihon-meta">{edition.code} · Reverse face</span>
                      <span className="font-mono text-xs">{edition.foldedSize}</span>
                    </div>

                    <h3 className="orihon-subhead mt-2">{edition.title}</h3>

                    <p className="mt-3 text-sm leading-relaxed opacity-90">{edition.fieldNotes}</p>

                    <dl className="mt-4 space-y-2 border-t border-[var(--sheet-rule)] pt-3 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="font-mono uppercase opacity-75">Fold</dt>
                        <dd className="text-right font-medium">{edition.foldPattern}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="font-mono uppercase opacity-75">Stock</dt>
                        <dd className="text-right font-medium">{edition.stock}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="font-mono uppercase opacity-75">Inks</dt>
                        <dd className="text-right font-medium">{edition.inks}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="font-mono uppercase opacity-75">Flat</dt>
                        <dd className="text-right font-mono">{edition.flatSize}</dd>
                      </div>
                    </dl>
                  </div>
                }
              />
            ))}
          </div>
        </FoldSection>

        {/* 5. Folding Systems — FoldTabs with mountain/valley crease diagrams */}
        <FoldSection id="systems" ariaLabelledBy="systems-heading" className="orihon-wrap py-8 sm:py-12">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="orihon-meta text-[var(--c-vermilion)]">03 · Crease engineering</p>
              <h2 id="systems-heading" className="orihon-heading mt-1 text-[var(--c-indigo)]">
                Three folding systems, matched to terrain.
              </h2>
            </div>
            <p className="max-w-md text-sm text-[var(--c-ink-muted)]">
              Select a paper index tab (or use Left / Right arrow keys) to unfold its crease
              geometry and field performance.
            </p>
          </div>

          <FoldTabs
            label="ORIHON folding systems"
            defaultTab="miura"
            items={FOLD_SYSTEMS.map((sys) => ({
              id: sys.id,
              code: sys.code,
              label: sys.name,
              panel: (
                <div className="grid items-start gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-6">
                    <p className="orihon-meta text-[var(--c-vermilion)]">{sys.tagline}</p>
                    <h3 className="orihon-subhead mt-2 text-[var(--c-indigo)]">{sys.name}</h3>
                    <p className="mt-3 text-[0.97rem] leading-relaxed text-[var(--c-ink-muted)]">
                      {sys.description}
                    </p>

                    <dl className="fold-seam mt-6 grid grid-cols-2 gap-4 pt-4 sm:grid-cols-3">
                      <div>
                        <dt className="orihon-meta text-[var(--c-ink-muted)]">Open time</dt>
                        <dd className="mt-1 font-mono text-sm font-semibold text-[var(--c-indigo)]">
                          {sys.actionTime}
                        </dd>
                      </div>
                      <div>
                        <dt className="orihon-meta text-[var(--c-ink-muted)]">Wind rating</dt>
                        <dd className="mt-1 font-mono text-sm font-semibold text-[var(--c-indigo)]">
                          {sys.windRating}
                        </dd>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <dt className="orihon-meta text-[var(--c-ink-muted)]">Creases</dt>
                        <dd className="mt-1 font-mono text-sm font-semibold text-[var(--c-indigo)]">
                          {sys.mountainCount}M / {sys.valleyCount}V
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="lg:col-span-6">
                    <CreasePatternDiagram systemId={sys.id} />
                    <p className="mt-3 flex items-center gap-2 text-xs text-[var(--c-ink-muted)]">
                      <Compass className="h-4 w-4 shrink-0 text-[var(--c-vermilion)]" aria-hidden="true" />
                      <span>
                        <strong className="font-semibold text-[var(--c-indigo)]">Best for:</strong>{" "}
                        {sys.bestFor}
                      </span>
                    </p>
                  </div>
                </div>
              ),
            }))}
          />
        </FoldSection>

        {/* 6. Craft & Care Ledger — FoldAccordion pleated concertina */}
        <FoldSection id="ledger" ariaLabelledBy="ledger-heading" className="orihon-wrap py-8 sm:py-12">
          <div className="orihon-grid lg:grid-cols-12">
            <Sheet tone="cypress" className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-4">
              <div>
                <p className="orihon-meta text-[var(--c-ochre)]">04 · Material ledger</p>
                <h2 id="ledger-heading" className="orihon-heading mt-2">
                  Paper built to outlast the walk.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-[#cbe0d8]">
                  Every sheet is milled in Echizen, offset-printed in Kyoto, and blind-scored by
                  hand press. Open any pleat in the ledger to read our stock, pigment, and fatigue
                  standards.
                </p>
              </div>
              <div className="fold-seam mt-8 flex items-center gap-2 pt-4 text-xs text-[#cbe0d8]">
                <Layers className="h-4 w-4 text-[var(--c-ochre)]" aria-hidden="true" />
                <span>Keyboard: Arrow Up / Down to step pleats</span>
              </div>
            </Sheet>

            <div className="lg:col-span-8">
              <FoldAccordion
                defaultOpenId="stock"
                items={LEDGER_ENTRIES.map((entry) => ({
                  id: entry.id,
                  code: entry.code,
                  title: entry.title,
                  summary: entry.summary,
                  content: <p className="max-w-2xl">{entry.body}</p>,
                }))}
              />
            </div>
          </div>
        </FoldSection>

        {/* 7. Commission / Press Proof — FoldField + reversible sealed envelope slip */}
        <FoldSection id="commission" ariaLabelledBy="commission-heading" className="orihon-wrap py-8 sm:py-14">
          <div className="orihon-grid lg:grid-cols-12">
            <Sheet tone="vermilion" className="flex flex-col justify-between p-6 sm:p-9 lg:col-span-5">
              <div>
                <p className="orihon-meta text-[#f7dfd4]">05 · Press proof &amp; studio orders</p>
                <h2 id="commission-heading" className="orihon-heading mt-2">
                  Request a folded press proof.
                </h2>
                <p className="mt-4 text-[0.98rem] leading-relaxed text-[#f7dfd4]">
                  Inspect the kōzo grain, wax-scored creases, and two-sided pigment registration on
                  your own desk. We post a single sample folio from Kyoto or Basel within four
                  business days.
                </p>
              </div>

              <dl className="fold-seam mt-8 space-y-3 pt-5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="orihon-meta text-[#f7dfd4]">Kyoto bindery</dt>
                  <dd className="font-mono text-xs">Nakagyō-ku · Dispatch Tue &amp; Fri</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="orihon-meta text-[#f7dfd4]">Basel press</dt>
                  <dd className="font-mono text-xs">St. Alban-Tal · Dispatch Wed</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="orihon-meta text-[#f7dfd4]">Custom studio runs</dt>
                  <dd className="font-mono text-xs">From 150 pre-creased sheets</dd>
                </div>
              </dl>
            </Sheet>

            {/* Reversible form/receipt sheet: submitting turns the sheet 180° into a stamped slip */}
            <div className="lg:col-span-7">
              <Crease
                mode="turn"
                axis="y"
                flipped={submitted}
                draggable={false}
                onFlippedChange={setSubmitted}
                className="min-h-[30rem]"
              >
                <Face side="front">
                  <Sheet tone="cream" className="p-6 sm:p-9">
                    <form onSubmit={handleFormSubmit} noValidate className="space-y-5">
                      <div className="grid gap-5 sm:grid-cols-2">
                        <FoldField id="proof-name" label="Full name" required error={errors.name}>
                          {(aria) => (
                            <input
                              {...aria}
                              type="text"
                              autoComplete="name"
                              value={name}
                              onChange={(e) => {
                                setName(e.target.value);
                                if (errors.name) {
                                  setErrors((prev) => ({
                                    ...prev,
                                    name: validateField("name", e.target.value),
                                  }));
                                }
                              }}
                              onBlur={() =>
                                setErrors((prev) => ({ ...prev, name: validateField("name", name) }))
                              }
                              placeholder="Kenji Takahashi"
                              className="min-h-11 w-full border border-[var(--c-rule)] bg-[var(--c-ground)]/60 px-3.5 text-sm text-[var(--c-indigo)] placeholder:text-[var(--c-ink-muted)]/60"
                            />
                          )}
                        </FoldField>

                        <FoldField id="proof-email" label="Email" required error={errors.email}>
                          {(aria) => (
                            <input
                              {...aria}
                              type="email"
                              autoComplete="email"
                              value={email}
                              onChange={(e) => {
                                setEmail(e.target.value);
                                if (errors.email) {
                                  setErrors((prev) => ({
                                    ...prev,
                                    email: validateField("email", e.target.value),
                                  }));
                                }
                              }}
                              onBlur={() =>
                                setErrors((prev) => ({
                                  ...prev,
                                  email: validateField("email", email),
                                }))
                              }
                              placeholder="studio@practice.jp"
                              className="min-h-11 w-full border border-[var(--c-rule)] bg-[var(--c-ground)]/60 px-3.5 text-sm text-[var(--c-indigo)] placeholder:text-[var(--c-ink-muted)]/60"
                            />
                          )}
                        </FoldField>
                      </div>

                      <div className="grid gap-5 sm:grid-cols-2">
                        <FoldField id="proof-edition" label="Sample edition">
                          {(aria) => (
                            <select
                              {...aria}
                              value={editionChoice}
                              onChange={(e) => setEditionChoice(e.target.value)}
                              className="min-h-11 w-full border border-[var(--c-rule)] bg-[var(--c-ground)]/60 px-3 text-sm text-[var(--c-indigo)]"
                            >
                              {MAP_EDITIONS.map((ed) => (
                                <option key={ed.id} value={ed.id}>
                                  {ed.code} — {ed.title}
                                </option>
                              ))}
                            </select>
                          )}
                        </FoldField>

                        <FoldField id="proof-fold" label="Preferred fold system">
                          {(aria) => (
                            <select
                              {...aria}
                              value={foldChoice}
                              onChange={(e) => setFoldChoice(e.target.value)}
                              className="min-h-11 w-full border border-[var(--c-rule)] bg-[var(--c-ground)]/60 px-3 text-sm text-[var(--c-indigo)]"
                            >
                              {FOLD_SYSTEMS.map((sys) => (
                                <option key={sys.id} value={sys.id}>
                                  {sys.code} — {sys.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </FoldField>
                      </div>

                      <FoldField id="proof-studio" label="Studio or organisation" hint="Optional">
                        {(aria) => (
                          <input
                            {...aria}
                            type="text"
                            value={studio}
                            onChange={(e) => setStudio(e.target.value)}
                            placeholder="Atelier Kamo / Independent"
                            className="min-h-11 w-full border border-[var(--c-rule)] bg-[var(--c-ground)]/60 px-3.5 text-sm text-[var(--c-indigo)] placeholder:text-[var(--c-ink-muted)]/60"
                          />
                        )}
                      </FoldField>

                      <FoldField id="proof-notes" label="Project or site notes" hint="Optional">
                        {(aria) => (
                          <textarea
                            {...aria}
                            rows={2}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Tell us if you need custom contour printing or exhibition quantities."
                            className="w-full border border-[var(--c-rule)] bg-[var(--c-ground)]/60 px-3.5 py-2.5 text-sm text-[var(--c-indigo)] placeholder:text-[var(--c-ink-muted)]/60"
                          />
                        )}
                      </FoldField>

                      <div className="fold-seam flex flex-wrap items-center justify-between gap-4 pt-5">
                        <p className="text-xs text-[var(--c-ink-muted)]">
                          Submitting seals this sheet and generates your dispatch slip.
                        </p>
                        <FoldButton type="submit" variant="indigo" data-testid="submit-proof-btn">
                          Seal &amp; request press proof
                        </FoldButton>
                      </div>
                    </form>
                  </Sheet>
                </Face>

                <Face side="back">
                  <Sheet
                    tone="celadon"
                    className="flex h-full min-h-[30rem] flex-col justify-between p-6 sm:p-9"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-4 border-b border-[var(--sheet-rule)] pb-4">
                        <div>
                          <p className="orihon-meta text-[var(--c-cypress)]">
                            Dispatch slip sealed
                          </p>
                          <h3 className="orihon-heading mt-1 text-[var(--c-indigo)]">
                            Proof queued for scoring.
                          </h3>
                        </div>
                        <span
                          data-testid="receipt-code"
                          className="border-2 border-[var(--c-vermilion)] px-3 py-1.5 font-mono text-sm font-bold text-[var(--c-vermilion)]"
                        >
                          {receiptCode}
                        </span>
                      </div>

                      <p className="mt-5 max-w-lg text-[0.98rem] leading-relaxed text-[var(--c-indigo)]">
                        Thank you, <strong>{name || "Reader"}</strong>. We recorded a proof request
                        for <strong>{email || "your studio"}</strong>
                        {studio.trim() ? ` (${studio.trim()})` : ""}. Your folded sheet will be
                        logged in our next Kyoto / Basel press batch.
                      </p>

                      <dl className="mt-6 grid gap-3 border border-[var(--sheet-rule)] bg-[var(--c-sheet)]/65 p-4 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="orihon-meta text-[var(--c-ink-muted)]">Edition</dt>
                          <dd className="mt-1 font-semibold text-[var(--c-indigo)]">
                            {chosenEdition.code} · {chosenEdition.title}
                          </dd>
                        </div>
                        <div>
                          <dt className="orihon-meta text-[var(--c-ink-muted)]">Fold geometry</dt>
                          <dd className="mt-1 font-semibold text-[var(--c-indigo)]">
                            {chosenSystem.name}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="fold-seam mt-6 flex flex-wrap items-center justify-between gap-3 pt-4">
                      <span className="orihon-meta text-[var(--c-indigo)]">
                        Concept demo — no external email sent
                      </span>
                      <FoldButton
                        variant="indigo"
                        onClick={() => setSubmitted(false)}
                        data-testid="unseal-form-btn"
                      >
                        <RotateCw className="h-4 w-4" aria-hidden="true" />
                        <span>Unseal &amp; edit request</span>
                      </FoldButton>
                    </div>
                  </Sheet>
                </Face>
              </Crease>
            </div>
          </div>
        </FoldSection>
      </main>

      {/* 8. Footer — Architectural colophon sheet */}
      <footer className="orihon-wrap pb-8 pt-2">
        <Sheet tone="indigo" className="p-6 sm:p-10">
          <div className="grid gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="inline-flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-7 items-center justify-center bg-[var(--c-vermilion)] font-mono text-xs font-bold text-[var(--c-sheet)]"
                >
                  折
                </span>
                <span className="text-lg font-bold tracking-[-0.04em]">ORIHON</span>
              </div>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#c7d0cc]">
                Uncut-sheet field cartography pressed on Takeo kōzo stock. Designed to fold cleanly
                in crosswinds and open flat on a drafting table.
              </p>
            </div>

            <div className="md:col-span-3">
              <p className="orihon-meta text-[var(--c-ochre)]">Index</p>
              <ul className="mt-3 space-y-2 text-sm">
                {NAV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <a
                      href={item.href}
                      className="text-[#c7d0cc] transition-colors hover:text-[var(--c-sheet)]"
                    >
                      {item.code} · {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-4">
              <p className="orihon-meta text-[var(--c-ochre)]">Workshops</p>
              <div className="mt-3 space-y-3 text-sm text-[#c7d0cc]">
                <p>
                  <strong className="text-[var(--c-sheet)]">Kyoto Bindery</strong>
                  <br />
                  412 Kiyamachi-dōri, Nakagyō-ku, Kyoto 604-8002
                </p>
                <p>
                  <strong className="text-[var(--c-sheet)]">Basel Pressroom</strong>
                  <br />
                  St. Alban-Tal 19, 4052 Basel, Switzerland
                </p>
              </div>
            </div>
          </div>

          <div className="fold-seam mt-8 flex flex-wrap items-center justify-between gap-3 pt-5 text-xs text-[#c7d0cc]">
            <span>© ORIHON Cartography Press · All sheets printed uncut recto-verso.</span>
            <Link
              href="/foundation"
              className="inline-flex items-center gap-1 font-mono text-[0.7rem] text-[var(--c-celadon)] underline decoration-[var(--c-celadon)]/60 underline-offset-4 hover:text-[var(--c-sheet)]"
            >
              <span>Built with fold-ui Foundation</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </Sheet>
      </footer>

      {/* 9. FoldDialog — Unfolding Specimen Dossier modal */}
      <FoldDialog
        open={Boolean(dossierEdition)}
        onOpenChange={(open) => {
          if (!open) setDossierEdition(null);
        }}
        kicker={dossierEdition ? `${dossierEdition.code} · ${dossierEdition.region}` : undefined}
        title={dossierEdition?.title ?? "Edition dossier"}
        closeLabel="Fold dossier shut"
        tone="cream"
      >
        {dossierEdition && (
          <div className="space-y-5">
            <EditionPlanDiagram variant={dossierEdition.contourVariant} />

            <p className="text-[0.97rem] leading-relaxed text-[var(--c-indigo)]">
              {dossierEdition.summary} {dossierEdition.fieldNotes}
            </p>

            <ul className="space-y-2 border-y border-[var(--c-rule)] py-4 text-sm text-[var(--c-indigo)]">
              {dossierEdition.highlights.map((item) => (
                <li key={item} className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs text-[var(--c-vermilion)]">■</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <dl className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
              <div>
                <dt className="orihon-meta text-[var(--c-ink-muted)]">Scale</dt>
                <dd className="mt-1 font-mono font-semibold text-[var(--c-indigo)]">
                  {dossierEdition.scale}
                </dd>
              </div>
              <div>
                <dt className="orihon-meta text-[var(--c-ink-muted)]">Flat</dt>
                <dd className="mt-1 font-mono font-semibold text-[var(--c-indigo)]">
                  {dossierEdition.flatSize}
                </dd>
              </div>
              <div>
                <dt className="orihon-meta text-[var(--c-ink-muted)]">Folded</dt>
                <dd className="mt-1 font-mono font-semibold text-[var(--c-indigo)]">
                  {dossierEdition.foldedSize}
                </dd>
              </div>
              <div>
                <dt className="orihon-meta text-[var(--c-ink-muted)]">Edition price</dt>
                <dd className="mt-1 font-mono font-semibold text-[var(--c-vermilion)]">
                  {dossierEdition.price}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <FoldButton variant="secondary" onClick={() => setDossierEdition(null)}>
                Close dossier
              </FoldButton>
              <FoldButton
                variant="primary"
                onClick={() => {
                  setEditionChoice(dossierEdition.id);
                  setDossierEdition(null);
                  document.getElementById("commission")?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                Request press proof for {dossierEdition.code}
              </FoldButton>
            </div>
          </div>
        )}
      </FoldDialog>
    </Sheet>
  );
}
