"use client";

import * as React from "react";
import { FoldWrap } from "@/registry/fold-ui/fold-wrap/fold-wrap";
import { Crease, Sheet } from "@/registry/fold-ui/lib/fold-ui/fold-primitives";

export default function Demo() {
  const [wrapOpen, setWrapOpen] = React.useState(false);
  const [clothOpen, setClothOpen] = React.useState(true);

  return (
    <div className="grid w-full max-w-lg justify-items-center gap-8">
      <div className="grid w-full justify-items-center gap-3">
        <FoldWrap
          open={wrapOpen}
          onOpenChange={setWrapOpen}
          reach={0.6}
          className="w-full max-w-[18rem]"
          trigger={
            <button type="button" className="d-act">
              {wrapOpen ? "Wrap up" : "Unwrap"}
            </button>
          }
          seal={
            <span className="inline-block border border-[var(--fold-rule-strong)] bg-[var(--fold-accent)] px-2.5 py-1 text-xs font-semibold tracking-wider text-[var(--fold-accent-ink)]">
              SEAL
            </span>
          }
        >
          <div className="grid min-h-[7.5rem] place-items-center p-3 text-center">
            <div>
              <p className="font-[family-name:var(--d-serif)] text-lg leading-tight text-[var(--fold-ink)]">
                Kozo parcel
              </p>
              <p className="mt-1 text-xs text-[var(--fold-ink-muted)]">
                Ten undyed sheets, 30 gsm
              </p>
            </div>
          </div>
        </FoldWrap>
      </div>

      <div className="grid w-full justify-items-center gap-3 border-t border-[var(--fold-rule)] pt-5">
        <button
          type="button"
          className="d-act"
          aria-pressed={!clothOpen}
          onClick={() => setClothOpen((value) => !value)}
        >
          {clothOpen ? "Fold corners" : "Open cloth"}
        </button>
        <div
          className="grid place-items-center border border-dashed border-[var(--fold-rule)] bg-[var(--fold-stage)] p-3"
          aria-label="Cloth square behind corner crease"
        >
          <Crease
            mode="corner"
            corner={["top-left", "top-right", "bottom-left", "bottom-right"]}
            size="50%"
            open={clothOpen}
            className="h-36 w-36"
          >
            <Sheet
              tone="surface"
              className="grid h-full w-full place-items-center border border-[var(--fold-rule-strong)] p-3 text-center"
            >
              <span className="font-[family-name:var(--d-serif)] text-sm text-[var(--fold-ink)]">
                Cloth square
              </span>
            </Sheet>
          </Crease>
        </div>
        <p className="d-note-line">
          Four corners fold to the middle on a single square sheet.
        </p>
      </div>
    </div>
  );
}
