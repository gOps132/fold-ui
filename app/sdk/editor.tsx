"use client";

import * as React from "react";
import { CopyButton } from "@/components/landing/copy";
import { defineFoldOrigami, type FoldOrigamiElement } from "@/registry/fold-ui/lib/fold-ui/origami/element";
import { copyInto, parseMarkup } from "./markup";

const STAR = `  <svg viewBox="0 0 100 100">
    <path d="M50 5 61 38 96 38 68 59 79 93 50 72 21 93 32 59 4 38 39 38Z"/>
  </svg>`;

const SAMPLES = [
  {
    name: "Steps",
    markup: `<fold-origami label="Star" surface="table" autoplay>
${STAR}
  <fold-step at="sheet" back="#f3e9d2" tilt="50" turn="-30"></fold-step>
  <fold-step at="strip" back="#c8553d" shading="1"></fold-step>
  <fold-step at="figure" paper="#2d3047" tilt="0" turn="0"></fold-step>
</fold-origami>`,
  },
  {
    name: "Simplest",
    markup: `<fold-origami label="Star" autoplay>
${STAR}
</fold-origami>`,
  },
  {
    name: "Text",
    markup: `<fold-origami text="fold" font="Georgia, serif" font-weight="700" autoplay>
</fold-origami>`,
  },
  {
    name: "Emoji",
    markup: `<fold-origami label="Fox" text="🦊" tilt="35" turn="15" orbit autoplay>
</fold-origami>`,
  },
  {
    name: "One into another",
    markup: `<fold-origami label="Star, then ring" autoplay>
${STAR}
  <svg viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="34" fill="none" stroke="#000" stroke-width="20"/>
  </svg>
</fold-origami>`,
  },
  {
    name: "With mistakes",
    markup: `<fold-origami label="Star" surfaces="table" preset="crips" tilt="120" autoplay>
${STAR}
  <fold-step at="strip" shadng="1"></fold-step>
</fold-origami>`,
  },
] as const;

/** `<fold-origami>` written by the visitor: the paper follows the markup as it is typed. */
export function Editor() {
  const [sample, setSample] = React.useState(0);
  const [markup, setMarkup] = React.useState<string>(SAMPLES[0].markup);
  const [problems, setProblems] = React.useState<string[] | null>(null);
  const stage = React.useRef<HTMLDivElement>(null);
  const field = React.useId();

  React.useEffect(() => {
    defineFoldOrigami();
    // Folding takes a moment to work out, so wait for a pause in the typing.
    const timer = window.setTimeout(() => {
      const next = parseMarkup(markup);
      const place = stage.current;
      if (!place) return;
      if (!next) {
        place.replaceChildren();
        setProblems(["There is no <fold-origami> element in this markup."]);
        return;
      }
      const old = place.querySelector<FoldOrigamiElement>("fold-origami");
      const sameSample = place.dataset.sample === String(sample);
      let shown = old;
      if (!shown || !sameSample) {
        shown = document.createElement("fold-origami");
        place.dataset.sample = String(sample);
      }
      copyInto(next, shown);
      shown.classList.add("h-full");
      if (shown !== old) place.replaceChildren(shown);
      setProblems(shown.problems);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [markup, sample]);

  const paper = () => stage.current?.querySelector<FoldOrigamiElement>("fold-origami");

  return (
    <section aria-label="Try the element" className="sdk-section sdk-split sdk-wrap">
      <div className="sdk-stack">
        <h2 className="sdk-h2 sdk-display">Write it yourself</h2>
        <p className="sdk-lead">
          One HTML element folds any SVG, text or emoji from a single uncut sheet. Change the markup and the paper
          follows.
        </p>
        <div ref={stage} data-slot="sdk-stage" className="sdk-sheet h-[clamp(16rem,42vh,30rem)]" />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" onClick={() => paper()?.toggle()} className="sdk-button">
            Fold or unfold
          </button>
          <p className="text-sm text-ink-2">
            {/\sorbit[\s=>]/.test(markup) ? "Drag the paper to look around it." : "Drag the paper sideways, or press Enter on it."}
          </p>
        </div>
      </div>
      <div className="sdk-stack">
        <ul aria-label="Examples" className="flex flex-wrap gap-2">
          {SAMPLES.map(({ name, markup: text }, i) => (
            <li key={name}>
              <button
                type="button"
                aria-pressed={sample === i}
                onClick={() => {
                  setSample(i);
                  setMarkup(text);
                }}
                className="sdk-choice"
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={field} className="text-sm text-ink-2">HTML</label>
            <CopyButton text={markup} />
          </div>
          <textarea
            id={field}
            value={markup}
            rows={14}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            onChange={(event) => setMarkup(event.target.value)}
            className="sdk-area"
          />
        </div>
        <div aria-live="polite" data-slot="sdk-problems" className="min-h-12 text-sm">
          {problems?.length ? (
            <ul className="grid gap-1">
              {problems.map((problem) => (
                <li key={problem} className="break-words">{problem}</li>
              ))}
            </ul>
          ) : (
            problems && <p className="text-ink-2">No problems found.</p>
          )}
        </div>
      </div>
    </section>
  );
}
