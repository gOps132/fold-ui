"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DEFAULT_FIGURE_STYLE,
  FIGURE_PALETTES,
  FIGURE_TILT_RANGE,
  FIGURE_TURN_RANGE,
  buildFigureStyleSnippet,
  resolveFigurePalette,
  type FigureStyleConfig,
} from "./style-snippet";

const DynamicStyleFigure = dynamic(
  () => import("./moment-style-figure").then((mod) => mod.MomentStyleFigure),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="flex h-full w-full items-center justify-center"
      >
        <div className="h-44 w-44 border border-[var(--fold-rule)] bg-[var(--fold-face)]/20" />
      </div>
    ),
  },
);

/**
 * Moment 5: Live styling of one single folded heart (palette, shading,
 * paper texture, crease lines, viewing angle), paired with the exact copyable
 * CSS + props that reproduce what is shown. Never touches the page palette.
 */
export function MomentStyle() {
  const [config, setConfig] = React.useState<FigureStyleConfig>(
    DEFAULT_FIGURE_STYLE,
  );
  const [copied, setCopied] = React.useState(false);

  const activePalette = resolveFigurePalette(config.paletteId);
  const snippet = React.useMemo(
    () => buildFigureStyleSnippet(config),
    [config],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      id="style-figure"
      aria-labelledby="moment-5-heading"
      data-testid="moment-5-style"
      className="leaf leaf-2 px-4 py-8 sm:px-8 sm:py-12"
    >
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="moment-5-heading" className="t-title">
            Style one folded heart.
          </h2>
          <p className="mt-1 text-sm">
            These controls style only this heart. The rest of the page stays on your chosen paper palette.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-[var(--seam)] bg-[var(--seam)] border border-[var(--fold-rule-strong)] lg:grid-cols-12">
        {/* Left: figure preview stage + figure-only controls */}
        <div className="flex flex-col bg-[var(--fold-surface)] text-[var(--fold-ink)] lg:col-span-7">
          <div
            data-testid="moment-5-stage"
            className="relative flex h-[19rem] w-full items-center justify-center border-b border-[var(--fold-rule)] bg-[var(--fold-stage)] sm:h-[24rem]"
          >
            <DynamicStyleFigure config={config} />
          </div>

          <div className="grid grid-cols-1 gap-5 p-4 sm:grid-cols-2 sm:p-6">
            {/* Heart palette swatches */}
            <div className="sm:col-span-2">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold">
                  Heart palette (this heart only)
                </span>
                <span className="font-mono text-xs text-[var(--fold-ink-muted)]">
                  {activePalette.name}
                </span>
              </div>
              <div
                role="group"
                aria-label="Heart palette for this heart only"
                className="flex flex-wrap gap-2"
              >
                {FIGURE_PALETTES.map((palette) => {
                  const active = palette.id === config.paletteId;
                  return (
                    <button
                      key={palette.id}
                      type="button"
                      data-testid={`figure-palette-${palette.id}`}
                      aria-pressed={active}
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          paletteId: palette.id,
                        }))
                      }
                      className={cn(
                        "press inline-flex min-h-10 items-center gap-2 border px-2.5 py-1.5 text-xs font-medium",
                        active
                          ? "border-[var(--fold-accent)] bg-[var(--fold-stage)] text-[var(--fold-ink)] ring-1 ring-[var(--fold-accent)]"
                          : "border-[var(--fold-rule)] bg-[var(--fold-surface)] text-[var(--fold-ink)] hover:border-[var(--fold-rule-strong)]",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-flex h-4 w-6 shrink-0 border border-black/25"
                      >
                        <span
                          className="h-full w-1/2"
                          style={{ backgroundColor: palette.face }}
                        />
                        <span
                          className="h-full w-1/2"
                          style={{ backgroundColor: palette.back }}
                        />
                      </span>
                      <span>{palette.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Heart shading */}
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="flex items-baseline justify-between gap-2 font-semibold">
                <span>Heart shading</span>
                <span className="font-mono text-xs text-[var(--fold-ink-muted)]">
                  {config.shading.toFixed(2)}
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={config.shading}
                data-testid="figure-shading"
                aria-label="Heart shading"
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    shading: Number(e.target.value),
                  }))
                }
                className="h-9 w-full accent-[var(--fold-accent)]"
              />
            </label>

            {/* Heart paper texture */}
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="flex items-baseline justify-between gap-2 font-semibold">
                <span>Heart paper texture</span>
                <span className="font-mono text-xs text-[var(--fold-ink-muted)]">
                  {config.grain.toFixed(2)}
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={0.25}
                step={0.01}
                value={config.grain}
                data-testid="figure-grain"
                aria-label="Heart paper texture"
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    grain: Number(e.target.value),
                  }))
                }
                className="h-9 w-full accent-[var(--fold-accent)]"
              />
            </label>

            {/* Heart viewing angle: tilt */}
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="flex items-baseline justify-between gap-2 font-semibold">
                <span>Heart view tilt</span>
                <span className="font-mono text-xs text-[var(--fold-ink-muted)]">
                  {config.tilt} deg
                </span>
              </span>
              <input
                type="range"
                min={FIGURE_TILT_RANGE.min}
                max={FIGURE_TILT_RANGE.max}
                step={1}
                value={config.tilt}
                data-testid="figure-tilt"
                aria-label="Heart view tilt"
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    tilt: Number(e.target.value),
                  }))
                }
                className="h-9 w-full accent-[var(--fold-accent)]"
              />
            </label>

            {/* Heart viewing angle: turn */}
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="flex items-baseline justify-between gap-2 font-semibold">
                <span>Heart view turn</span>
                <span className="font-mono text-xs text-[var(--fold-ink-muted)]">
                  {config.turn} deg
                </span>
              </span>
              <input
                type="range"
                min={FIGURE_TURN_RANGE.min}
                max={FIGURE_TURN_RANGE.max}
                step={1}
                value={config.turn}
                data-testid="figure-turn"
                aria-label="Heart view turn"
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    turn: Number(e.target.value),
                  }))
                }
                className="h-9 w-full accent-[var(--fold-accent)]"
              />
            </label>

            {/* Heart crease lines */}
            <div className="flex items-center justify-between gap-3 border-t border-[var(--fold-rule)] pt-4 sm:col-span-2">
              <span className="text-sm font-semibold">Heart crease lines</span>
              <button
                type="button"
                data-testid="figure-lines"
                aria-label="Toggle heart crease lines"
                aria-pressed={config.lines}
                onClick={() =>
                  setConfig((prev) => ({ ...prev, lines: !prev.lines }))
                }
                className="press min-h-10 border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)] px-3.5 text-sm font-medium text-[var(--fold-ink)] hover:bg-[var(--fold-surface)]"
              >
                {config.lines ? "Shown" : "Hidden"}
              </button>
            </div>
          </div>
        </div>

        {/* Right: exact CSS & props panel with one copy button */}
        <div className="flex flex-col bg-[var(--fold-surface)] text-[var(--fold-ink)] lg:col-span-5">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--fold-rule)] bg-[var(--fold-stage)] px-4 py-3 sm:px-5">
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.12em]">
              CSS and props for this heart
            </span>
            <button
              type="button"
              data-testid="style-copy-btn"
              onClick={handleCopy}
              aria-label={
                copied ? "Copied heart CSS and props" : "Copy heart CSS and props"
              }
              className="press inline-flex min-h-9 shrink-0 items-center gap-1.5 border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] px-3 text-xs font-semibold text-[var(--fold-ink)] hover:bg-[var(--fold-stage)]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <pre
            data-testid="style-code-output"
            className="flex-1 overflow-x-auto bg-[var(--fold-surface)] p-4 font-mono text-xs leading-6 text-[var(--fold-ink)] sm:p-5 sm:text-[13px]"
          >
            <code>{snippet}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
