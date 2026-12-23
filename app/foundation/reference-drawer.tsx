"use client";

import * as React from "react";
import { ChevronDown, Link as LinkIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Command } from "@/components/landing/copy";
import { Crease, Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { REGISTRY_BASE, type ComponentSpec } from "./data";

export function useReferenceDrawer(specId: string) {
  const hashId = `${specId}-reference`;
  const panelId = `${specId}-reference-panel`;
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

  return {
    open,
    setOpen,
    toggle: () => setOpen((v) => !v),
    hashId,
    panelId,
    anchorRef,
  };
}

export type ReferenceToggleProps = {
  specId: string;
  open: boolean;
  panelId: string;
  onToggle: () => void;
  className?: string;
};

/**
 * Compact corner control tucked inside the scene block itself.
 */
export function ReferenceToggle({
  specId,
  open,
  panelId,
  onToggle,
  className,
}: ReferenceToggleProps) {
  return (
    <FoldButton
      variant="secondary"
      size="sm"
      aria-expanded={open}
      aria-controls={panelId}
      data-testid={`ref-toggle-${specId}`}
      onClick={onToggle}
      className={cn("shrink-0 text-sm", className)}
    >
      <span>Code and props</span>
      <ChevronDown
        className={cn(
          "h-4 w-4 transition-transform duration-200",
          open && "rotate-180",
        )}
        aria-hidden="true"
      />
    </FoldButton>
  );
}

export type ReferencePanelProps = {
  spec: ComponentSpec;
  open: boolean;
  hashId: string;
  panelId: string;
  anchorRef: React.RefObject<HTMLDivElement | null>;
  onOpen?: () => void;
  speed?: number;
  className?: string;
};

/**
 * Collapsible reference folio occupying 0 px when closed (no separate empty band)
 * and unfolding directly below the scene when opened or hash-linked.
 */
export function ReferencePanel({
  spec,
  open,
  hashId,
  panelId,
  anchorRef,
  onOpen,
  speed,
  className,
}: ReferencePanelProps) {
  return (
    <div
      ref={anchorRef}
      id={hashId}
      data-reference-drawer={spec.id}
      className={cn("scroll-mt-24", open && "mt-6 sm:mt-8", className)}
    >
      <div id={panelId}>
        <Crease
          mode="hinge"
          edge="top"
          open={open}
          speed={speed}
          spring={{ damping: 1, response: 0.34 }}
          creaseOpacity={0.24}
        >
          <Sheet tone="surface" className="border border-[var(--fold-rule)] p-5 sm:p-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--fold-rule)] pb-3">
              <p className="text-sm font-semibold text-[var(--fold-ink)]">
                {spec.name} reference
              </p>
              <a
                href={`#${hashId}`}
                onClick={() => onOpen?.()}
                aria-label={`Direct link to ${spec.name} reference`}
                className="inline-flex min-h-9 items-center gap-1.5 font-mono text-sm text-[var(--fold-ink-muted)] hover:text-[var(--fold-ink)]"
              >
                <LinkIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>#{hashId}</span>
              </a>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="grid min-w-0 content-start gap-5 lg:col-span-5">
                <div>
                  <p className="text-sm font-semibold text-[var(--fold-ink)]">Install</p>
                  <div className="mt-2">
                    <Command
                      command={`npx shadcn@latest add ${REGISTRY_BASE}/${spec.slug}.json`}
                      className="[&_code]:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <p className="text-sm font-semibold text-[var(--fold-ink)]">Usage</p>
                  <pre className="mt-2 overflow-x-auto border border-[var(--fold-rule)] bg-[var(--fold-stage)] p-3.5 font-mono text-sm leading-relaxed text-[var(--fold-ink)]">
                    <code>{spec.usage}</code>
                  </pre>
                </div>

                <div className="border-l-2 border-[var(--fold-accent)] pl-4 text-sm">
                  <p className="font-semibold text-[var(--fold-accent)]">When not to use it</p>
                  <p className="mt-1 text-[var(--fold-ink-muted)]">{spec.whenNot}</p>
                </div>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <p className="text-sm font-semibold text-[var(--fold-ink)]">Props</p>
                <div
                  className="mt-2 overflow-x-auto border border-[var(--fold-rule)] bg-[var(--fold-surface)]"
                  tabIndex={0}
                  role="region"
                  aria-label={`${spec.name} props`}
                >
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--fold-rule-strong)] bg-[var(--fold-stage)]">
                        <th scope="col" className="px-3.5 py-2.5 font-semibold text-[var(--fold-ink)]">
                          Prop
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 font-semibold text-[var(--fold-ink)]">
                          Type
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 font-semibold text-[var(--fold-ink)]">
                          Default
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 font-semibold text-[var(--fold-ink)]">
                          Notes
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {spec.propsRows.map((row) => (
                        <tr
                          key={row.prop}
                          className="border-b border-[var(--fold-rule)] last:border-0"
                        >
                          <td className="px-3.5 py-2.5 align-top font-mono text-sm text-[var(--fold-ink)]">
                            {row.prop}
                          </td>
                          <td className="px-3.5 py-2.5 align-top font-mono text-sm text-[var(--fold-ink-muted)]">
                            {row.type}
                          </td>
                          <td className="px-3.5 py-2.5 align-top font-mono text-sm text-[var(--fold-ink-muted)]">
                            {row.defaultVal}
                          </td>
                          <td className="px-3.5 py-2.5 align-top text-sm text-[var(--fold-ink-muted)]">
                            {row.note}
                          </td>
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

export type ReferenceDrawerProps = {
  spec: ComponentSpec;
  speed?: number;
  className?: string;
};

/**
 * Convenience wrapper combining the corner trigger and collapsible reference folio.
 */
export function ReferenceDrawer({ spec, speed, className }: ReferenceDrawerProps) {
  const refDrawer = useReferenceDrawer(spec.id);
  return (
    <div className={className}>
      <div className="flex justify-end">
        <ReferenceToggle
          specId={spec.id}
          open={refDrawer.open}
          panelId={refDrawer.panelId}
          onToggle={refDrawer.toggle}
        />
      </div>
      <ReferencePanel
        spec={spec}
        open={refDrawer.open}
        hashId={refDrawer.hashId}
        panelId={refDrawer.panelId}
        anchorRef={refDrawer.anchorRef}
        onOpen={() => refDrawer.setOpen(true)}
        speed={speed}
      />
    </div>
  );
}
