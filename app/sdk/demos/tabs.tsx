"use client";

import { FoldTabs } from "@/registry/fold-ui/fold-tabs/fold-tabs";

export default function Demo() {
  return (
    <FoldTabs
      className="w-full max-w-md"
      label="Folds"
      items={[
        { id: "valley", label: "Valley", panel: <p>The paper folds toward you and hides its face.</p> },
        { id: "mountain", label: "Mountain", panel: <p>The paper folds away and keeps its face out.</p> },
        { id: "reverse", label: "Reverse", panel: <p>A folded corner is pushed back between the layers.</p> },
      ]}
    />
  );
}
