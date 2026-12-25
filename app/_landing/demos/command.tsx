"use client";

import * as React from "react";
import {
  FoldCommand,
  FoldCommandDialog,
  FoldCommandEmpty,
  FoldCommandGroup,
  FoldCommandInput,
  FoldCommandItem,
  FoldCommandList,
  FoldCommandSeparator,
  FoldCommandShortcut,
} from "@/registry/fold-ui/fold-command/fold-command";

export default function CommandDemo() {
  const [lastAction, setLastAction] = React.useState("None");
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const run = (name: string) => {
    setLastAction(name);
    setDialogOpen(false);
  };

  return (
    <div className="grid w-full max-w-sm gap-3">
      <FoldCommand aria-label="Studio commands">
        <FoldCommandInput placeholder="Search commands..." />
        <FoldCommandList>
          <FoldCommandEmpty>No matching commands.</FoldCommandEmpty>
          <FoldCommandGroup heading="Sheets">
            <FoldCommandItem value="New folio" onSelect={run}>
              <span>New folio</span>
              <FoldCommandShortcut>N</FoldCommandShortcut>
            </FoldCommandItem>
            <FoldCommandItem value="Score crease" keywords={["fold", "line"]} onSelect={run}>
              <span>Score crease</span>
              <FoldCommandShortcut>S</FoldCommandShortcut>
            </FoldCommandItem>
          </FoldCommandGroup>
          <FoldCommandSeparator />
          <FoldCommandGroup heading="Export">
            <FoldCommandItem value="Print proof" onSelect={run}>
              <span>Print proof</span>
              <FoldCommandShortcut>P</FoldCommandShortcut>
            </FoldCommandItem>
          </FoldCommandGroup>
        </FoldCommandList>
      </FoldCommand>

      <div className="flex items-center justify-between gap-2 text-xs text-[var(--fold-ink-muted)]">
        <span role="status">Last: {lastAction}</span>
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="inline-flex min-h-11 cursor-pointer items-center border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] px-3 text-xs font-medium text-[var(--fold-ink)]"
        >
          Open dialog
        </button>
      </div>

      <FoldCommandDialog open={dialogOpen} onOpenChange={setDialogOpen} title="Quick commands">
        <FoldCommandInput placeholder="Jump to action..." />
        <FoldCommandList>
          <FoldCommandEmpty>Nothing found.</FoldCommandEmpty>
          <FoldCommandGroup heading="Quick actions">
            <FoldCommandItem value="Trim deckle" onSelect={run}>
              <span>Trim deckle</span>
              <FoldCommandShortcut>T</FoldCommandShortcut>
            </FoldCommandItem>
            <FoldCommandItem value="Measure gsm" onSelect={run}>
              <span>Measure gsm</span>
              <FoldCommandShortcut>M</FoldCommandShortcut>
            </FoldCommandItem>
          </FoldCommandGroup>
        </FoldCommandList>
      </FoldCommandDialog>
    </div>
  );
}
