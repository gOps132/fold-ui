"use client";

import * as React from "react";
import { feels, presets, type Scene } from "@/registry/fold-ui/lib/fold-ui/origami/engine";
import { useOrigami } from "@/registry/fold-ui/lib/fold-ui/origami/use-origami";

const EXAMPLES = ["Origami", "折り紙", "Hello 123", "ひらがな"];
const MAX = 14;
const LOOKS = [
  ["crisp", "Crisp"],
  ["soft", "Soft"],
  ["plain", "Flat"],
  ["crease-map", "Crease map"],
] as const;
const FEELS = [
  ["calm", "Calm"],
  ["brisk", "Brisk"],
  ["springy", "Springy"],
] as const;
const ORDERS = [
  ["left-to-right", "Left to right"],
  ["center-out", "Centre out"],
] as const;

type Look = (typeof LOOKS)[number][0];
type Feel = (typeof FEELS)[number][0];
type Order = (typeof ORDERS)[number][0];

export function OrigamiPlayground() {
  const [text, setText] = React.useState("Origami");
  const [look, setLook] = React.useState<Look>("crisp");
  const [feel, setFeel] = React.useState<Feel>("calm");
  const [order, setOrder] = React.useState<Order>("left-to-right");
  const word = text.trim() || "Origami";
  const scene = React.useMemo<Scene>(
    () => ({ ...presets[look], ...feels[feel], order, text: word }),
    [look, feel, order, word],
  );
  // Flat and crease-map are diagnostic looks: they stay plain paper by design.
  const { canvas, formed, toggle } = useOrigami(scene, {
    themed: true,
    texture: look === "crisp" || look === "soft",
    fill: 0.9,
  });
  const id = React.useId();

  return (
    <div className="grid gap-6">
      <div>
        <canvas
          ref={canvas}
          role="img"
          aria-label={`The text ${word}, folded from paper strips`}
          className="leaf-word block h-[clamp(11rem,30vw,20rem)] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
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
            className="min-h-11 w-full border border-rule-strong bg-paper px-3 text-ink"
          />
        </div>
        <button type="button" onClick={toggle} className="press target paper-button min-h-11 px-5">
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
              className="press target min-h-9 border border-rule px-3.5 t-small hover:border-rule-strong aria-pressed:border-ink"
            >
              {example}
            </button>
          </li>
        ))}
      </ul>
      <details className="group border-t border-rule pt-4">
        <summary className="target flex min-h-9 cursor-pointer list-none items-center gap-2 t-small text-ink-2 hover:text-ink">
          <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">
            ›
          </span>
          Paper, feel and order
        </summary>
        <div className="mt-4 grid gap-4">
          <Choice label="Paper" options={LOOKS} value={look} onChange={setLook} />
          <Choice label="Feel" options={FEELS} value={feel} onChange={setFeel} />
          <Choice label="Order" options={ORDERS} value={order} onChange={setOrder} />
        </div>
      </details>
    </div>
  );
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = React.useId();
  return (
    <fieldset>
      <legend className="mb-1 t-small text-ink-2">{label}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {options.map(([key, text]) => (
          <label key={key} className="target flex min-h-9 cursor-pointer items-center gap-2 t-small">
            <input
              type="radio"
              name={name}
              checked={value === key}
              onChange={() => onChange(key)}
              className="size-6 shrink-0 accent-[var(--accent)]"
            />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
