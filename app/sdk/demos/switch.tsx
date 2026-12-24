"use client";

import { FoldSwitch } from "@/registry/fold-ui/fold-switch/fold-switch";

export default function Demo() {
  return (
    <div className="grid w-full max-w-xs gap-3">
      <FoldSwitch label="Email me when it ships" defaultChecked />
      <FoldSwitch label="Save my paper choices" />
    </div>
  );
}
