"use client";

/**
 * The drawings of the front page that never change, played from folds saved by `pnpm folds:save`.
 * The page imports this module only once they come near the screen.
 */
import * as React from "react";
import type { SavedFold } from "@/registry/fold-ui/lib/fold-ui/origami/saved-origami";
import { SavedOrigami, type SavedOrigamiProps } from "@/registry/fold-ui/saved-origami/saved-origami";
import heart from "./folds/heart.fold.json" with { type: "json" };
import star from "./folds/star.fold.json" with { type: "json" };

/** A saved fold styled from CSS, saying on its box how far it is folded. */
function Paper(props: Omit<SavedOrigamiProps, "themed" | "onProgress">) {
  const box = React.useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className="h-full" data-progress="0">
      <SavedOrigami {...props} themed onProgress={(p) => box.current?.setAttribute("data-progress", String(p))} />
    </div>
  );
}

export function Heart({ label, style }: { label: string; style: React.CSSProperties }) {
  return <Paper fold={heart as unknown as SavedFold} label={label} surface="none" autoplay style={style} />;
}

const STAR_STEPS = [
  { at: "sheet", view: { tilt: 50, turn: -30 } },
  { at: "figure", view: { tilt: 0, turn: 0 } },
] as const;

export function ScrollStar() {
  return <Paper fold={star as unknown as SavedFold} label="Star" scroll="[data-scroll-track]" steps={STAR_STEPS} />;
}
