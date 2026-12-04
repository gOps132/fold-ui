"use client";

import * as React from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Layers,
  Moon,
  ScrollText,
  SlidersHorizontal,
  Sun,
  Terminal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";
import {
  ScrollFoldFlap,
  ScrollFoldStack,
} from "@/registry/fold-ui/scroll-fold-stack/scroll-fold-stack";
import { ViewportUnfold } from "@/registry/fold-ui/viewport-unfold/viewport-unfold";

type SurfacePreset = "default" | "dark" | "paper";

const REGISTRY_BASE = "https://fold-ui.vercel.app/r";

function CopyCommand({
  command,
  label,
}: {
  command: string;
  label?: string;
}) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/60 px-3.5 py-2.5 font-mono text-xs sm:text-sm">
      <div className="flex items-center gap-2.5 overflow-x-auto">
        <Terminal className="size-3.5 shrink-0 text-muted-foreground" />
        <code className="whitespace-nowrap text-foreground">
          {label ? <span className="text-muted-foreground">{label} </span> : null}
          {command}
        </code>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-sans font-medium text-foreground transition-colors hover:bg-accent"
        aria-label="Copy install command"
      >
        {copied ? (
          <>
            <Check className="size-3.5" />
            Copied
          </>
        ) : (
          <>
            <Copy className="size-3.5" />
            Copy
          </>
        )}
      </button>
    </div>
  );
}

