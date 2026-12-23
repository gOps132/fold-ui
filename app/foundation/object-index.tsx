"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { COMPONENT_SPECS, SCENE_ORDER } from "./data";

type TileLayout = {
  id: (typeof SCENE_ORDER)[number];
  spanClass: string;
  toneClass: string;
};

/**
 * Uneven 12-column desktop partition (5+4+3, 3+5+4, 4+3+5) modeled on Wada
 * book-cover blocks and Teenage Engineering object grids. On phones (390px)
 * the nine tiles pack into a compact 2-column touch grid with the ninth tile
 * spanning full width so there is no awkward empty cell.
 */
const TILE_LAYOUT: readonly TileLayout[] = [
  { id: "fold-nav", spanClass: "col-span-1 sm:col-span-3 lg:col-span-5", toneClass: "" },
  { id: "fold-card", spanClass: "col-span-1 sm:col-span-3 lg:col-span-4", toneClass: "bg-[var(--stage)]" },
  { id: "fold-dialog", spanClass: "col-span-1 sm:col-span-2 lg:col-span-3", toneClass: "" },
  { id: "fold-menu", spanClass: "col-span-1 sm:col-span-2 lg:col-span-3", toneClass: "bg-[var(--stage)]" },
  { id: "fold-tabs", spanClass: "col-span-1 sm:col-span-2 lg:col-span-5", toneClass: "" },
  { id: "fold-accordion", spanClass: "col-span-1 sm:col-span-3 lg:col-span-4", toneClass: "bg-[var(--stage)]" },
  { id: "fold-field", spanClass: "col-span-1 sm:col-span-3 lg:col-span-4", toneClass: "" },
  { id: "fold-button", spanClass: "col-span-1 sm:col-span-2 lg:col-span-3", toneClass: "leaf-1" },
  { id: "fold-section", spanClass: "col-span-2 sm:col-span-4 lg:col-span-5", toneClass: "" },
];

/**
 * Geometric folded-paper still object representing each component's physical
 * fold geometry. Uses only active Wada tokens and crisp sharp edges.
 */
