"use client";

import { useState } from "react";

import { FoldInput } from "@/registry/fold-ui/fold-input/fold-input";

export default function Demo() {
  const [value, setValue] = useState("");
  return (
    <div className="grid w-[min(22rem,100%)] gap-3">
      <FoldInput
        type="text"
        aria-label="Paper mill or fibre"
        placeholder="Kozo, 30 gsm, undyed"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <FoldInput
        type="text"
        aria-label="Archive reference"
        defaultValue="Sample pack #14"
        disabled
      />
    </div>
  );
}
