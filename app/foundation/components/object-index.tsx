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
 * Uneven 12-column desktop partition (5+4+3, 3+5+4, 4+3+5) rotating Wada dyes
 * and paper tones so no adjacent tiles share a ground. Each tile displays a
 * large folded-paper object and only the component name.
 */
const TILE_LAYOUT: readonly TileLayout[] = [
  { id: "fold-nav", spanClass: "col-span-1 sm:col-span-3 lg:col-span-5", toneClass: "leaf-1" },
  { id: "fold-card", spanClass: "col-span-1 sm:col-span-3 lg:col-span-4", toneClass: "bg-[var(--stage)]" },
  { id: "fold-dialog", spanClass: "col-span-1 sm:col-span-2 lg:col-span-3", toneClass: "leaf-3" },
  { id: "fold-menu", spanClass: "col-span-1 sm:col-span-2 lg:col-span-3", toneClass: "leaf-2" },
  { id: "fold-tabs", spanClass: "col-span-1 sm:col-span-2 lg:col-span-5", toneClass: "" },
  { id: "fold-accordion", spanClass: "col-span-1 sm:col-span-3 lg:col-span-4", toneClass: "leaf-1" },
  { id: "fold-field", spanClass: "col-span-1 sm:col-span-3 lg:col-span-4", toneClass: "leaf-3" },
  { id: "fold-button", spanClass: "col-span-1 sm:col-span-2 lg:col-span-3", toneClass: "bg-[var(--stage)]" },
  { id: "fold-section", spanClass: "col-span-2 sm:col-span-4 lg:col-span-5", toneClass: "leaf-2" },
];

/**
 * Oversized folded-paper architectural still objects filling each index tile.
 * Uses active Wada paper and dye tokens with sharp square geometry.
 */
