"use client";

import { AlertCircle, Info } from "lucide-react";
import {
  FoldAlert,
  FoldAlertDescription,
  FoldAlertTitle,
} from "@/registry/fold-ui/fold-alert/fold-alert";

export default function Demo() {
  return (
    <div className="grid w-full max-w-md gap-3">
      <FoldAlert grain={0}>
        <Info className="size-4 shrink-0" aria-hidden="true" />
        <FoldAlertTitle>Flat packing</FoldAlertTitle>
        <FoldAlertDescription>
          Orders over ten sheets ship between boards so corners stay sharp.
        </FoldAlertDescription>
      </FoldAlert>
      <FoldAlert variant="destructive" grain={0}>
        <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
        <FoldAlertTitle>Out of gampi</FoldAlertTitle>
        <FoldAlertDescription>
          The next batch dries on Tuesday. Pick kozo or wait for restock.
        </FoldAlertDescription>
      </FoldAlert>
    </div>
  );
}
