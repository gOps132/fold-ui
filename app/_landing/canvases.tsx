"use client";

import { OrigamiText } from "@/registry/fold-ui/origami-text/origami-text";
import { OrigamiFigure } from "@/registry/fold-ui/origami-figure/origami-figure";

/** Each letter is one straight strip with a few 45 degree creases. */
export function Word({ text, className }: { text: string; className?: string }) {
  return (
    <OrigamiText
      text={text}
      transition="refold"
      caption={null}
      label={`${text}, folded from paper. Press to unfold or fold.`}
      scene={{ connection: "word", shading: 0.5, shadow: 0.2, grain: 0.1, damping: 1, response: 0.9, stagger: 0.12, panelStagger: 0.35 }}
      className="h-full w-full"
      canvasClassName={className ?? "block h-full w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"}
    />
  );
}

export function Shape({ d, name, back }: { d: string; name: string; back: string }) {
  return (
    <OrigamiFigure
      targets={`<svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg"><path d="${d}" fill="#a62c37"/></svg>`}
      label={`One uncut square of paper folding into a ${name.toLowerCase()}`}
      preset="crisp" start={0} autoplay face="#a62c37" back={back} grain={0.14} orbit view={{ tilt: 18, turn: 0 }}
      className="h-full w-full"
    />
  );
}
