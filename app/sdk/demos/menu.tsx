"use client";

import { useState } from "react";

import { FoldMenu } from "@/registry/fold-ui/fold-menu/fold-menu";

export default function Demo() {
  const [done, setDone] = useState("");
  return (
    <div className="mb-40 grid justify-items-center gap-3">
      <FoldMenu
        label="Sheet options"
        items={[
          { id: "duplicate", label: "Duplicate", detail: "Cut a second sheet", onSelect: () => setDone("Duplicated.") },
          { id: "move", label: "Move", detail: "Put it in another stack", onSelect: () => setDone("Moved.") },
          { id: "archive", label: "Archive", detail: "Fold it away", onSelect: () => setDone("Archived.") },
        ]}
      />
      <p role="status" className="min-h-5 text-sm">
        {done}
      </p>
    </div>
  );
}
