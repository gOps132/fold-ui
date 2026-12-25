"use client";

import * as React from "react";
import {
  FoldAlertDialog,
  FoldAlertDialogAction,
  FoldAlertDialogCancel,
  FoldAlertDialogContent,
  FoldAlertDialogDescription,
  FoldAlertDialogFooter,
  FoldAlertDialogHeader,
  FoldAlertDialogTitle,
  FoldAlertDialogTrigger,
} from "@/registry/fold-ui/fold-alert-dialog/fold-alert-dialog";

export default function AlertDialogDemo() {
  const [status, setStatus] = React.useState("Batch #14 active");

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-3">
      <FoldAlertDialog>
        <FoldAlertDialogTrigger>Discard batch</FoldAlertDialogTrigger>
        <FoldAlertDialogContent>
          <FoldAlertDialogHeader>
            <FoldAlertDialogTitle>Discard batch #14?</FoldAlertDialogTitle>
            <FoldAlertDialogDescription>
              This removes 24 uncut sheets from the cutting schedule. You cannot undo this step.
            </FoldAlertDialogDescription>
          </FoldAlertDialogHeader>
          <FoldAlertDialogFooter>
            <FoldAlertDialogCancel>Cancel</FoldAlertDialogCancel>
            <FoldAlertDialogAction
              variant="destructive"
              onClick={() => setStatus("Batch #14 discarded")}
            >
              Discard
            </FoldAlertDialogAction>
          </FoldAlertDialogFooter>
        </FoldAlertDialogContent>
      </FoldAlertDialog>
      <p className="text-xs text-[var(--fold-ink-muted)]" role="status">
        {status}
      </p>
    </div>
  );
}
