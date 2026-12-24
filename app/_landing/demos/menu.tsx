"use client";

import { useState } from "react";
import { Archive, Copy, FolderInput } from "lucide-react";

import { FoldMenu } from "@/registry/fold-ui/fold-menu/fold-menu";

const ACTIONS = [
  { id: "duplicate", label: "Duplicate", detail: "Same size and paper", done: "Sheet duplicated", Icon: Copy },
  { id: "move", label: "Move", detail: "To another folder", done: "Sheet moved", Icon: FolderInput },
  { id: "archive", label: "Archive", detail: "Keep it out of sight", done: "Sheet archived", Icon: Archive },
];

export default function Demo() {
  const [said, setSaid] = useState("");
  return (
    <FoldMenu
      className="d-menu d-m"
      panelClassName="w-full"
      variant="ink"
      label={<span role="status">{said || "Sheet options"}</span>}
      onOpenChange={(open) => open && setSaid("")}
      items={ACTIONS.map(({ done, Icon, ...action }) => ({
        ...action,
        icon: <Icon size={22} strokeWidth={1.5} />,
        onSelect: () => setSaid(done),
      }))}
    />
  );
}
