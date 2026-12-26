"use client";

import { FoldScrollArea } from "@/registry/fold-ui/fold-scroll-area/fold-scroll-area";
import { FoldSeparator } from "@/registry/fold-ui/fold-separator/fold-separator";

const NOTES = [
  { id: "01", title: "Valley fold", detail: "Crease forward so the surface forms a trough." },
  { id: "02", title: "Mountain fold", detail: "Crease behind so the ridge points toward you." },
  { id: "03", title: "Inside reverse", detail: "Tuck a corner between two existing layers." },
  { id: "04", title: "Outside reverse", detail: "Wrap a flap around the outside of a spine." },
  { id: "05", title: "Squash fold", detail: "Open a pocket and press the ridge flat." },
  { id: "06", title: "Petal fold", detail: "Lift a single edge and narrow both sides." },
  { id: "07", title: "Crimp fold", detail: "Pair one valley and one mountain to step a flap." },
  { id: "08", title: "Sink fold", detail: "Invert a closed tip cleanly inside the form." },
];

export function ScrollAreaDemo() {
  return (
    <div className="w-full max-w-md">
      <FoldScrollArea label="Origami fold glossary" className="h-72 w-full">
        <div className="grid gap-2.5 p-4 pe-6 text-start">
          <p className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--fold-ink-muted)]">
            Fold glossary
          </p>
          {NOTES.map((item, idx) => (
            <div key={item.id} className="grid gap-2">
              {idx > 0 ? <FoldSeparator /> : null}
              <div className="grid gap-0.5">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-xs text-[var(--fold-ink-muted)]">{item.id}</span>
                  <span className="font-[family-name:var(--d-serif)] text-xl text-[var(--fold-ink)]">{item.title}</span>
                </div>
                <p className="m-0 text-[0.9375rem] text-[var(--fold-ink-muted)]">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </FoldScrollArea>
    </div>
  );
}

export default ScrollAreaDemo;