function FoldObjectGlyph({ id }: { id: (typeof SCENE_ORDER)[number] }) {
  switch (id) {
    case "fold-nav":
      return (
        <svg viewBox="0 0 220 96" className="h-20 w-full max-w-[14rem] sm:h-24" aria-hidden="true">
          {/* Masthead bar */}
          <rect x="12" y="10" width="196" height="22" fill="var(--nav)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <rect x="22" y="18" width="28" height="6" fill="var(--ink)" />
          <rect x="164" y="16" width="34" height="10" fill="var(--accent)" />
          {/* Hinged flap hanging below crease */}
          <polygon points="16,32 204,32 192,82 28,82" fill="var(--block-1)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <line x1="16" y1="32" x2="204" y2="32" stroke="var(--accent)" strokeWidth="2" />
          <line x1="46" y1="50" x2="112" y2="50" stroke="var(--on-block-1)" strokeOpacity="0.7" strokeWidth="1.5" />
          <line x1="46" y1="64" x2="156" y2="64" stroke="var(--on-block-1)" strokeOpacity="0.45" strokeWidth="1.5" />
        </svg>
      );
    case "fold-card":
      return (
        <svg viewBox="0 0 200 96" className="h-20 w-full max-w-[13rem] sm:h-24" aria-hidden="true">
          {/* Back reverse face */}
          <polygon points="104,16 178,24 178,84 104,76" fill="var(--fold-back)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          {/* Front face mid-turn */}
          <polygon points="22,22 104,12 104,78 22,86" fill="var(--sheet)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          {/* Vertical turn axis */}
          <line x1="104" y1="8" x2="104" y2="88" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="3 3" />
          <line x1="36" y1="42" x2="86" y2="37" stroke="var(--ink)" strokeWidth="1.5" />
          <line x1="36" y1="56" x2="78" y2="52" stroke="var(--ink-2)" strokeWidth="1.2" />
        </svg>
      );
    case "fold-dialog":
      return (
        <svg viewBox="0 0 180 96" className="h-20 w-full max-w-[11rem] sm:h-24" aria-hidden="true">
          {/* Envelope pocket */}
          <rect x="24" y="42" width="132" height="44" fill="var(--stage)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          {/* Unfolding letter sheet rising out */}
          <polygon points="36,12 144,12 144,58 36,58" fill="var(--sheet)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <line x1="50" y1="26" x2="108" y2="26" stroke="var(--ink)" strokeWidth="1.5" />
          <line x1="50" y1="38" x2="128" y2="38" stroke="var(--ink-2)" strokeWidth="1.2" />
          {/* Front envelope flap */}
          <polygon points="24,42 90,68 156,42 156,86 24,86" fill="var(--fold-back)" fillOpacity="0.88" stroke="var(--rule-strong)" strokeWidth="1.2" />
        </svg>
      );
    case "fold-menu":
      return (
        <svg viewBox="0 0 180 96" className="h-20 w-full max-w-[11rem] sm:h-24" aria-hidden="true">
          {/* Trigger tab */}
          <rect x="22" y="10" width="66" height="18" fill="var(--block-1)" />
          <line x1="32" y1="19" x2="74" y2="19" stroke="var(--on-block-1)" strokeWidth="1.5" />
          {/* Pocket map 4-panel unfold */}
          <polygon points="22,28 84,28 84,84 22,84" fill="var(--sheet)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <polygon points="84,28 148,34 148,88 84,84" fill="var(--stage)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <line x1="22" y1="56" x2="84" y2="56" stroke="var(--rule)" strokeWidth="1" />
          <line x1="84" y1="56" x2="148" y2="61" stroke="var(--rule)" strokeWidth="1" />
          <rect x="34" y="38" width="32" height="4" fill="var(--accent)" />
        </svg>
      );
    case "fold-tabs":
      return (
        <svg viewBox="0 0 220 96" className="h-20 w-full max-w-[14rem] sm:h-24" aria-hidden="true">
          {/* 4-leaf zig-zag leporello */}
          <polygon points="14,22 64,14 64,78 14,86" fill="var(--sheet)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <polygon points="64,14 112,24 112,86 64,78" fill="var(--fold-back)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <polygon points="112,24 162,14 162,78 112,86" fill="var(--sheet)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <polygon points="162,14 206,24 206,86 162,78" fill="var(--stage)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <rect x="14" y="12" width="32" height="10" fill="var(--accent)" />
        </svg>
      );
    case "fold-accordion":
      return (
        <svg viewBox="0 0 200 96" className="h-20 w-full max-w-[13rem] sm:h-24" aria-hidden="true">
          {/* Pleated rows */}
          <rect x="18" y="10" width="164" height="14" fill="var(--sheet)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <polygon points="18,24 182,24 174,56 26,56" fill="var(--fold-back)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <rect x="18" y="56" width="164" height="14" fill="var(--sheet)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <rect x="18" y="70" width="164" height="14" fill="var(--stage)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <line x1="36" y1="38" x2="124" y2="38" stroke="var(--fold-on-back)" strokeWidth="1.5" />
        </svg>
      );
    case "fold-field":
      return (
        <svg viewBox="0 0 200 96" className="h-20 w-full max-w-[13rem] sm:h-24" aria-hidden="true">
          {/* Form slip */}
          <rect x="18" y="16" width="164" height="34" fill="var(--sheet)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <line x1="30" y1="33" x2="112" y2="33" stroke="var(--ink)" strokeWidth="1.5" />
          {/* Folded-back contrasting error edge */}
          <polygon points="18,50 182,50 174,78 26,78" fill="var(--accent)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <line x1="34" y1="64" x2="132" y2="64" stroke="var(--accent-ink)" strokeWidth="1.5" />
        </svg>
      );
    case "fold-button":
      return (
        <svg viewBox="0 0 180 96" className="h-20 w-full max-w-[11rem] sm:h-24" aria-hidden="true">
          {/* Square cut-paper button with large dog-ear corner turned back */}
          <polygon points="22,22 132,22 158,48 158,76 22,76" fill="var(--accent)" stroke="var(--on-block-1)" strokeWidth="1.2" />
          <polygon points="132,22 132,48 158,48" fill="var(--fold-back)" stroke="var(--on-block-1)" strokeWidth="1.2" />
          <line x1="40" y1="50" x2="108" y2="50" stroke="var(--accent-ink)" strokeWidth="2" />
        </svg>
      );
    case "fold-section":
      return (
        <svg viewBox="0 0 220 96" className="h-20 w-full max-w-[14rem] sm:h-24" aria-hidden="true">
          {/* Baseline surface */}
          <line x1="12" y1="82" x2="208" y2="82" stroke="var(--rule-strong)" strokeWidth="1.5" />
          {/* Sheet settling from entry tilt to flat */}
          <polygon points="26,20 194,20 208,76 12,76" fill="var(--sheet)" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <line x1="38" y1="42" x2="138" y2="42" stroke="var(--ink)" strokeWidth="1.6" />
          <line x1="38" y1="56" x2="172" y2="56" stroke="var(--ink-2)" strokeWidth="1.2" />
          <path d="M196 14 Q206 36 202 64" fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="3 3" />
        </svg>
      );
  }
}

