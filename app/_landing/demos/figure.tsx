"use client";

import { OrigamiFigure } from "@/registry/fold-ui/origami-figure/origami-figure";

const STAR = '<svg viewBox="0 0 240 240"><polygon points="120,16 149,88 224,94 166,142 184,218 120,178 56,218 74,142 16,94 91,88" fill="#a62c37"/></svg>';
const VIEW = { tilt: 18, turn: 0 };

export default function Demo() {
  return (
    <div className="h-80 w-full">
      <OrigamiFigure
        targets={STAR}
        label="One uncut square of paper folding into a star"
        face="#a62c37"
        grain={0.14}
        view={VIEW}
        autoplay
        orbit
      />
    </div>
  );
}
