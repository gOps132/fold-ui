"use client";

import * as React from "react";
import {
  FoldMenubar,
  FoldMenubarCheckboxItem,
  FoldMenubarContent,
  FoldMenubarItem,
  FoldMenubarLabel,
  FoldMenubarMenu,
  FoldMenubarRadioGroup,
  FoldMenubarRadioItem,
  FoldMenubarSeparator,
  FoldMenubarShortcut,
  FoldMenubarSub,
  FoldMenubarSubContent,
  FoldMenubarSubTrigger,
  FoldMenubarTrigger,
} from "@/registry/fold-ui/fold-menubar/fold-menubar";

export function MenubarDemo() {
  const [lastAction, setLastAction] = React.useState("Ready");
  const [showRulers, setShowRulers] = React.useState(true);
  const [showGuides, setShowGuides] = React.useState(false);
  const [unit, setUnit] = React.useState("mm");

  return (
    <div className="grid justify-items-center gap-4">
      <FoldMenubar>
        <FoldMenubarMenu value="file">
          <FoldMenubarTrigger>File</FoldMenubarTrigger>
          <FoldMenubarContent>
            <FoldMenubarItem onSelect={() => setLastAction("New sheet")}>
              <span>New sheet</span>
              <FoldMenubarShortcut>⌘N</FoldMenubarShortcut>
            </FoldMenubarItem>
            <FoldMenubarItem onSelect={() => setLastAction("Duplicate")}>
              <span>Duplicate</span>
              <FoldMenubarShortcut>⌘D</FoldMenubarShortcut>
            </FoldMenubarItem>
            <FoldMenubarSeparator />
            <FoldMenubarSub>
              <FoldMenubarSubTrigger>Export</FoldMenubarSubTrigger>
              <FoldMenubarSubContent>
                <FoldMenubarItem onSelect={() => setLastAction("Export SVG")}>SVG pattern</FoldMenubarItem>
                <FoldMenubarItem onSelect={() => setLastAction("Export PDF")}>Print PDF</FoldMenubarItem>
              </FoldMenubarSubContent>
            </FoldMenubarSub>
            <FoldMenubarSeparator />
            <FoldMenubarItem onSelect={() => setLastAction("Print")}>
              <span>Print</span>
              <FoldMenubarShortcut>⌘P</FoldMenubarShortcut>
            </FoldMenubarItem>
          </FoldMenubarContent>
        </FoldMenubarMenu>

        <FoldMenubarMenu value="edit">
          <FoldMenubarTrigger>Edit</FoldMenubarTrigger>
          <FoldMenubarContent>
            <FoldMenubarItem onSelect={() => setLastAction("Undo")}>
              <span>Undo</span>
              <FoldMenubarShortcut>⌘Z</FoldMenubarShortcut>
            </FoldMenubarItem>
            <FoldMenubarItem onSelect={() => setLastAction("Redo")}>
              <span>Redo</span>
              <FoldMenubarShortcut>⇧⌘Z</FoldMenubarShortcut>
            </FoldMenubarItem>
            <FoldMenubarSeparator />
            <FoldMenubarItem disabled>Paste special</FoldMenubarItem>
          </FoldMenubarContent>
        </FoldMenubarMenu>

        <FoldMenubarMenu value="view">
          <FoldMenubarTrigger>View</FoldMenubarTrigger>
          <FoldMenubarContent>
            <FoldMenubarLabel>Overlay</FoldMenubarLabel>
            <FoldMenubarCheckboxItem checked={showRulers} onCheckedChange={setShowRulers}>
              Rulers
            </FoldMenubarCheckboxItem>
            <FoldMenubarCheckboxItem checked={showGuides} onCheckedChange={setShowGuides}>
              Crease guides
            </FoldMenubarCheckboxItem>
            <FoldMenubarSeparator />
            <FoldMenubarLabel>Units</FoldMenubarLabel>
            <FoldMenubarRadioGroup value={unit} onValueChange={setUnit}>
              <FoldMenubarRadioItem value="mm">Millimetres</FoldMenubarRadioItem>
              <FoldMenubarRadioItem value="in">Inches</FoldMenubarRadioItem>
            </FoldMenubarRadioGroup>
          </FoldMenubarContent>
        </FoldMenubarMenu>
      </FoldMenubar>

      <p className="text-center text-sm text-[var(--fold-ink-muted)]" role="status">
        {lastAction} · {showRulers ? "rulers on" : "rulers off"} · {unit}
      </p>
    </div>
  );
}

export default MenubarDemo;
