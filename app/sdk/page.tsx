import type { Metadata } from "next";
import Link from "next/link";
import { Code, Command, CopyButton } from "@/components/landing/copy";
import { ThemeSwitch } from "@/components/landing/theme-switch";
import { describeStyle } from "@/registry/fold-ui/lib/fold-ui/origami/check";
import { cssProperty } from "@/registry/fold-ui/lib/fold-ui/origami/css-style";
import { STYLE } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import { Editor } from "./editor";
import { Paper, ScrollPaper } from "./paper";

export const metadata: Metadata = {
  title: "Origami SDK: fold-ui",
  description:
    "Fold any SVG, text or emoji with one HTML element. Style the paper from CSS and change it at every step of the fold.",
};

const SITE = "https://fold-ui.cedrake.dev";
const PROMPT = `Read ${SITE}/llms.txt, then add a folded paper <describe the shape> to this page. Style it <describe the look>. Check it with element.problems before you finish.`;

const SETUP = `import { defineFoldOrigami } from "@/lib/fold-ui/origami/element";

defineFoldOrigami();`;

const CSS = `fold-origami {
  --fold-face: var(--brand);
  --fold-back: #f3e9d2;
  --fold-shading: 80%;
}`;

const SCROLL = `<section class="track">
  <fold-origami scroll=".track" label="Star">
    <svg>…</svg>
  </fold-origami>
</section>

<style>
  .track { height: 250vh; }
  .track fold-origami {
    position: sticky;
    top: 30vh;
  }
</style>`;

/** One drawing, dressed three ways with nothing but CSS. */
const DRESSES = [
  { name: "Your theme", css: "No CSS needed", style: {} },
  {
    name: "Flat print",
    css: "--fold-shading: 0; --fold-lines: off; --fold-grain: 0",
    style: { "--fold-shading": "0", "--fold-shadow": "0", "--fold-ambient": "1", "--fold-lines": "off", "--fold-thickness": "0", "--fold-grain": "0" },
  },
  {
    name: "Rough paper",
    css: "--fold-face: #f3e9d2; --fold-grain: 0.2",
    style: { "--fold-face": "#f3e9d2", "--fold-back": "#c8553d", "--fold-grain": "0.2", "--fold-shading": "1", "--fold-line-width": "0.9" },
  },
] as const;

const range = (key: (typeof STYLE)[number]) => {
  const { minimum, maximum } = describeStyle(key);
  if (key === "paper" || key === "back") return "any colour";
  return maximum === undefined ? "on, off" : `${minimum} to ${maximum}`;
};

