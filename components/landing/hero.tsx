"use client";

import { OrigamiText } from "@/registry/fold-ui/origami-text/origami-text";
import { Command } from "./copy";
import { Combination } from "./theme-switch";

export const INSTALL_ALL = "npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json";

const SCENE = { stagger: 0.3, response: 0.75 };

/*
 * The cover of Wada's dictionary, as a page. One sentence runs across two
 * blocks and ends in the folded word: the title block says what the kit is,
 * the paper block finishes it with FOLD. On a narrow screen the blocks stack
 * in the same order, so the word still comes last.
 */
export function Hero() {
  return (
    <section id="top" aria-labelledby="hero-title" className="frame lg:grid-cols-12">
      <div className="leaf leaf-1 flex flex-col justify-end lg:col-span-6">
        <h1 id="hero-title" className="t-display">
          Components for React and shadcn/ui that<span className="sr-only"> fold</span>
        </h1>
      </div>

      <div className="leaf leaf-word flex lg:col-span-6">
        <OrigamiText
          text="FOLD"
          scene={SCENE}
          label="Fold the word"
          caption={null}
          demo
          fill={0.96}
          intro={false}
          className="flex flex-1"
          canvasClassName="block h-full min-h-[clamp(9rem,26vw,19rem)] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        />
      </div>

      <div className="leaf leaf-2 order-2 flex items-start lg:order-none lg:col-span-7">
        <p className="t-text max-w-[44ch]">
          Drawers that hinge open, headers that fold away as you scroll, and sheets that unfold into view,
          built on CSS 3D transforms with shaded creases.
        </p>
      </div>

      <div className="frame order-2 grid-cols-[2fr_3fr] lg:order-none lg:col-span-5">
        <div className="bolt" aria-hidden="true" />
        <Combination className="leaf leaf-3" />
      </div>

      <div className="leaf leaf-1 order-1 grid gap-4 lg:order-none lg:col-span-12 lg:grid-cols-12 lg:items-center lg:gap-x-[var(--seam)]">
        <Command command={INSTALL_ALL} onBlock className="lg:col-span-7" />
        <p className="t-small lg:col-span-5 lg:pl-6">
          Installs every component and the origami engine into{" "}
          <code className="font-mono t-code">components/ui</code>.{" "}
          <a href="#components" className="inline-flex min-h-6 items-center font-medium text-ink underline underline-offset-4">
            See them working
          </a>
        </p>
      </div>
    </section>
  );
}
