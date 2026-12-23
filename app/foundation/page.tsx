import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Command } from "@/components/landing/copy";
import { ThemeSwitch } from "@/components/landing/theme-switch";
import { FoundationShowcase } from "./showcase";

export const metadata: Metadata = {
  title: "Fold Foundation: fold-ui",
  description:
    "Installable plain-HTML folding primitives (Sheet, Crease, Face, useFoldMotion) and nine CSS 3D components with zero origami solver overhead.",
};

const SITE = "https://fold-ui.cedrake.dev";

export default function FoundationPage() {
  return (
    <>
      <header className="playground-header">
        <div className="wrap flex flex-wrap items-center gap-x-4 gap-y-1 py-1 sm:py-0">
          <Link
            href="/"
            className="target -ml-1 flex h-12 items-center px-1 font-semibold tracking-[-0.02em] sm:h-14"
          >
            fold-ui
          </Link>
          <nav aria-label="Site pages" className="flex items-center gap-3 t-small text-ink-2">
            <Link href="/sdk" className="target flex min-h-9 items-center hover:text-ink">
              SDK
            </Link>
            <Link href="/playground" className="target flex min-h-9 items-center hover:text-ink">
              Playground
            </Link>
            <Link href="/concept" className="target flex min-h-9 items-center hover:text-ink">
              Example
            </Link>
          </nav>
          <div className="ml-auto flex items-center">
            <ThemeSwitch inline />
          </div>
        </div>
      </header>

      <main className="wrap frame py-[var(--seam)]">
        <div className="frame lg:grid-cols-12">
          <div className="leaf leaf-1 fold-corner flex flex-col justify-end lg:col-span-5 lg:min-h-[13rem]">
            <p className="font-mono text-[0.75rem] uppercase opacity-80">Plain CSS 3D Foundation</p>
            <h1 className="t-title mt-2">Fold Foundation</h1>
          </div>

          <div className="leaf grid min-w-0 content-between gap-5 lg:col-span-7">
            <p className="t-lead max-w-[52ch]">
              Four plain-HTML building blocks and nine installable components driven by one
              interruptible spring. No origami solver or canvas weight arrives unless you install{" "}
              <code className="font-mono text-[0.9em]">origami-figure</code> separately.
            </p>

            <div className="space-y-3">
              <Command command={`npx shadcn@latest add ${SITE}/r/fold-foundation.json`} />
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 t-small">
                <Link
                  href="/concept"
                  className="target inline-flex items-center gap-1 font-medium underline underline-offset-4 hover:text-accent"
                >
                  <span>Explore the full /concept example page</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <a
                  href="/llms.txt"
                  className="target inline-flex items-center underline underline-offset-4 text-ink-2 hover:text-ink"
                >
                  Agent guide (/llms.txt)
                </a>
              </div>
            </div>
          </div>
        </div>

        <FoundationShowcase />
      </main>
    </>
  );
}
