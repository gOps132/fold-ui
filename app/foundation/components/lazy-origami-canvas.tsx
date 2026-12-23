"use client";

import * as React from "react";
import { OrigamiFigure } from "@/registry/fold-ui/origami-figure/origami-figure";

const STAR_SVG = `<svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg">
  <polygon points="120,16 149,88 224,94 166,142 184,218 120,178 56,218 74,142 16,94 91,88" fill="#1e1b18"/>
</svg>`;

export type LazyOrigamiCanvasProps = {
  grain: number;
};

/**
 * Isolated dynamically-imported wrapper so the origami solver module is never
 * fetched or executed during initial `/foundation` load.
 */
export default function LazyOrigamiCanvas({ grain }: LazyOrigamiCanvasProps) {
  return (
    <OrigamiFigure
      targets={STAR_SVG}
      label="Uncut square paper folding into a five-point star"
      preset="crisp"
      start={0.85}
      grain={grain}
      orbit
      className="h-64 w-full"
    />
  );
}
