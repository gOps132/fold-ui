"use client";

import * as React from "react";
import {
  FoldCarousel,
  FoldCarouselContent,
  FoldCarouselItem,
  FoldCarouselNext,
  FoldCarouselPrevious,
} from "@/registry/fold-ui/fold-carousel/fold-carousel";

const SPECIMENS = [
  {
    code: "01",
    name: "Kozo Natural",
    spec: "35 gsm, unbleached mulberry bark, four deckle edges.",
  },
  {
    code: "02",
    name: "Gampi Torinoko",
    spec: "48 gsm, smooth glossy surface suited for sharp valley creases.",
  },
  {
    code: "03",
    name: "Mitsumata Cream",
    spec: "62 gsm, soft warm tone with fine short fibres.",
  },
];

export default function CarouselDemo() {
  const [index, setIndex] = React.useState(0);

  return (
    <div className="w-full max-w-md">
      <FoldCarousel
        aria-label="Paper specimens"
        index={index}
        onIndexChange={setIndex}
      >
        <FoldCarouselContent>
          {SPECIMENS.map((item) => (
            <FoldCarouselItem key={item.code}>
              <div className="grid gap-3 p-6">
                <span className="text-xs font-medium tracking-widest text-[var(--fold-ink-muted)]">
                  SPECIMEN {item.code}
                </span>
                <p className="font-[family-name:var(--d-serif)] text-2xl text-[var(--fold-ink)]">{item.name}</p>
                <p className="text-[0.9375rem] leading-relaxed text-[var(--fold-ink-muted)]">{item.spec}</p>
              </div>
            </FoldCarouselItem>
          ))}
        </FoldCarouselContent>
        <div className="mt-3 flex items-center justify-between gap-2">
          <FoldCarouselPrevious />
          <span className="text-xs tabular-nums text-[var(--fold-ink-muted)]">
            {index + 1} / {SPECIMENS.length}
          </span>
          <FoldCarouselNext />
        </div>
      </FoldCarousel>
    </div>
  );
}
