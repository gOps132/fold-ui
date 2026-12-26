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
        <FoldPopoverContent aria-label="Sheet dimensions" className="w-72">
          <div className="grid gap-3">
            <div className="d-panel-title">Custom sheet trim</div>
            <label className="d-panel-label grid-cols-[5rem_1fr] items-center">
              <span>Width</span>
              <input
                type="number"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
                className="d-panel-input"
              />
            </label>
            <label className="d-panel-label grid-cols-[5rem_1fr] items-center">
              <span>Height</span>
              <input
                type="number"
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                className="d-panel-input"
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
