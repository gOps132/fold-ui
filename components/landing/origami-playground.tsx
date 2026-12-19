"use client";

import * as React from "react";
import { presets, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import { useOrigami } from "./use-origami";

const EXAMPLES = ["Origami", "fold-ui", "折り紙", "Hello 123"];
const MAX = 14;

export function OrigamiPlayground() {
  const [text, setText] = React.useState("Origami");
  const word = text.trim() || "Origami";
  const scene = React.useMemo<Scene>(
    () => ({ ...presets.crisp, text: word, paper: "#2a221c", back: "#bd2703", stagger: 0.22 }),
    [word],
  );
  const { canvas, formed, toggle } = useOrigami(scene);
  const id = React.useId();

  return (
    <div className="grid gap-5">
      <div className="rounded-[calc(var(--radius)*2)] bg-stage">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`The text ${word}, folded from paper strips`}
          className="block h-[clamp(11rem,30vw,20rem)] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="grid gap-1.5">
          <label htmlFor={id} className="t-small text-ink-2">
            Your text
          </label>
          <input
            id={id}
            value={text}
            maxLength={MAX}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => setText(event.target.value)}
            className="min-h-11 w-full rounded-[var(--radius)] border border-rule-strong bg-paper px-3 text-ink"
          />
        </div>
        <button
          type="button"
          onClick={toggle}
          className="press target min-h-11 rounded-[var(--radius)] bg-ink px-5 font-medium text-paper"
        >
          {formed ? "Unfold" : "Fold"}
        </button>
      </div>
      <ul aria-label="Examples" className="flex flex-wrap gap-2">
        {EXAMPLES.map((example) => (
          <li key={example}>
            <button
              type="button"
              aria-pressed={word === example}
              onClick={() => setText(example)}
              className="press target min-h-9 rounded-full border border-rule px-3.5 t-small hover:border-rule-strong aria-pressed:border-ink"
            >
              {example}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
