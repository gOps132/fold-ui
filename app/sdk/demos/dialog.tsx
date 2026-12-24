"use client";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldDialog } from "@/registry/fold-ui/fold-dialog/fold-dialog";

export default function Demo() {
  return (
    <FoldDialog
      title="Order samples"
      origin="trigger"
      footerHint=""
      trigger={<FoldButton size="lg">Order samples</FoldButton>}
    >
      <p>Three small sheets, one of each fibre: kozo, gampi and mitsumata.</p>
    </FoldDialog>
  );
}
