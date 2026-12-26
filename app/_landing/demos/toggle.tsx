"use client";

import { useState } from "react";
import { Bookmark, Scissors, Stamp } from "lucide-react";

import { FoldToggle } from "@/registry/fold-ui/fold-toggle/fold-toggle";

export default function Demo() {
  const [deckle, setDeckle] = useState(true);
  const [watermark, setWatermark] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <FoldToggle
        variant="outline"
        pressed={deckle}
        onPressedChange={setDeckle}
      >
        <Scissors className="size-4" strokeWidth={1.75} />
        Deckle edge
      </FoldToggle>
      <FoldToggle
        variant="default"
        pressed={watermark}
        onPressedChange={setWatermark}
      >
        <Stamp className="size-4" strokeWidth={1.75} />
        Watermark
      </FoldToggle>
      <FoldToggle
        variant="outline"
        aria-label="Bookmark sample"
        defaultPressed={false}
      >
        <Bookmark className="size-4" strokeWidth={1.75} />
      </FoldToggle>
    </div>
  );
}
