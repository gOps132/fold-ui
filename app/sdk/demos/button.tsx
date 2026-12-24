"use client";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";

export default function Demo() {
  return (
    <div className="flex flex-wrap justify-center gap-4">
      <FoldButton size="lg">Order samples</FoldButton>
      <FoldButton size="lg" variant="secondary">
        See papers
      </FoldButton>
    </div>
  );
}
