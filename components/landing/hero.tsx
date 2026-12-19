"use client";

import { OrigamiText } from "@/registry/fold-ui/origami-text/origami-text";
import { Command } from "./copy";

export const INSTALL_ALL = "npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json";

const SCENE = { stagger: 0.3, response: 0.75 };

export function Hero() {
  return (
    <section id="top" aria-labelledby="hero-title" data-wada="104">
      <div className="wrap grid grid-cols-1 gap-x-10 gap-y-8 pb-16 pt-10 sm:pt-16 lg:grid-cols-12 lg:pb-24 lg:pt-20">
        <div className="lg:col-span-5 lg:row-start-1 lg:self-center">
          <h1 id="hero-title" className="t-display">
            Folding components for React and shadcn/ui
          </h1>
          <p className="t-lead mt-6 max-w-[34ch] text-ink-2">
            Drawers that hinge open, headers that fold away as you scroll, and sheets that unfold into
            view, built on CSS 3D transforms with shaded creases.
          </p>
        </div>

        <OrigamiText
          text="FOLD"
          scene={SCENE}
          label="The word FOLD, folded from a single strip of paper"
          className="lg:col-span-7 lg:row-span-2 lg:row-start-1 lg:self-center"
          canvasClassName="block h-[clamp(11rem,34vw,24rem)] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
          toggleClassName="press target border border-rule px-3 py-1 font-medium text-ink hover:border-rule-strong"
          caption={<span className="t-small text-ink-2">Drag the word sideways or flick it. Tap to fold or unfold.</span>}
        />

        <div className="grid max-w-xl gap-4 lg:col-span-5 lg:row-start-2">
          <Command command={INSTALL_ALL} />
          <p className="t-small text-ink-2">
            Installs every component and the origami engine into <code className="font-mono text-[0.8125rem]">components/ui</code>.{" "}
            <a href="#components" className="font-medium text-accent underline-offset-4 hover:underline">
              See them working
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
