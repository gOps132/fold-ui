"use client";

import { FileText } from "lucide-react";
import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import {
  FoldEmpty,
  FoldEmptyContent,
  FoldEmptyDescription,
  FoldEmptyHeader,
  FoldEmptyMedia,
  FoldEmptyTitle,
} from "@/registry/fold-ui/fold-empty/fold-empty";

export default function Demo() {
  return (
    <FoldEmpty className="max-w-md">
      <FoldEmptyHeader>
        <FoldEmptyMedia variant="icon">
          <FileText aria-hidden="true" />
        </FoldEmptyMedia>
        <FoldEmptyTitle>No press proofs yet</FoldEmptyTitle>
        <FoldEmptyDescription>
          Upload a flat sheet or start from a blank layout to compare stock weights.
        </FoldEmptyDescription>
      </FoldEmptyHeader>
      <FoldEmptyContent>
        <FoldButton variant="ink" size="sm">
          New sheet
        </FoldButton>
        <FoldButton variant="secondary" size="sm">
          Import SVG
        </FoldButton>
      </FoldEmptyContent>
    </FoldEmpty>
  );
}
