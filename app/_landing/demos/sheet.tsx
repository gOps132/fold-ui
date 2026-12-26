"use client";

import * as React from "react";
import {
  FoldSheet,
  FoldSheetClose,
  FoldSheetContent,
  FoldSheetDescription,
  FoldSheetFooter,
  FoldSheetHeader,
  FoldSheetTitle,
  FoldSheetTrigger,
  type FoldSheetSide,
} from "@/registry/fold-ui/fold-sheet/fold-sheet";

const SIDES: readonly FoldSheetSide[] = ["right", "left", "top", "bottom"];

export function SheetDemo() {
  const [side, setSide] = React.useState<FoldSheetSide>("right");
  const [stock, setStock] = React.useState("Kozo 30 gsm");
  const [saved, setSaved] = React.useState("");

  return (
    <div className="grid justify-items-center gap-4">
      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Sheet edge">
        {SIDES.map((edge) => (
          <button
            key={edge}
            type="button"
            aria-pressed={side === edge}
            onClick={() => setSide(edge)}
            className="d-act capitalize"
          >
            {edge}
          </button>
        ))}
      </div>

      <FoldSheet>
        <FoldSheetTrigger>Open {side} sheet</FoldSheetTrigger>
        <FoldSheetContent side={side}>
          <FoldSheetHeader>
            <FoldSheetTitle>Sheet settings</FoldSheetTitle>
            <FoldSheetDescription>Choose paper stock for this batch.</FoldSheetDescription>
          </FoldSheetHeader>

          <label className="d-panel-label">
            <span>Paper stock</span>
            <input
              type="text"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="d-panel-input"
            />
          </label>

          <FoldSheetFooter>
            <FoldSheetClose onClick={() => setSaved(stock)}>Save</FoldSheetClose>
          </FoldSheetFooter>
        </FoldSheetContent>
      </FoldSheet>

      {saved && (
        <p className="d-note-line" role="status">
          Saved {saved}
        </p>
      )}
    </div>
  );
}

export default SheetDemo;
