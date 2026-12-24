"use client";

import { OrigamiText } from "@/registry/fold-ui/origami-text/origami-text";

/** One strip per letter, in the built-in strip alphabet (no `font`). */
const SCENE = {
  connection: "word",
  shading: 0.5,
  shadow: 0.2,
  grain: 0.1,
  damping: 1,
  response: 0.9,
  stagger: 0.12,
  panelStagger: 0.35,
} as const;

export default function HeroWord() {
  return (
    <OrigamiText
      text="fold"
      caption={null}
      label="fold, folded from paper. Press to unfold or fold."
      scene={SCENE}
      className="h-full w-full"
      canvasClassName="block h-full w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
    />
  );
}
