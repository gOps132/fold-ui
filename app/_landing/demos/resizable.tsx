"use client";

import * as React from "react";

import {
  FoldResizable,
  FoldResizableHandle,
  FoldResizablePanel,
} from "@/registry/fold-ui/fold-resizable/fold-resizable";

export function ResizableDemo() {
  const [layout, setLayout] = React.useState<number[]>([44, 56]);

  return (
    <div className="grid w-full max-w-lg gap-2.5">
      <FoldResizable
        layout={layout}
        onLayoutChange={setLayout}
        className="h-56 w-full"
      >
        <FoldResizablePanel minSize={24} maxSize={76} className="min-w-0 px-3.5 py-3 text-start sm:px-5 sm:py-4">
          <p className="m-0 break-words text-xs font-semibold uppercase tracking-wider text-[var(--fold-ink-muted)]">
            Front face
          </p>
          <p className="mt-1.5 font-[family-name:var(--d-serif)] text-3xl text-[var(--fold-ink)]">
            {Math.round(layout[0])}%
          </p>
          <p className="mt-1 text-[0.9375rem] text-[var(--fold-ink-muted)]">
            Drag the crease or use arrow keys.
          </p>
        </FoldResizablePanel>

        <FoldResizableHandle label="Resize front and reverse panels" />

        <FoldResizablePanel
          minSize={24}
          maxSize={76}
          className="min-w-0 bg-[var(--fold-stage)] px-3.5 py-3 text-start sm:px-5 sm:py-4"
        >
          <p className="m-0 break-words text-xs font-semibold uppercase tracking-wider text-[var(--fold-ink-muted)]">
            Reverse face
          </p>
          <p className="mt-1.5 font-[family-name:var(--d-serif)] text-3xl text-[var(--fold-ink)]">
            {Math.round(layout[1])}%
          </p>
          <p className="mt-1 text-[0.9375rem] text-[var(--fold-ink-muted)]">
            Press Enter on the crease to fold down.
          </p>
        </FoldResizablePanel>
      </FoldResizable>
    </div>
  );
}

export default ResizableDemo;
