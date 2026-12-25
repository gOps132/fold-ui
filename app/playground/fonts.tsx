"use client";

import * as React from "react";
import { Act, Slip } from "./parts";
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
        <div className="flex flex-wrap gap-1.5">
          <Slip on={!value} onClick={() => onChange()}>
            Paper strips
          </Slip>
          {FACES.map(({ name, font }) => (
            <Slip
              key={name}
              on={listed?.name === name}
              onClick={() => onChange(font)}
              style={{ fontFamily: font.family }}
            >
              {name}
            </Slip>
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
        className="p-line"
      />
    </div>
  );
}

export function EmojiRow({ onPick }: { onPick: (emoji: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {EMOJI.map((emoji) => (
        <Act
          key={emoji}
          aria-label={`Add ${emoji}`}
          onClick={() => onPick(emoji)}
        >
          {emoji}
        </Act>
      ))}
    </div>
  );
}