/**
 * Nine large folded-paper object tiles on an uneven 12-column grid.
 * Hover or keyboard focus lifts a corner; activating jumps to that scene.
 */
export function ObjectIndex() {
  return (
    <section id="index" aria-labelledby="index-title" className="frame scroll-mt-20">
      <div className="leaf flex flex-wrap items-baseline justify-between gap-2 p-4 sm:py-4">
        <div>
          <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] text-ink-2">
            Index as objects
          </p>
          <h2 id="index-title" className="t-title mt-1">
            Nine folds, one material
          </h2>
        </div>
        <p className="t-small max-w-[38ch] text-ink-2">
          <span className="sm:hidden">Swipe across the 9 paper objects or tap any tile to jump.</span>
          <span className="hidden sm:inline">Pick any paper object to jump straight to its live scene.</span>
        </p>
      </div>

      <nav
        aria-label="Component object index"
        className="flex snap-x snap-mandatory gap-[var(--seam)] overflow-x-auto pb-1 sm:grid sm:grid-cols-6 sm:overflow-visible sm:pb-0 lg:grid-cols-12"
      >
        {TILE_LAYOUT.map(({ id, spanClass, toneClass }) => {
          const spec = COMPONENT_SPECS[id];
          return (
            <a
              key={id}
              href={`#${id}`}
              data-index-tile={id}
              className={cn(
                "leaf fold-corner group flex min-h-[10rem] w-[66vw] shrink-0 snap-start flex-col justify-between gap-2.5 p-3.5 transition-colors sm:min-h-[13.5rem] sm:w-auto sm:gap-3 sm:p-5",
                spanClass,
                toneClass,
              )}
            >
              <div className="flex items-baseline gap-2 pr-10 font-mono text-[0.7rem] uppercase tracking-[0.05em] opacity-75">
                <span className="shrink-0">{spec.number}</span>
                <span aria-hidden="true" className="opacity-45">
                  /
                </span>
                <span className="truncate">{spec.verb}</span>
              </div>

              <div className="my-auto flex items-center justify-center py-1 transition-transform duration-200 group-hover:-translate-y-0.5">
                <FoldObjectGlyph id={id} />
              </div>

              <div className="border-t border-current/20 pt-2.5">
                <p className="text-base font-semibold tracking-[-0.02em]">{spec.name}</p>
                <p className="mt-0.5 text-xs opacity-80">{spec.tileRole}</p>
              </div>
            </a>
          );
        })}
      </nav>
    </section>
  );
}
