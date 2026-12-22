"use client";

import * as React from "react";
import { defineFoldOrigami, type FoldOrigamiElement } from "@/registry/fold-ui/lib/fold-ui/origami/element";

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "fold-origami": React.DetailedHTMLProps<React.HTMLAttributes<FoldOrigamiElement>, FoldOrigamiElement> & {
        label?: string;
        autoplay?: "";
        scroll?: string;
        surface?: string;
      };
      "fold-step": { at: string; tilt?: string; turn?: string };
    }
  }
}

/** A star that folds while the closest ancestor `track` matches is scrolled past. */
export function ScrollPaper({ track, className }: { track: string; className?: string }) {
  React.useEffect(() => defineFoldOrigami(), []);
  return (
    <fold-origami label="Star" scroll={track} surface="table" className={className}>
      <svg viewBox="0 0 100 100" className="h-full w-full" fill="var(--fold-face)">
        <path d="M50 5 61 38 96 38 68 59 79 93 50 72 21 93 32 59 4 38 39 38Z" />
      </svg>
      <fold-step at="sheet" tilt="50" turn="-30" />
      <fold-step at="figure" tilt="0" turn="0" />
    </fold-origami>
  );
}

/** A heart in `<fold-origami>`, restyled by the custom properties in `style`. */
export function Paper({ label, style, className }: { label: string; style: object; className?: string }) {
  React.useEffect(() => defineFoldOrigami(), []);
  return (
    <fold-origami label={label} autoplay="" style={style} className={className}>
      <svg viewBox="0 0 24 24" className="h-full w-full" fill="var(--fold-face)">
        <path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13Z" />
      </svg>
    </fold-origami>
  );
}
