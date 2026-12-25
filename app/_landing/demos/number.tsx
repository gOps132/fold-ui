"use client";

import { FoldNumber } from "@/registry/fold-ui/fold-number/fold-number";

export default function Demo() {
  return <FoldNumber label="Sheets" name="sheets" defaultValue={12} min={1} max={99} grain={0} />;
}