export default function Page() {
  return (
    <>
      <header className="playground-header">
        <div className="wrap flex flex-wrap items-center gap-x-4 gap-y-1 py-1 sm:py-0">
          <Link href="/" className="target -ml-1 flex h-12 items-center px-1 font-semibold tracking-[-0.02em] sm:h-14">
            fold-ui
          </Link>
          <nav aria-label="Site pages" className="flex items-center gap-3 t-small text-ink-2">
            <Link href="/foundation" className="target flex min-h-9 items-center hover:text-ink">
              Foundation
            </Link>
            <Link href="/playground" className="target flex min-h-9 items-center hover:text-ink">
              Playground
            </Link>
          </nav>
          <div className="ml-auto flex items-center">
            <ThemeSwitch inline />
          </div>
        </div>
      </header>

      <main className="wrap frame py-[var(--seam)]">
        <div className="frame lg:grid-cols-12">
          <div className="leaf leaf-1 fold-corner flex flex-col justify-end lg:col-span-5 lg:min-h-[12rem]">
            <h1 className="t-title">Origami SDK</h1>
          </div>
          <div className="leaf flex items-end lg:col-span-7">
            <p className="t-lead max-w-[46ch]">
              One HTML element folds any SVG, text or emoji from a single uncut sheet. Style the paper from CSS and
              change it at every step of the fold.
            </p>
          </div>
        </div>

        <Editor />

        <section aria-labelledby="css-title" className="frame lg:grid-cols-12">
          <div className="leaf grid min-w-0 content-start gap-4 lg:col-span-5">
            <h2 id="css-title" className="t-name">Style it from CSS</h2>
            <p className="max-w-[44ch] text-ink-2">
              Every paper setting is a custom property, so your theme, a class or a media query can restyle it. Switch
              the colour palette above and the paper follows.
            </p>
            <Code code={CSS} file="styles.css" />
          </div>
          <ul className="leaf grid min-w-0 gap-6 sm:grid-cols-3 lg:col-span-7">
            {DRESSES.map(({ name, css, style }) => (
              <li key={name} className="grid min-w-0 content-start gap-2">
                <Paper label={`Heart, ${name.toLowerCase()}`} style={style} className="h-44" />
                <h3 className="font-medium">{name}</h3>
                <p className="break-words font-mono text-[0.75rem] leading-relaxed text-ink-2">{css}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="scroll-title" data-slot="sdk-scroll" className="frame lg:grid-cols-12">
          <div className="leaf min-w-0 lg:col-span-5">
            <div className="grid content-start gap-4 lg:sticky lg:top-24">
              <h2 id="scroll-title" className="t-name">Fold it by scrolling</h2>
              <p className="max-w-[44ch] text-ink-2">
                Add <code className="font-mono">scroll</code> and the page turns the fold, forwards and back. Name a tall
                section to hold the paper still while it passes.
              </p>
              <Code code={SCROLL} file="index.html" />
            </div>
          </div>
          <div className="leaf h-[220vh] min-w-0 lg:col-span-7" data-scroll-track="">
            <ScrollPaper track="[data-scroll-track]" className="sticky top-[calc(50vh-11rem)] h-[22rem]" />
          </div>
        </section>

        <section aria-labelledby="agent-title" className="frame lg:grid-cols-12">
          <div className="leaf leaf-2 grid min-w-0 content-start gap-4 lg:col-span-6">
            <h2 id="agent-title" className="t-name">Hand it to an agent</h2>
            <p className="max-w-[44ch]">
              The guide turns wishes such as “calmer” or “on a table” into settings, and the checker says in plain words
              what is wrong with them.
            </p>
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              <li>
                <a href="/llms.txt" className="target inline-flex items-center underline underline-offset-4">Styling guide</a>
              </li>
              <li>
                <a href="/origami.schema.json" className="target inline-flex items-center underline underline-offset-4">
                  JSON Schema
                </a>
              </li>
            </ul>
          </div>
          <div className="leaf grid min-w-0 content-start gap-3 lg:col-span-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-medium">A prompt to start from</h3>
              <CopyButton text={PROMPT} label="Copy prompt" />
            </div>
            <p className="break-words border border-rule bg-stage px-3.5 py-3 font-mono text-[0.8125rem] leading-[1.7]">
              {PROMPT}
            </p>
          </div>
        </section>

        <section aria-labelledby="settings-title" className="frame lg:grid-cols-12">
          <div className="leaf min-w-0 lg:col-span-7">
            <h2 id="settings-title" className="t-name">Paper settings</h2>
            <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-labelledby="settings-title">
              <table className="w-full border-collapse text-left t-small">
                <thead>
                  <tr className="border-b border-rule-strong">
                    <th scope="col" className="py-2 pr-4 font-medium">In CSS</th>
                    <th scope="col" className="py-2 pr-4 font-medium">In a step</th>
                    <th scope="col" className="py-2 font-medium">Values</th>
                  </tr>
                </thead>
                <tbody>
                  {STYLE.map((key) => (
                    <tr key={key} className="border-b border-rule last:border-0">
                      <td className="py-2 pr-4 font-mono">{cssProperty(key)}</td>
                      <td className="py-2 pr-4 font-mono">
                        {key === "paper" ? key : cssProperty(key).slice("--fold-".length)}
                      </td>
                      <td className="whitespace-nowrap py-2 text-ink-2">{range(key)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="leaf grid min-w-0 content-start gap-3 lg:col-span-5">
            <h2 className="t-name">Install</h2>
            <p className="text-ink-2">The source is copied into your project. It needs a bundler, but not React.</p>
            <Command command={`npx shadcn@latest add ${SITE}/r/origami-sdk.json`} />
            <Code code={SETUP} file="main.ts" />
          </div>
        </section>
      </main>
    </>
  );
}
