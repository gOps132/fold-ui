import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata, Viewport } from "next";
import { M_PLUS_1_Code, Shippori_Mincho, Zen_Kaku_Gothic_New } from "next/font/google";
import Link from "next/link";
import { Code, Command, CopyButton } from "@/components/landing/copy";
import { describeStyle } from "@/registry/fold-ui/lib/fold-ui/origami/check";
import { cssProperty } from "@/registry/fold-ui/lib/fold-ui/origami/css-style";
import { STYLE } from "@/registry/fold-ui/lib/fold-ui/origami/steps";
import { Editor } from "./editor";
import { ENTRIES } from "./entries";
import { Hero } from "./hero";
import { Paper, ScrollPaper } from "./paper";
import { Showcase, type Usage } from "./showcase";
import "./sdk.css";

const mincho = Shippori_Mincho({ variable: "--font-mincho", subsets: ["latin"], weight: ["500", "600", "700"] });
const kaku = Zen_Kaku_Gothic_New({ subsets: ["latin"], weight: ["400", "500", "700"] });
const code = M_PLUS_1_Code({ subsets: ["latin"], weight: ["400", "500"] });

/**
 * The page's type takes the place of the site's two families, so Tailwind's
 * `font-sans`, `font-mono` and every component use it, portals included.
 */
const FONTS = `html:root:has(.sdk) {
  --font-bricolage: ${kaku.style.fontFamily};
  --font-azeret-mono: ${code.style.fontFamily};
  --font-mincho: ${mincho.style.fontFamily};
}`;

export const viewport: Viewport = { themeColor: "#eef0ef" };

export const metadata: Metadata = {
  title: "Components and origami SDK: fold-ui",
  description:
    "Interface components that fold like paper, for React and shadcn/ui, and one HTML element that folds any SVG, text or emoji.",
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

/** Each demo file is both what renders and what the page tells you to copy. */
async function usage(): Promise<Usage> {
  "use cache";
  const entries = await Promise.all(
    ENTRIES.map(async ({ id, item }) => {
      const source = await readFile(path.join(process.cwd(), "app/sdk/demos", `${id}.tsx`), "utf8");
      const items = new Set([item]);
      const installed = source.replace(
        /@\/registry\/fold-ui\/([a-z-]+)\/[a-z-]+/g,
        (_, name: string) => {
          items.add(name);
          return `@/components/ui/${name}`;
        },
      );
      const urls = [...items].map((name) => `${SITE}/r/${name}.json`).join(" ");
      return [id, { code: installed.trimEnd(), install: `npx shadcn@latest add ${urls}` }] as const;
    }),
  );
  return Object.fromEntries(entries);
}

export default async function Page() {
  return (
    <div className={`sdk ${mincho.variable}`}>
      <style>{FONTS}</style>
      <header className="sdk-head sdk-wrap">
        <Link href="/" className="sdk-brand sdk-display">
          fold-ui
        </Link>
        <nav aria-label="Main">
          <a className="sdk-link" href="#components">
            Components
          </a>
          <Link className="sdk-link" href="/playground">
            Playground
          </Link>
          <a className="sdk-link" href="https://github.com/gOps132/fold-ui">
            GitHub
          </a>
        </nav>
      </header>

      <main>
        <section className="sdk-hero">
          <div className="sdk-fold">
            <Hero />
          </div>
          <div className="sdk-hero-foot sdk-wrap">
            <h1 className="sdk-h1 sdk-display">Interface components that fold like paper.</h1>
            <p className="sdk-lead">
              For React and shadcn/ui. Each one is a sheet with two sides, and every movement is a fold.
            </p>
          </div>
        </section>

        <Showcase usage={await usage()} />

        <Editor />

        <section aria-labelledby="css-title" className="sdk-section sdk-split sdk-wrap">
          <div className="sdk-stack">
            <h2 id="css-title" className="sdk-h2 sdk-display">
              Style it from CSS
            </h2>
            <p className="sdk-lead">
              Every paper setting is a custom property, so your theme, a class or a media query can restyle it.
            </p>
            <Code code={CSS} file="styles.css" />
          </div>
          <ul className="grid min-w-0 content-start gap-6 sm:grid-cols-3">
            {DRESSES.map(({ name, css, style }) => (
              <li key={name} className="grid min-w-0 content-start gap-2">
                <Paper label={`Heart, ${name.toLowerCase()}`} style={style} className="sdk-sheet block h-44" />
                <h3 className="font-medium">{name}</h3>
                <p className="sdk-mono break-words leading-relaxed text-ink-2">{css}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="scroll-title" data-slot="sdk-scroll" className="sdk-section sdk-split sdk-wrap">
          <div>
            <div className="sdk-stack lg:sticky lg:top-8">
              <h2 id="scroll-title" className="sdk-h2 sdk-display">
                Fold it by scrolling
              </h2>
              <p className="sdk-lead">
                Add <code className="font-mono">scroll</code> and the page turns the fold, forwards and back. Name a tall
                section to hold the paper still while it passes.
              </p>
              <Code code={SCROLL} file="index.html" />
            </div>
          </div>
          <div className="h-[220vh]" data-scroll-track="">
            <ScrollPaper track="[data-scroll-track]" className="sdk-sheet sticky top-[calc(50vh-11rem)] block h-[22rem]" />
          </div>
        </section>

        <section aria-labelledby="agent-title" className="sdk-section sdk-split sdk-wrap">
          <div className="sdk-stack">
            <h2 id="agent-title" className="sdk-h2 sdk-display">
              Hand it to an agent
            </h2>
            <p className="sdk-lead">
              The guide turns wishes such as “calmer” or “on a table” into settings, and the checker says in plain words
              what is wrong with them.
            </p>
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              <li>
                <a href="/llms.txt" className="sdk-inline">
                  Styling guide
                </a>
              </li>
              <li>
                <a href="/origami.schema.json" className="sdk-inline">
                  JSON Schema
                </a>
              </li>
            </ul>
          </div>
          <div className="sdk-stack">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-medium">A prompt to start from</h3>
              <CopyButton text={PROMPT} label="Copy prompt" />
            </div>
            <p className="sdk-block">{PROMPT}</p>
          </div>
        </section>

        <section aria-labelledby="settings-title" className="sdk-section sdk-split sdk-wrap">
          <div className="sdk-stack">
            <h2 className="sdk-h2 sdk-display">Install the element</h2>
            <p className="sdk-lead">The source is copied into your project. It needs a bundler, but not React.</p>
            <Command command={`npx shadcn@latest add ${SITE}/r/origami-sdk.json`} />
            <Code code={SETUP} file="main.ts" />
          </div>
          <div className="min-w-0">
            <h2 id="settings-title" className="sdk-h2 sdk-display">
              Paper settings
            </h2>
            <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-labelledby="settings-title">
              <table>
                <thead>
                  <tr>
                    <th scope="col">In CSS</th>
                    <th scope="col">In a step</th>
                    <th scope="col">Values</th>
                  </tr>
                </thead>
                <tbody>
                  {STYLE.map((key) => (
                    <tr key={key}>
                      <td className="sdk-mono">{cssProperty(key)}</td>
                      <td className="sdk-mono">{key === "paper" ? key : cssProperty(key).slice("--fold-".length)}</td>
                      <td className="whitespace-nowrap text-ink-2">{range(key)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      <footer className="sdk-end sdk-wrap">
        <span className="sdk-display">fold-ui</span>
        <a className="sdk-link" href="https://github.com/gOps132/fold-ui">
          github.com/gOps132/fold-ui
        </a>
      </footer>
    </div>
  );
}
