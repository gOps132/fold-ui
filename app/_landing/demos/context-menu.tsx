"use client";

import { useState } from "react";
import {
  FoldContextMenu,
  FoldContextMenuCheckboxItem,
  FoldContextMenuContent,
  FoldContextMenuItem,
  FoldContextMenuLabel,
  FoldContextMenuRadioGroup,
  FoldContextMenuRadioItem,
  FoldContextMenuSeparator,
  FoldContextMenuShortcut,
  FoldContextMenuSub,
  FoldContextMenuSubContent,
  FoldContextMenuSubTrigger,
  FoldContextMenuTrigger,
} from "@/registry/fold-ui/fold-context-menu/fold-context-menu";

export default function Demo() {
  const [grid, setGrid] = useState(true);
  const [stock, setStock] = useState("kozo");
  const [status, setStatus] = useState("Right click or press Shift+F10");

  return (
    <div className="grid w-full max-w-sm justify-items-center gap-3">
      <FoldContextMenu className="w-full">
        <FoldContextMenuTrigger className="flex min-h-36 w-full flex-col items-center justify-center gap-1 px-6 py-8 text-center">
          <span className="text-base font-medium">Specimen sheet</span>
          <span className="text-sm text-[var(--fold-ink-muted)]">{status}</span>
        </FoldContextMenuTrigger>
        <FoldContextMenuContent>
          <FoldContextMenuLabel>Sheet</FoldContextMenuLabel>
          <FoldContextMenuItem onSelect={() => setStatus("Sheet duplicated")}>
            <span>Duplicate</span>
            <FoldContextMenuShortcut>Cmd+D</FoldContextMenuShortcut>
          </FoldContextMenuItem>
          <FoldContextMenuSub>
            <FoldContextMenuSubTrigger>Export</FoldContextMenuSubTrigger>
            <FoldContextMenuSubContent>
              <FoldContextMenuItem onSelect={() => setStatus("Saved SVG")}>SVG</FoldContextMenuItem>
              <FoldContextMenuItem onSelect={() => setStatus("Saved PDF")}>PDF</FoldContextMenuItem>
            </FoldContextMenuSubContent>
          </FoldContextMenuSub>
          <FoldContextMenuSeparator />
          <FoldContextMenuCheckboxItem checked={grid} onCheckedChange={setGrid}>
            Show fold grid
          </FoldContextMenuCheckboxItem>
          <FoldContextMenuSeparator />
          <FoldContextMenuRadioGroup value={stock} onValueChange={(v) => { setStock(v); setStatus(`Paper: ${v}`); }}>
            <FoldContextMenuRadioItem value="kozo">Kozo 30 gsm</FoldContextMenuRadioItem>
            <FoldContextMenuRadioItem value="gampi">Gampi 24 gsm</FoldContextMenuRadioItem>
          </FoldContextMenuRadioGroup>
        </FoldContextMenuContent>
      </FoldContextMenu>
    </div>
  );
}
