"use client";

import { FoldKbd, FoldKbdGroup } from "@/registry/fold-ui/fold-kbd/fold-kbd";

const SHORTCUTS = [
  { label: "Command palette", keys: ["⌘", "K"] },
  { label: "Toggle grain", keys: ["Shift", "G"] },
  { label: "Step fold", keys: ["←", "→"], either: true },
];

export default function Demo() {
  return (
    <div className="grid w-full max-w-sm gap-4">
      {SHORTCUTS.map((item) => (
        <div
          key={item.label}
          className="flex items-center justify-between gap-4 border-b border-[var(--fold-rule)] pb-3.5 font-[family-name:var(--d-serif)] text-xl"
        >
          <span className="">{item.label}</span>
          <FoldKbdGroup>
            {item.keys.map((k, idx) => (
              <span key={k} className="inline-flex items-center gap-1">
                {idx > 0 && !item.either && <span aria-hidden="true" className="text-xs text-[var(--fold-ink-muted)]">+</span>}
                <FoldKbd>{k}</FoldKbd>
              </span>
            ))}
          </FoldKbdGroup>
        </div>
      ))}
    </div>
  );
}
