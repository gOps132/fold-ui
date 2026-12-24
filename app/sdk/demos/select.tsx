"use client";

import { FoldSelect } from "@/registry/fold-ui/fold-select/fold-select";

export default function Demo() {
  return (
    <div className="my-28 w-full max-w-xs">
      <FoldSelect
        label="Sheet size"
        name="size"
        defaultValue="half"
        options={[
          { value: "postcard", label: "Postcard" },
          { value: "letter", label: "Letter" },
          { value: "half", label: "Half sheet" },
          { value: "full", label: "Full sheet" },
          { value: "roll", label: "Roll" },
        ]}
      />
    </div>
  );
}
