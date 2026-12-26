"use client";

import * as React from "react";
import { FoldCombobox, type FoldComboboxOption } from "@/registry/fold-ui/fold-combobox/fold-combobox";

const STOCKS: FoldComboboxOption[] = [
  { value: "kozo", label: "Kozo Natural", detail: "35 gsm" },
  { value: "gampi", label: "Gampi Torinoko", detail: "42 gsm" },
  { value: "mitsumata", label: "Mitsumata Cream", detail: "50 gsm" },
  { value: "cotton", label: "Cotton Rag", detail: "120 gsm" },
  { value: "hemp", label: "Unbleached Hemp", detail: "80 gsm" },
];

export default function ComboboxDemo() {
  const [value, setValue] = React.useState("kozo");

  return (
    <div className="w-full max-w-sm">
      <FoldCombobox
        label="Paper stock"
        name="paperStock"
        options={STOCKS}
        value={value}
        onValueChange={setValue}
        placeholder="Filter paper stock..."
        clearable
      />
    </div>
  );
}