function FoldObjectGlyph({ id }: { id: (typeof SCENE_ORDER)[number] }) {
  switch (id) {
    case "fold-nav":
      return (
        <svg viewBox="0 0 280 150" className="h-36 w-full sm:h-48" aria-hidden="true">
          {/* Masthead strip */}
          <rect x="12" y="14" width="256" height="32" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="26" y="26" width="44" height="8" fill="var(--ink)" />
          <rect x="208" y="22" width="46" height="16" fill="var(--accent)" />
          {/* Hinged flap hanging downward */}
          <polygon points="18,46 262,46 246,134 34,134" fill="var(--stage)" stroke="var(--ink)" strokeWidth="1.5" />
          <line x1="18" y1="46" x2="262" y2="46" stroke="var(--accent)" strokeWidth="3" />
          <rect x="48" y="70" width="94" height="8" fill="var(--ink)" fillOpacity="0.72" />
          <rect x="48" y="92" width="152" height="6" fill="var(--ink)" fillOpacity="0.35" />
          <rect x="48" y="108" width="120" height="6" fill="var(--ink)" fillOpacity="0.28" />
        </svg>
      );
    case "fold-card":
      return (
        <svg viewBox="0 0 260 150" className="h-36 w-full sm:h-48" aria-hidden="true">
          {/* Dyed reverse face */}
          <polygon points="134,20 242,32 242,134 134,122" fill="var(--block-1)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="154" y="54" width="60" height="7" fill="var(--on-block-1)" fillOpacity="0.75" />
          <rect x="154" y="72" width="48" height="5" fill="var(--on-block-1)" fillOpacity="0.4" />
          {/* Front paper face mid-turn */}
          <polygon points="18,30 134,14 134,124 18,138" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="36" y="56" width="74" height="8" fill="var(--ink)" />
          <rect x="36" y="76" width="58" height="6" fill="var(--ink-2)" fillOpacity="0.6" />
          <rect x="36" y="102" width="32" height="6" fill="var(--accent)" />
          {/* Central hinge line */}
          <line x1="134" y1="8" x2="134" y2="142" stroke="var(--accent)" strokeWidth="2" />
        </svg>
      );
    case "fold-dialog":
      return (
        <svg viewBox="0 0 240 150" className="h-36 w-full sm:h-48" aria-hidden="true">
          {/* Envelope back */}
          <rect x="20" y="60" width="200" height="78" fill="var(--stage)" stroke="var(--ink)" strokeWidth="1.5" />
          {/* Unfolding letter rising from pocket */}
          <polygon points="36,12 204,12 204,96 36,96" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="54" y="30" width="92" height="8" fill="var(--ink)" />
          <rect x="54" y="48" width="128" height="5" fill="var(--ink-2)" fillOpacity="0.65" />
          <rect x="54" y="62" width="108" height="5" fill="var(--ink-2)" fillOpacity="0.5" />
          {/* Front folded envelope flaps */}
          <polygon points="20,60 120,104 220,60 220,138 20,138" fill="var(--block-1)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="106" y="96" width="28" height="14" fill="var(--accent)" />
        </svg>
      );
    case "fold-menu":
      return (
        <svg viewBox="0 0 240 150" className="h-36 w-full sm:h-48" aria-hidden="true">
          {/* Trigger bar */}
          <rect x="20" y="12" width="96" height="26" fill="var(--block-1)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="34" y="22" width="54" height="6" fill="var(--on-block-1)" />
          {/* Pocket map 4-panel unfold */}
          <polygon points="20,38 118,38 118,134 20,134" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.5" />
          <polygon points="118,38 220,48 220,142 118,134" fill="var(--stage)" stroke="var(--ink)" strokeWidth="1.5" />
          <line x1="20" y1="86" x2="118" y2="86" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <line x1="118" y1="86" x2="220" y2="95" stroke="var(--rule-strong)" strokeWidth="1.2" />
          <rect x="36" y="54" width="56" height="8" fill="var(--accent)" />
          <rect x="36" y="102" width="64" height="6" fill="var(--ink)" fillOpacity="0.6" />
          <rect x="136" y="68" width="58" height="6" fill="var(--ink)" fillOpacity="0.45" />
        </svg>
      );
    case "fold-tabs":
      return (
        <svg viewBox="0 0 280 150" className="h-36 w-full sm:h-48" aria-hidden="true">
          {/* 4-leaf zig-zag leporello */}
          <polygon points="12,30 78,16 78,124 12,138" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.5" />
          <polygon points="78,16 142,32 142,138 78,124" fill="var(--block-3)" stroke="var(--ink)" strokeWidth="1.5" />
          <polygon points="142,32 208,16 208,124 142,138" fill="var(--stage)" stroke="var(--ink)" strokeWidth="1.5" />
          <polygon points="208,16 268,32 268,138 208,124" fill="var(--block-1)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="12" y="14" width="44" height="16" fill="var(--accent)" />
          <rect x="24" y="56" width="38" height="6" fill="var(--ink)" />
          <rect x="156" y="56" width="38" height="6" fill="var(--ink)" fillOpacity="0.65" />
        </svg>
      );
    case "fold-accordion":
      return (
        <svg viewBox="0 0 260 150" className="h-36 w-full sm:h-48" aria-hidden="true">
          {/* Concertina pleated stack */}
          <rect x="16" y="12" width="228" height="22" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.5" />
          <polygon points="16,34 244,34 232,86 28,86" fill="var(--block-2)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="16" y="86" width="228" height="24" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="16" y="110" width="228" height="26" fill="var(--stage)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="34" y="20" width="54" height="6" fill="var(--ink)" />
          <rect x="44" y="54" width="136" height="8" fill="var(--on-block-2)" fillOpacity="0.85" />
          <rect x="34" y="95" width="76" height="6" fill="var(--ink)" />
          <rect x="34" y="120" width="64" height="6" fill="var(--ink-2)" />
        </svg>
      );
    case "fold-field":
      return (
        <svg viewBox="0 0 260 150" className="h-36 w-full sm:h-48" aria-hidden="true">
          {/* Input slip */}
          <rect x="16" y="22" width="228" height="54" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="34" y="45" width="132" height="8" fill="var(--ink)" />
          {/* Contrasting error flap folded below */}
          <polygon points="16,76 244,76 232,126 28,126" fill="var(--accent)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="40" y="97" width="154" height="8" fill="var(--accent-ink)" />
        </svg>
      );
    case "fold-button":
      return (
        <svg viewBox="0 0 240 150" className="h-36 w-full sm:h-48" aria-hidden="true">
          {/* Cut square button with large turned dog-ear */}
          <polygon points="18,32 174,32 222,80 222,120 18,120" fill="var(--block-1)" stroke="var(--ink)" strokeWidth="1.5" />
          <polygon points="174,32 174,80 222,80" fill="var(--accent)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="42" y="72" width="102" height="10" fill="var(--on-block-1)" />
        </svg>
      );
    case "fold-section":
      return (
        <svg viewBox="0 0 280 150" className="h-36 w-full sm:h-48" aria-hidden="true">
          {/* Ground plane */}
          <line x1="12" y1="132" x2="268" y2="132" stroke="currentColor" strokeOpacity="0.6" strokeWidth="2" />
          {/* Full panel tilting forward to flat */}
          <polygon points="34,22 246,22 268,122 12,122" fill="var(--sheet)" stroke="var(--ink)" strokeWidth="1.5" />
          <rect x="52" y="54" width="136" height="10" fill="var(--ink)" />
          <rect x="52" y="78" width="176" height="7" fill="var(--ink-2)" fillOpacity="0.65" />
          <rect x="52" y="96" width="112" height="7" fill="var(--accent)" />
        </svg>
      );
  }
}

/**
 * Nine oversized folded-paper tiles on an uneven 12-column grid.
 * Hover or focus lifts a corner; activating jumps straight to that scene.
 */
export function ObjectIndex() {
  return (
    <section id="index" aria-labelledby="index-title" className="frame scroll-mt-20">
      <div className="leaf flex flex-wrap items-baseline justify-between gap-3 px-5 py-6 sm:px-8 lg:px-14">
        <h2
          id="index-title"
          className="font-semibold tracking-[-0.03em] text-ink"
          style={{ fontSize: "clamp(1.65rem, 2.8vw, 2.25rem)", lineHeight: 1.08 }}
        >
          Nine folds
        </h2>
        <p className="text-sm text-ink-2 sm:text-base">
          Select any folded object to jump to its scene.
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
                "leaf fold-corner group flex min-h-[14.5rem] w-[72vw] shrink-0 snap-start flex-col justify-between gap-4 p-5 transition-colors sm:min-h-[18.5rem] sm:w-auto sm:p-6 lg:min-h-[20rem] lg:p-7",
                spanClass,
                toneClass,
              )}
            >
              <div className="my-auto flex items-center justify-center transition-transform duration-200 group-hover:-translate-y-1">
                <FoldObjectGlyph id={id} />
              </div>

              <p className="pt-2 text-lg font-semibold tracking-[-0.02em] sm:text-xl">
                {spec.name}
              </p>
            </a>
          );
        })}
      </nav>
    </section>
  );
}
