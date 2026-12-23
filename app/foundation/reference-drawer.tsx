"use client";

import * as React from "react";
import { ChevronDown, Code2, Link as LinkIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Command } from "@/components/landing/copy";
import { Crease, Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { REGISTRY_BASE, type ComponentSpec } from "./data";

export type ReferenceDrawerProps = {
  spec: ComponentSpec;
  speed?: number;
  className?: string;
};

/**
 * Collapsible reference folio tucked one level below each scene. Closed by
 * default, reachable by keyboard, linkable via `#<id>-reference`, and kept
 * readable when JavaScript is disabled via `<noscript>` stylesheet rules.
 */
export function ReferenceDrawer({ spec, speed, className }: ReferenceDrawerProps) {
  const hashId = `${spec.id}-reference`;
  const panelId = `${spec.id}-reference-panel`;
  const [open, setOpen] = React.useState(false);
  const anchorRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === `#${hashId}`) {
        setOpen(true);
        requestAnimationFrame(() => {
          anchorRef.current?.scrollIntoView({ block: "nearest" });
        });
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [hashId]);

  return (
    <div
      ref={anchorRef}
      id={hashId}
      data-reference-drawer={spec.id}
      className={cn("scroll-mt-24", className)}
    >
      <div className="flex items-center justify-between gap-2 border-t border-[var(--rule)] pt-2.5 sm:pt-3">
        <FoldButton
          variant="secondary"
          size="sm"
          aria-expanded={open}
          aria-controls={panelId}
          data-testid={`ref-toggle-${spec.id}`}
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 text-xs"
        >
          <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Code and props</span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 transition-transform duration-200",
              open && "rotate-180",
            )}
            aria-hidden="true"
          />
        </FoldButton>

        <a
          href={`#${hashId}`}
          onClick={() => setOpen(true)}
          aria-label={`Direct link to ${spec.name} reference`}
          className="inline-flex min-h-9 min-w-0 items-center gap-1 truncate font-mono text-[0.72rem] text-ink-2 hover:text-ink"
        >
          <LinkIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">#{hashId}</span>
          <span className="sm:hidden">Link</span>
        </a>
      </div>

      <div id={panelId} className="mt-2">
        <Crease
          mode="hinge"
          edge="top"
          open={open}
          speed={speed}
          spring={{ damping: 1, response: 0.34 }}
          creaseOpacity={0.24}
        >
          <Sheet tone="stage" className="border border-[var(--rule)] p-4 sm:p-6">
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="grid min-w-0 content-start gap-4 lg:col-span-5">
                <div>
                  <p className="font-mono text-[0.7rem] uppercase tracking-[0.06em] text-ink-2">
                    Install
                  </p>
                  <div className="mt-2">
                    <Command command={`npx shadcn@latest add ${REGISTRY_BASE}/${spec.slug}.json`} />
                  </div>
                </div>

                <div>
                  <p className="font-mono text-[0.7rem] uppercase tracking-[0.06em] text-ink-2">
                    Usage
                  </p>
                  <pre className="mt-2 overflow-x-auto border border-[var(--rule)] bg-[var(--sheet)] p-3 font-mono text-[0.75rem] leading-relaxed text-[var(--ink)]">
                    <code>{spec.usage}</code>
                  </pre>
                </div>

                <div className="border border-[var(--rule)] bg-[var(--sheet)] p-3.5 t-small">
                  <p className="font-mono text-[0.7rem] uppercase tracking-[0.06em] text-[var(--accent)]">
                    When not to use it
                  </p>
                  <p className="mt-1.5 text-ink-2">{spec.whenNot}</p>
                </div>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <p className="font-mono text-[0.7rem] uppercase tracking-[0.06em] text-ink-2">
                  Props
                </p>
                <div
                  className="mt-2 overflow-x-auto border border-[var(--rule)] bg-[var(--sheet)]"
                  tabIndex={0}
                  role="region"
                  aria-label={`${spec.name} props`}
                >
                  <table className="w-full border-collapse text-left t-small">
                    <thead>
                      <tr className="border-b border-[var(--rule-strong)] bg-[var(--stage)]">
                        <th scope="col" className="px-3 py-2 font-medium">Prop</th>
                        <th scope="col" className="px-3 py-2 font-medium">Type</th>
                        <th scope="col" className="px-3 py-2 font-medium">Default</th>
                        <th scope="col" className="px-3 py-2 font-medium">Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {spec.propsRows.map((row) => (
                        <tr key={row.prop} className="border-b border-[var(--rule)] last:border-0">
                          <td className="px-3 py-2 align-top font-mono text-[0.76rem] text-ink">
                            {row.prop}
                          </td>
                          <td className="px-3 py-2 align-top font-mono text-[0.72rem] text-ink-2">
                            {row.type}
                          </td>
                          <td className="px-3 py-2 align-top font-mono text-[0.72rem] text-ink-2">
                            {row.defaultVal}
                          </td>
                          <td className="px-3 py-2 align-top text-ink-2">{row.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </Sheet>
        </Crease>
      </div>
    </div>
  );
}
