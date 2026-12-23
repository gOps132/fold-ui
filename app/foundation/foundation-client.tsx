"use client";

import * as React from "react";
import { FoldNav } from "@/registry/fold-ui/fold-nav/fold-nav";
import { COMPONENT_SPECS, SCENE_ORDER } from "./data";
import { PaperControls } from "./paper-controls";
import { OpeningSheet } from "./opening-sheet";
import { ObjectIndex } from "./object-index";
import { ScenesA } from "./scenes-a";
import { ScenesB } from "./scenes-b";
import { ScenesC } from "./scenes-c";
import { ExtrasAndClosing } from "./extras-and-closing";

/**
 * Full /foundation showcase:
 * - Page's own FoldNav masthead with live PaperControls (Wada palette, dark mode, grain, speed)
 * - Opening ("One sheet becomes an interface")
 * - Object Index (9 uneven folded-paper tiles)
 * - Nine distinct component scenes + engineering band (Primitives, lazy OrigamiFigure) + Closing mini-page
 */
export function FoundationClient() {
  const [grain, setGrain] = React.useState(1);
  const [speed, setSpeed] = React.useState(1);
  const [pageDrawerOpen, setPageDrawerOpen] = React.useState(false);

  return (
    <div
      style={
        {
          "--fold-grain": String(grain),
          "--fold-speed": String(speed),
        } as React.CSSProperties
      }
    >
      <FoldNav
        brand={
          <span className="inline-flex items-center gap-2 font-semibold tracking-[-0.02em]">
            <span
              className="relative inline-block h-4 w-4 border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)]"
              aria-hidden="true"
            >
              <span
                className="absolute right-0 top-0 block h-2 w-2 bg-[var(--fold-back)]"
                style={{ clipPath: "polygon(0 0, 0 100%, 100% 100%)" }}
              />
            </span>
            <span>fold-ui</span>
          </span>
        }
        brandHref="/"
        subtitle="Fold Foundation"
        items={[
          { href: "#index", label: "Index" },
          { href: "#fold-nav", label: "Scenes" },
          { href: "/sdk", label: "SDK" },
          { href: "/playground", label: "Playground" },
          { href: "/concept", label: "Example" },
        ]}
        drawerLabel="Index"
        drawerOpen={pageDrawerOpen}
        onDrawerOpenChange={setPageDrawerOpen}
        drawerTone="ink"
        drawerContent={
          <div className="grid gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-mono text-[0.72rem] uppercase tracking-[0.06em] opacity-75">
                Jump directly to any folded scene
              </p>
              <a
                href="#primitives"
                onClick={() => setPageDrawerOpen(false)}
                className="font-mono text-xs underline underline-offset-4 hover:opacity-80"
              >
                Primitives &amp; Optional Engine
              </a>
            </div>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {SCENE_ORDER.map((id) => {
                const spec = COMPONENT_SPECS[id];
                return (
                  <a
                    key={id}
                    href={`#${id}`}
                    onClick={() => setPageDrawerOpen(false)}
                    className="flex flex-col justify-between gap-1 border border-current/25 p-3 transition-colors hover:border-current"
                  >
                    <span className="font-mono text-[0.68rem] opacity-70">{spec.number}</span>
                    <span className="text-sm font-semibold">{spec.name}</span>
                    <span className="text-xs opacity-75">{spec.tileRole}</span>
                  </a>
                );
              })}
            </div>
          </div>
        }
        utility={
          <PaperControls
            grain={grain}
            speed={speed}
            onGrainChange={setGrain}
            onSpeedChange={setSpeed}
          />
        }
        speed={speed}
        containerClassName="wrap"
      />

      <main className="wrap frame py-[var(--seam)]">
        <OpeningSheet speed={speed} />
        <ObjectIndex />
        <ScenesA
          speed={speed}
          pageDrawerOpen={pageDrawerOpen}
          onTogglePageDrawer={() => setPageDrawerOpen((v) => !v)}
        />
        <ScenesB speed={speed} />
        <ScenesC speed={speed} />
        <ExtrasAndClosing speed={speed} grain={grain} />
      </main>
    </div>
  );
}
