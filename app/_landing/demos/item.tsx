"use client";

import { useState } from "react";
import { ChevronRight, FileText, Layers } from "lucide-react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import {
  FoldItem,
  FoldItemActions,
  FoldItemContent,
  FoldItemDescription,
  FoldItemGroup,
  FoldItemMedia,
  FoldItemSeparator,
  FoldItemTitle,
} from "@/registry/fold-ui/fold-item/fold-item";

export default function Demo() {
  const [added, setAdded] = useState(false);
  return (
    <FoldItemGroup
      aria-label="Paper stock"
      className="w-[min(26rem,100%)] border border-[var(--fold-ink)] bg-[var(--fold-surface)]"
    >
      <FoldItem>
        <FoldItemMedia variant="icon">
          <FileText className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </FoldItemMedia>
        <FoldItemContent>
          <FoldItemTitle>Kozo 30 gsm</FoldItemTitle>
          <FoldItemDescription>Undyed mulberry, 50 by 70 cm.</FoldItemDescription>
        </FoldItemContent>
        <FoldItemActions>
          <FoldButton
            size="sm"
            variant={added ? "ink" : "secondary"}
            onClick={() => setAdded((v) => !v)}
          >
            {added ? "Added" : "Add"}
          </FoldButton>
        </FoldItemActions>
      </FoldItem>
      <FoldItemSeparator />
      <FoldItem asChild>
        <a href="#gampi" onClick={(event) => event.preventDefault()}>
          <FoldItemMedia variant="icon">
            <Layers className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </FoldItemMedia>
          <FoldItemContent>
            <FoldItemTitle>Gampi sample pack</FoldItemTitle>
            <FoldItemDescription>Three weights, flat packed.</FoldItemDescription>
          </FoldItemContent>
          <FoldItemActions>
            <ChevronRight className="size-4 text-[var(--fold-ink-muted)]" aria-hidden="true" />
          </FoldItemActions>
        </a>
      </FoldItem>
    </FoldItemGroup>
  );
}
