"use client";

import * as React from "react";
import {
  FoldBox,
  type FoldBoxHinge,
  type FoldBoxLidState,
} from "@/registry/fold-ui/fold-box/fold-box";

const STATES: readonly { value: FoldBoxLidState; label: string }[] = [
  { value: "closed", label: "Closed" },
  { value: "open", label: "Open" },
  { value: "off", label: "Off" },
];

const HINGES: readonly FoldBoxHinge[] = ["top", "right", "bottom", "left"];

export default function Demo() {
  const [lidState, setLidState] = React.useState<FoldBoxLidState>("closed");
  const [hinge, setHinge] = React.useState<FoldBoxHinge>("top");
  const [picked, setPicked] = React.useState("");

  const isHorizontal = hinge === "left" || hinge === "right";

  return (
    <div className="grid w-full max-w-lg justify-items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Lid state">
        {STATES.map((item) => (
          <button
            key={item.value}
            type="button"
            className="d-act"
            aria-pressed={lidState === item.value}
            onClick={() => setLidState(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <FoldBox
        lidState={lidState}
        onLidStateChange={setLidState}
        hinge={hinge}
        depth={24}
        className={isHorizontal ? "w-full max-w-[24rem]" : "w-full max-w-[16rem]"}
        trigger={
          <button
            type="button"
            className="min-h-[2.75rem] border border-[var(--fold-rule-strong)] bg-[var(--fold-surface)] px-3 text-xs font-medium text-[var(--fold-ink)]"
          >
            {lidState === "closed" ? "Open lid" : "Close lid"}
          </button>
        }
        lid={
          <div className="grid h-full min-h-[7.5rem] place-items-center p-4 text-center">
            <div>
              <p className="font-[family-name:var(--d-serif)] text-xl leading-tight text-[var(--fold-ink)]">
                Sample box
              </p>
              <p className="mt-1 text-xs text-[var(--fold-ink-muted)]">
                Kozo, gampi and mitsumata
              </p>
            </div>
          </div>
        }
        lidInside={
          <div className="grid h-full min-h-[7.5rem] place-items-center p-4 text-center">
            <div>
              <p className="font-[family-name:var(--d-serif)] text-base leading-tight">
                Inner lid
              </p>
              <p className="mt-1 text-xs opacity-80">
                Keep sheets flat and dry
              </p>
            </div>
          </div>
        }
      >
        <div className="grid min-h-[7.5rem] content-center justify-items-center gap-2 p-3 text-center">
          <p className="font-[family-name:var(--d-serif)] text-base text-[var(--fold-ink)]">
            Three sample fibres
          </p>
          <button
            type="button"
            className="min-h-[2.75rem] border border-[var(--fold-rule-strong)] bg-[var(--fold-stage)] px-3 text-xs font-medium text-[var(--fold-ink)]"
            onClick={() => setPicked("Sample set selected.")}
          >
            Pick set
          </button>
        </div>
      </FoldBox>

      <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Hinge edge">
        {HINGES.map((edge) => (
          <button
            key={edge}
            type="button"
            className="min-h-[2.75rem] border border-[var(--fold-rule-strong)] px-3 text-xs capitalize"
            style={{
              backgroundColor: hinge === edge ? "var(--fold-ink)" : "var(--fold-surface)",
              color: hinge === edge ? "var(--fold-surface)" : "var(--fold-ink)",
            }}
            aria-pressed={hinge === edge}
            onClick={() => setHinge(edge)}
          >
            {edge}
          </button>
        ))}
      </div>

      {picked && (
        <span role="status" className="d-note-line">
          {picked}
        </span>
      )}
    </div>
  );
}
