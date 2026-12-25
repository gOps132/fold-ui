"use client";

import * as React from "react";
import { FoldTextarea } from "@/registry/fold-ui/fold-textarea/fold-textarea";

export default function Demo() {
  const [note, setNote] = React.useState("");
  const tooLong = note.length > 120;
  return (
    <div className="w-full max-w-md">
      <FoldTextarea
        label="Dispatch note"
        name="dispatchNote"
        placeholder="Leave at the front desk, keep flat."
        hint={`${note.length} / 120 characters`}
        error={tooLong ? "Keep the note under 120 characters." : undefined}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={4}
        grain={0}
      />
    </div>
  );
}
