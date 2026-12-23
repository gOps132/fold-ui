"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy } from "lucide-react";

const INSTALL_CMD = "npx shadcn@latest add https://fold-ui.cedrake.dev/r/fold-ui.json";

const QUICKSTART_SAMPLE = `import {
  FoldCard,
} from "@/components/fold-ui/fold-card/fold-card";

export function SampleTicket() {
  return (
    <FoldCard
      title="Echizen Mill Pass"
      frontTone="surface"
      backTone="celadon"
      front={<p>Kozo Natural · 48 gsm</p>}
      back={<p>Vat 04 · Board-dried</p>}
    />
  );
}`;

/**
 * Moment 6: Closing band with one working paste-ready code sample,
 * the untruncated shadcn install command, and one primary action to the
 * component reference.
 */
export function MomentClose() {
  const [copiedCmd, setCopiedCmd] = React.useState(false);

  const handleCopyInstall = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_CMD);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      setCopiedCmd(false);
    }
  };

  return (
    <footer
      data-testid="moment-6-close"
      className="leaf px-4 py-8 sm:px-8 sm:py-12"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Left: short working React code sample */}
        <div className="flex min-w-0 flex-col border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] text-[var(--fold-ink)] lg:col-span-6">
          <div className="border-b border-[var(--fold-rule)] bg-[var(--fold-stage)] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.12em]">
            Drop into any React component
          </div>
          <pre
            data-testid="closing-code-sample"
            className="flex-1 overflow-x-auto p-3.5 font-mono text-[10.5px] leading-6 text-[var(--fold-ink)] sm:p-5 sm:text-[13px]"
          >
            <code>{QUICKSTART_SAMPLE}</code>
          </pre>
        </div>

        {/* Right: install command + single primary CTA to component reference */}
        <div className="flex min-w-0 flex-col justify-between gap-6 border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)] p-5 text-[var(--fold-ink)] sm:p-7 lg:col-span-6">
          <div className="space-y-4">
            <h2 className="t-title">Install fold-ui.</h2>

            <div className="flex min-w-0 flex-col gap-2 border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <code
                data-testid="closing-install-cmd"
                className="min-w-0 whitespace-normal font-mono text-[11px] leading-snug text-[var(--fold-ink)] sm:text-sm"
              >
                <span className="whitespace-nowrap">npx shadcn@latest add</span>{" "}
                <span className="break-words [overflow-wrap:anywhere]">
                  https://fold-ui.cedrake.dev/r/fold-ui.json
                </span>
              </code>
              <button
                type="button"
                data-testid="closing-copy-btn"
                onClick={handleCopyInstall}
                aria-label={
                  copiedCmd
                    ? "Copied install command"
                    : "Copy install command"
                }
                className="press inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 self-start border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)] px-3 text-xs font-semibold text-[var(--fold-ink)] hover:bg-[var(--fold-surface)] sm:self-auto"
              >
                {copiedCmd ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div>
            <Link
              href="/foundation/components"
              data-testid="closing-components-link"
              className="fold-btn press inline-flex min-h-12 w-full items-center justify-center gap-2 px-6 text-base font-medium sm:w-auto"
              data-variant="primary"
            >
              <span>Browse component reference</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
