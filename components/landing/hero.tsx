"use client";

import { OrigamiText } from "@/registry/fold-ui/origami-text/origami-text";
import { Command } from "./copy";
import { Combination } from "./theme-switch";

export const INSTALL_ALL = "npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json";

const SCENE = { stagger: 0.3, response: 0.75 };

/*
 * The cover of Wada's dictionary, as a page: a tall block holds the title
 * in the ground colour, the folding word takes the widest block, and the
 * smaller blocks carry the lead and the combination the page is printed in.
 */
export function Hero() {
  return (
    <section id="top" aria-labelledby="hero-title" className="frame lg:grid-cols-12">
      <div className="leaf leaf-1 flex flex-col justify-end lg:col-span-5 lg:row-span-2 lg:min-h-[34rem]">
        <h1 id="hero-title" className="t-display">
          Folding components for React and shadcn/ui
        </h1>
      </div>

      <OrigamiText
        text="FOLD"
        scene={SCENE}
        label="The word FOLD, folded from a single strip of paper"
        className="leaf lg:col-span-7"
        canvasClassName="block h-[clamp(11rem,30vw,21rem)] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        toggleClassName="press target border border-rule px-3 py-1 font-medium text-ink hover:border-rule-strong"
        caption={<span className="t-small text-ink-2">Drag the word sideways or flick it. Tap to fold or unfold.</span>}
      />

      <div className="leaf leaf-2 lg:col-span-4">
        <p className="t-lead max-w-[34ch]">
          Drawers that hinge open, headers that fold away as you scroll, and sheets that unfold into view,
          built on CSS 3D transforms with shaded creases.
        </p>
      </div>

      <Combination className="leaf leaf-3 lg:col-span-3" />

      <div className="leaf grid gap-4 lg:col-span-12 lg:grid-cols-12 lg:items-center lg:gap-x-[var(--seam)]">
        <Command command={INSTALL_ALL} className="lg:col-span-7" />
        <p className="t-small text-ink-2 lg:col-span-5 lg:pl-6">
          Installs every component and the origami engine into{" "}
          <code className="font-mono text-[0.8125rem]">components/ui</code>.{" "}
          <a href="#components" className="font-medium text-accent underline underline-offset-4">
            See them working
          </a>
        </p>
      </div>
    </section>
  );
}
