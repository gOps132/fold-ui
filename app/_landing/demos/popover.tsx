"use client";

import * as React from "react";
import {
  FoldPopover,
  FoldPopoverClose,
  FoldPopoverContent,
  FoldPopoverTrigger,
} from "@/registry/fold-ui/fold-popover/fold-popover";

export default function Demo() {
  const [width, setWidth] = React.useState("35");
  const [height, setHeight] = React.useState("50");

  return (
    <div className="grid justify-items-center gap-3">
      <FoldPopover grain={0}>
        <FoldPopoverTrigger>Sheet cut ({width} × {height} cm)</FoldPopoverTrigger>
        <FoldPopoverContent aria-label="Sheet dimensions" className="w-64">
          <div className="grid gap-3">
            <div className="text-sm font-medium">Custom sheet trim</div>
            <label className="grid grid-cols-[4rem_1fr] items-center gap-2 text-xs">
              <span>Width</span>
              <input
                type="number"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
                className="min-h-11 w-full min-w-0 border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-2 text-sm text-[var(--fold-ink)]"
              />
            </label>
            <label className="grid grid-cols-[4rem_1fr] items-center gap-2 text-xs">
              <span>Height</span>
              <input
                type="number"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="min-h-11 w-full min-w-0 border border-[var(--fold-rule)] bg-[var(--fold-surface)] px-2 text-sm text-[var(--fold-ink)]"
              />
            </label>
            <div className="flex justify-end">
              <FoldPopoverClose>Done</FoldPopoverClose>
            </div>
          </div>
        </FoldPopoverContent>
      </FoldPopover>
    </div>
  );
}