export function DemoPlayground() {
  const [surface, setSurface] = React.useState<SurfacePreset>("default");

  // FoldDrawer controls
  const [drawerOpen, setDrawerOpen] = React.useState(true);
  const [drawerAngle, setDrawerAngle] = React.useState(-86);
  const [drawerDuration, setDrawerDuration] = React.useState(340);
  const [drawerPerspective, setDrawerPerspective] = React.useState(1200);
  const [drawerCrease, setDrawerCrease] = React.useState(0.28);
  const [selectedTags, setSelectedTags] = React.useState<string[]>([
    "3D Hinge",
    "Zero Deps",
  ]);

  // ScrollFoldStack controls
  const stackScrollRef = React.useRef<HTMLDivElement | null>(null);
  const [stackOrder, setStackOrder] = React.useState<"bottom-up" | "top-down">(
    "bottom-up"
  );
  const [stackProgress, setStackProgress] = React.useState(0);

  // ViewportUnfold controls
  const viewportScrollRef = React.useRef<HTMLDivElement | null>(null);
  const [viewportFold, setViewportFold] = React.useState(1);

  React.useEffect(() => {
    document.documentElement.dataset.surface = surface;
  }, [surface]);

  const creaseColor = surface === "paper" ? "54 38 22" : "0 0 0";

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top navigation & Surface Switcher */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex size-7 items-center justify-center rounded-md border border-border bg-card shadow-xs">
              <Layers className="size-4" />
            </div>
            <span className="font-semibold tracking-tight">fold-ui</span>
            <span className="hidden rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-block">
              shadcn registry
            </span>
          </div>

          {/* Material / Surface Switcher */}
          <div
            role="radiogroup"
            aria-label="Surface theme"
            className="inline-flex items-center rounded-lg border border-border bg-muted p-0.5 text-xs font-medium"
          >
            {(
              [
                { id: "default", label: "Default", icon: Sun },
                { id: "dark", label: "Dark", icon: Moon },
                { id: "paper", label: "Paper", icon: ScrollText },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = surface === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSurface(id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors",
                    active
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="size-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-5 py-12 sm:py-16">
        {/* Hero */}
        <section className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <h1 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-5xl">
              3D hinged folding primitives for shadcn/ui.
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Surface-agnostic, zero-dependency React components for tactile 3D
              folding drawers, sequential scroll-linked headers, and viewport
              reveals. Switch the surface above to see them adapt from clean
              shadcn cards to dark mode or warm paper.
            </p>
          </div>

          <div className="max-w-2xl">
            <CopyCommand
              command={`npx shadcn@latest add ${REGISTRY_BASE}/fold-ui.json`}
            />
          </div>

          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            <a
              href="#fold-drawer"
              className="rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground hover:bg-accent"
            >
              01. FoldDrawer
            </a>
            <a
              href="#scroll-fold-stack"
              className="rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground hover:bg-accent"
            >
              02. ScrollFoldStack
            </a>
            <a
              href="#viewport-unfold"
              className="rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground hover:bg-accent"
            >
              03. ViewportUnfold
            </a>
          </div>
        </section>

        {/* 1. FoldDrawer */}
        <section id="fold-drawer" className="flex flex-col gap-5 scroll-mt-20">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">01</span>
              <h2 className="text-2xl font-semibold tracking-tight">
                FoldDrawer
              </h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Toggleable 3D hinged drawer powered by CSS{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                grid-template-rows: 0fr → 1fr
              </code>{" "}
              and{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                rotateX
              </code>{" "}
              with dynamic crease shading and automatic{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                prefers-reduced-motion
              </code>{" "}
              support.
            </p>
          </div>

          <CopyCommand
            command={`npx shadcn@latest add ${REGISTRY_BASE}/fold-drawer.json`}
          />

          <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
            {/* Interactive Preview */}
            <div className="flex flex-col rounded-xl border border-border bg-muted/40 p-5">
              <div className="flex flex-col">
                <button
                  type="button"
                  onClick={() => setDrawerOpen((o) => !o)}
                  aria-expanded={drawerOpen}
                  className={cn(
                    "relative z-10 flex w-full items-center justify-between gap-3 border border-border bg-card px-4 py-3 text-left text-sm font-medium shadow-xs transition-[background-color,border-radius] duration-200 hover:bg-accent/60",
                    drawerOpen ? "rounded-t-lg" : "rounded-lg"
                  )}
                >
                  <span className="inline-flex items-center gap-2">
                    <SlidersHorizontal className="size-4 text-muted-foreground" />
                    Filter Panel
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      {selectedTags.length} active
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "size-4 text-muted-foreground transition-transform duration-300",
                      drawerOpen && "rotate-180"
                    )}
                  />
                </button>

                <FoldDrawer
                  open={drawerOpen}
                  angle={drawerAngle}
                  duration={drawerDuration}
                  perspective={drawerPerspective}
                  creaseOpacity={drawerCrease}
                  creaseColor={creaseColor}
                  flapClassName="overflow-hidden rounded-b-lg border-x border-b border-border bg-card shadow-xs"
                >
                  <div className="p-4">
                    <p className="mb-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Toggle attributes
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {[
                        "3D Hinge",
                        "Zero Deps",
                        "Auto Height",
                        "Crease Shadow",
                        "Reduced Motion",
                        "Theme Neutral",
                      ].map((tag) => {
                        const active = selectedTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleTag(tag)}
                            className={cn(
                              "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-muted/60 text-foreground hover:bg-accent"
                            )}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                      Notice how the crease shadow deepens at the top hinge as
                      the panel folds away, and height collapses smoothly without
                      any hardcoded max-height.
                    </p>
                  </div>
                </FoldDrawer>
              </div>
            </div>

            {/* Sliders */}
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 text-xs">
              <div className="flex flex-col gap-3.5">
                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between">
                    <span className="font-medium">Angle</span>
                    <span className="font-mono text-muted-foreground">
                      {drawerAngle}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-90}
                    max={-20}
                    value={drawerAngle}
                    onChange={(e) => setDrawerAngle(Number(e.target.value))}
                    className="accent-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between">
                    <span className="font-medium">Duration</span>
                    <span className="font-mono text-muted-foreground">
                      {drawerDuration}ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={150}
                    max={800}
                    step={10}
                    value={drawerDuration}
                    onChange={(e) => setDrawerDuration(Number(e.target.value))}
                    className="accent-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between">
                    <span className="font-medium">Perspective</span>
                    <span className="font-mono text-muted-foreground">
                      {drawerPerspective}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={400}
                    max={2000}
                    step={50}
                    value={drawerPerspective}
                    onChange={(e) =>
                      setDrawerPerspective(Number(e.target.value))
                    }
                    className="accent-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between">
                    <span className="font-medium">Crease Shadow</span>
                    <span className="font-mono text-muted-foreground">
                      {Math.round(drawerCrease * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.55}
                    step={0.02}
                    value={drawerCrease}
                    onChange={(e) => setDrawerCrease(Number(e.target.value))}
                    className="accent-primary"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => setDrawerOpen((o) => !o)}
                className="w-full rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                {drawerOpen ? "Fold Up" : "Unfold Down"}
              </button>
            </div>
          </div>
        </section>

        {/* 2. ScrollFoldStack */}
        <section
          id="scroll-fold-stack"
          className="flex flex-col gap-5 scroll-mt-20"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground">
                  02
                </span>
                <h2 className="text-2xl font-semibold tracking-tight">
                  ScrollFoldStack
                </h2>
              </div>
              <p className="max-w-2xl text-sm text-muted-foreground">
                Coordinates multiple{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                  {"<ScrollFoldFlap>"}
                </code>{" "}
                panels to fold sequentially as you scroll. Uses{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                  ResizeObserver
                </code>{" "}
                for automatic height measurement.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono text-muted-foreground">
                Fold: {Math.round(stackProgress * 100)}%
              </span>
              <div className="inline-flex rounded-lg border border-border bg-muted p-0.5 font-medium">
                {(["bottom-up", "top-down"] as const).map((ord) => (
                  <button
                    key={ord}
                    type="button"
                    onClick={() => setStackOrder(ord)}
                    className={cn(
                      "rounded-md px-2.5 py-1 transition-colors",
                      stackOrder === ord
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {ord}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <CopyCommand
            command={`npx shadcn@latest add ${REGISTRY_BASE}/scroll-fold-stack.json`}
          />

          {/* Scrollable preview container */}
          <div className="overflow-hidden rounded-xl border border-border bg-muted/30">
            <div
              ref={stackScrollRef}
              className="relative h-[420px] overflow-y-auto"
            >
              <ScrollFoldStack
                order={stackOrder}
                scrollContainerRef={stackScrollRef}
                reserveHeight
                creaseColor={creaseColor}
                onProgressChange={setStackProgress}
              >
                {/* Pinned top bar (not a flap, always visible) */}
                <div className="flex items-center justify-between border-b border-border bg-card px-5 py-3">
                  <span className="text-sm font-semibold">
                    Sticky Navigation
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Scroll inside this box ↓
                  </span>
                </div>

                {/* Flap 1: Filter / Search strip */}
                <ScrollFoldFlap
                  scrollRange={90}
                  flapClassName="border-b border-border bg-card"
                >
                  <div className="flex flex-wrap items-center gap-2 px-5 py-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      Flap 1 (Tags):
                    </span>
                    {["Illustration", "Concept Art", "Character", "3D", "UI"].map(
                      (chip) => (
                        <span
                          key={chip}
                          className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs"
                        >
                          {chip}
                        </span>
                      )
                    )}
                  </div>
                </ScrollFoldFlap>

                {/* Flap 2: Hero / Announcement */}
                <ScrollFoldFlap
                  scrollRange={90}
                  flapClassName="border-b border-border bg-card"
                >
                  <div className="px-5 py-4">
                    <p className="text-sm font-semibold">
                      Flap 2 (Hero Banner)
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      In <code>bottom-up</code> mode, this bottom flap folds away
                      first (0–90px), followed by the tag strip above it
                      (90–180px), leaving only the compact top bar.
                    </p>
                  </div>
                </ScrollFoldFlap>
              </ScrollFoldStack>

              {/* Scrollable body content */}
              <div className="grid gap-3 p-5 sm:grid-cols-2">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-border bg-card p-4"
                  >
                    <div className="text-xs font-mono text-muted-foreground">
                      Item 0{idx + 1}
                    </div>
                    <div className="mt-1 text-sm font-medium">
                      Scrollable Catalog Card
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Keep scrolling to watch both header flaps hinge upward
                      sequentially.
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. ViewportUnfold */}
        <section
          id="viewport-unfold"
          className="flex flex-col gap-5 scroll-mt-20"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground">
                  03
                </span>
                <h2 className="text-2xl font-semibold tracking-tight">
                  ViewportUnfold
                </h2>
              </div>
              <p className="max-w-2xl text-sm text-muted-foreground">
                Starts folded while below the viewport and unfolds smoothly from{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                  76° → 0°
                </code>{" "}
                as it enters view. Ideal for footers and editorial callouts.
              </p>
            </div>

            <span className="font-mono text-xs text-muted-foreground">
              Unfolded: {Math.round((1 - viewportFold) * 100)}%
            </span>
          </div>

          <CopyCommand
            command={`npx shadcn@latest add ${REGISTRY_BASE}/viewport-unfold.json`}
          />

          <div className="overflow-hidden rounded-xl border border-border bg-muted/30">
            <div
              ref={viewportScrollRef}
              className="relative h-[360px] overflow-y-auto p-5"
            >
              <div className="flex h-[320px] flex-col items-center justify-center rounded-lg border border-dashed border-border text-center">
                <p className="text-sm font-medium">
                  Scroll down inside this preview ↓
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  The sheet below will hinge flat as it enters the viewport.
                </p>
              </div>

              <div className="mt-6">
                <ViewportUnfold
                  scrollContainerRef={viewportScrollRef}
                  creaseColor={creaseColor}
                  onFoldChange={setViewportFold}
                  sheetClassName="rounded-xl border border-border bg-card p-6 shadow-xs"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-base font-semibold">
                        Unfolded on Viewport Entry
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Driven by a single rAF-throttled scroll listener and CSS
                        3D transforms. No layout thrashing.
                      </p>
                    </div>
                    <span className="inline-flex w-fit rounded-full border border-border bg-muted px-3 py-1 font-mono text-xs">
                      rotateX(76° → 0°)
                    </span>
                  </div>
                </ViewportUnfold>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Real window-scroll ViewportUnfold Footer */}
      <ViewportUnfold
        creaseColor={creaseColor}
        className="mt-12"
        sheetClassName="border-t border-border bg-card"
      >
        <footer className="mx-auto flex max-w-5xl flex-col gap-2 px-5 py-10 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-semibold text-foreground">fold-ui</span> —
            built for the shadcn registry. This footer itself uses{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono">
              {"<ViewportUnfold>"}
            </code>
            .
          </div>
          <div className="font-mono">
            /r/fold-drawer.json · /r/scroll-fold-stack.json ·
            /r/viewport-unfold.json
          </div>
        </footer>
      </ViewportUnfold>
    </div>
  );
}
