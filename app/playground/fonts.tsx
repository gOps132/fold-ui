"use client";

import * as React from "react";
import type { FontSpec } from "@/registry/fold-ui/lib/fold-ui/origami/glyph";

/** Faces to try. The first two are the site's own; the rest ship with most computers. */
const FACES = [
  { name: "Grotesque", font: { family: '"Bricolage Grotesque", sans-serif', weight: 800 } },
  { name: "Mono", font: { family: '"Azeret Mono", monospace', weight: 500 } },
  { name: "Serif", font: { family: 'Georgia, "Times New Roman", serif', weight: 700 } },
  { name: "Script", font: { family: '"Brush Script MT", "Snell Roundhand", cursive' } },
  { name: "Mincho", font: { family: '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif', weight: 600 } },
] satisfies { name: string; font: FontSpec }[];

export const EMOJI = ["🦊", "🌸", "🍙", "🎏", "🐢", "🎉"] as const;

const button =
  "press target min-h-9 border border-rule px-3 t-small hover:border-rule-strong aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper";

/** Picks the font text is folded in: none for paper-strip letters, a listed face or any by name. */
export function FontPicker({
  id,
  value,
  onChange,
}: {
  id: string;
  value?: FontSpec;
  onChange: (font?: FontSpec) => void;
}) {
  const listed = FACES.find((face) => face.font.family === value?.family);
  return (
    <div className="grid gap-2">
      <fieldset className="grid gap-2">
        <legend className="t-small mb-2 text-ink-2">Font</legend>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!value} onClick={() => onChange()} className={button}>
            Paper strips
          </button>
          {FACES.map(({ name, font }) => (
            <button
              key={name}
              type="button"
              aria-pressed={listed?.name === name}
              onClick={() => onChange(font)}
              className={button}
              style={{ fontFamily: font.family }}
            >
              {name}
            </button>
          ))}
        </div>
      </fieldset>
      <label htmlFor={id} className="t-small text-ink-2">
        Or any font on this computer
      </label>
      <input
        id={id}
        type="text"
        value={listed ? "" : (value?.family ?? "")}
        placeholder="Futura"
        maxLength={80}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => {
          const family = event.target.value;
          onChange(family.trim() ? { family, weight: 700 } : undefined);
        }}
        className="min-h-10 min-w-0 border border-rule-strong bg-paper px-3 text-ink"
      />
    </div>
  );
}

export function EmojiRow({ onPick }: { onPick: (emoji: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {EMOJI.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={`Add ${emoji}`}
          onClick={() => onPick(emoji)}
          className="press target min-h-9 min-w-9 border border-rule px-2 hover:border-rule-strong"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
