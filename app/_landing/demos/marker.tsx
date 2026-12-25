"use client";

import { Check, GitBranch } from "lucide-react";
import {
  FoldMarker,
  FoldMarkerContent,
  FoldMarkerIcon,
} from "@/registry/fold-ui/fold-marker/fold-marker";

export default function Demo() {
  return (
    <div className="grid w-full max-w-md gap-4">
      <FoldMarker>
        <FoldMarkerIcon>
          <GitBranch />
        </FoldMarkerIcon>
        <FoldMarkerContent>Switched to branch press-proof</FoldMarkerContent>
      </FoldMarker>

      <FoldMarker variant="border">
        <FoldMarkerIcon>
          <Check />
        </FoldMarkerIcon>
        <FoldMarkerContent>Ink density checked across 4 plates</FoldMarkerContent>
      </FoldMarker>

      <FoldMarker variant="separator">
        <FoldMarkerContent>Second press run</FoldMarkerContent>
      </FoldMarker>
    </div>
  );
}
