"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";

import {
  FoldInputGroup,
  FoldInputGroupAddon,
  FoldInputGroupButton,
  FoldInputGroupInput,
  FoldInputGroupText,
  FoldInputGroupTextarea,
} from "@/registry/fold-ui/fold-input-group/fold-input-group";

export default function Demo() {
  const [query, setQuery] = useState("kozo");
  const [note, setNote] = useState("Trim to 50 by 70 cm.");
  return (
    <div className="grid w-[min(24rem,100%)] gap-3">
      <FoldInputGroup>
        <FoldInputGroupAddon align="inline-start">
          <FoldInputGroupText>
            <Search className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </FoldInputGroupText>
        </FoldInputGroupAddon>
        <FoldInputGroupInput
          aria-label="Search paper stock"
          placeholder="Search fibres"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <FoldInputGroupAddon align="inline-end">
          <FoldInputGroupButton
            size="icon-sm"
            aria-label="Clear search"
            disabled={!query}
            onClick={() => setQuery("")}
          >
            <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </FoldInputGroupButton>
        </FoldInputGroupAddon>
      </FoldInputGroup>

      <FoldInputGroup>
        <FoldInputGroupAddon align="block-start">
          <FoldInputGroupText>Cutting note</FoldInputGroupText>
        </FoldInputGroupAddon>
        <FoldInputGroupTextarea
          aria-label="Cutting note"
          rows={2}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <FoldInputGroupAddon align="block-end">
          <FoldInputGroupText>{note.length} chars</FoldInputGroupText>
          <FoldInputGroupButton
            variant="ink"
            size="sm"
            onClick={() => setNote("")}
          >
            Clear
          </FoldInputGroupButton>
        </FoldInputGroupAddon>
      </FoldInputGroup>
    </div>
  );
}
