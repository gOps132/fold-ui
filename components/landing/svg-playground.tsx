"use client";

import * as React from "react";
import type { SvgReport } from "@/registry/fold-ui/lib/fold-ui/origami/svg";
import { OrigamiSvg } from "@/registry/fold-ui/origami-svg/origami-svg";

// Original shapes only: the fold-ui mark and plain geometry.
const SAMPLES = [
  {
    name: "fold-ui mark",
    svg: `<svg viewBox="0 0 20 20"><path d="M2 2h16v9l-7 7H2z"/></svg>`,
  },
  {
    name: "Ring",
    svg: `<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 1a11 11 0 1 0 0 22a11 11 0 1 0 0-22zm0 6a5 5 0 1 1 0 10a5 5 0 1 1 0-10z"/></svg>`,
  },
  {
    name: "Arrow",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.5"><path d="M4 12h15M13 5l7 7-7 7"/></svg>`,
  },
  {
    name: "Frame",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2"><rect x="3" y="3" width="18" height="18"/><path d="M3 12h9V3"/></svg>`,
  },
] as const;

function describe(report: SvgReport | undefined) {
  if (!report) return "";
  if (report.fallback) return `${report.fallback}, so it folds a plain square instead.`;
  const parts = [
    `${report.shapes} ${report.shapes === 1 ? "shape" : "shapes"}`,
    `${report.points} points`,
    report.holes ? `${report.holes} ${report.holes === 1 ? "hole" : "holes"}` : "",
    `${report.strips} ${report.strips === 1 ? "strip" : "strips"}`,
  ].filter(Boolean);
  return `${parts.join(", ")}.${report.warnings.length ? ` ${report.warnings[0]}.` : ""}`;
}

export function SvgPlayground() {
  const [source, setSource] = React.useState<string>(SAMPLES[0].svg);
  const svg = React.useDeferredValue(source);
  const [report, setReport] = React.useState<SvgReport>();
  const id = React.useId();
  const sample = SAMPLES.find((s) => s.svg === source);

  return (
    <div className="grid gap-6">
      <OrigamiSvg
          svg={svg}
          label={sample ? `The ${sample.name}, folded from paper strips` : "Your SVG, folded from paper strips"}
          scene={{ stagger: 0, response: 0.8 }}
          onReport={setReport}
          caption={<span className="t-small text-ink-2">Drag sideways or flick it.</span>}
          toggleClassName="press target border border-rule px-3 py-1 font-medium text-ink hover:border-rule-strong"
          canvasClassName="paper-sheet block h-[clamp(12rem,32vw,20rem)] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        />
      <ul aria-label="Shapes" className="flex flex-wrap gap-2">
        {SAMPLES.map((s) => (
          <li key={s.name}>
            <button
              type="button"
              aria-pressed={source === s.svg}
              onClick={() => setSource(s.svg)}
              className="press target min-h-9 border border-rule px-3.5 t-small hover:border-rule-strong aria-pressed:border-ink"
            >
              {s.name}
            </button>
          </li>
        ))}
      </ul>
      <div className="grid gap-1.5">
        <label htmlFor={id} className="t-small text-ink-2">
          SVG markup
        </label>
        <textarea
          id={id}
          value={source}
          rows={4}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => setSource(event.target.value)}
          className="w-full resize-y border border-rule-strong bg-paper px-3 py-2 font-mono text-[0.8125rem] leading-relaxed text-ink"
        />
        <p aria-live="polite" className="t-small text-ink-2">
          {describe(report)}
        </p>
      </div>
    </div>
  );
}
