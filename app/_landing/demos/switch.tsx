"use client";

import { FoldSwitch } from "@/registry/fold-ui/fold-switch/fold-switch";

export default function Demo() {
  return (
    <div className="grid w-full max-w-md gap-10">
      <FoldSwitch grain={0} label={<b className="d-m font-medium">Email updates</b>} detail="When your sheets ship" defaultChecked />
      <FoldSwitch grain={0} label={<b className="d-m font-medium">Gift wrap</b>} detail="Folded, never taped" />
    </div>
  );
}
