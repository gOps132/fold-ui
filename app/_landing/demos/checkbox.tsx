"use client";

import { FoldCheckbox } from "@/registry/fold-ui/fold-checkbox/fold-checkbox";

export default function Demo() {
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-2 font-medium">Papers in the sample pack</legend>
      <FoldCheckbox name="paper" value="kozo" label="Kozo" defaultChecked />
      <FoldCheckbox name="paper" value="gampi" label="Gampi" />
      <FoldCheckbox name="paper" value="mitsumata" label="Mitsumata" />
    </fieldset>
  );
}
