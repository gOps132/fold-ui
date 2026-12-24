"use client";

import { OrigamiText } from "@/registry/fold-ui/origami-text/origami-text";

export default function Demo() {
  return (
    <OrigamiText
      text="unfold"
      caption={null}
      label="unfold, folded from paper. Press to unfold or fold."
      className="w-full"
      canvasClassName="block h-64 w-full cursor-grab touch-pan-y select-none"
    />
  );
}
