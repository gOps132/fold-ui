"use client";

import * as React from "react";

import { FoldButton } from "@/registry/fold-ui/fold-button/fold-button";
import { FoldToast } from "@/registry/fold-ui/fold-toast/fold-toast";
import { clamp, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

const ease = (t: number) => t * t * (3 - 2 * t);

export default function Demo() {
  const [gone, setGone] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const sheet = React.useRef<HTMLDivElement>(null);
  const low = React.useRef<HTMLDivElement>(null);
  const sides = React.useRef<(HTMLElement | null)[]>([]);
  // The sheet the button archives folds into quarters.
  useSpring(
    gone ? 1 : 0,
    (p) => {
      const a = ease(clamp(p / 0.55));
      const b = ease(clamp((p - 0.45) / 0.55));
      sides.current.forEach((el) => {
        if (el) el.style.transform = `rotateY(${-178 * a}deg)`;
      });
      if (low.current) low.current.style.transform = `rotateX(${177 * b}deg)`;
      if (sheet.current) sheet.current.style.transform = `translate(${a * 25}%, ${b * 25}%)`;
    },
    { k: 70, c: 16 },
  );
  const quarter = (at: string) => (
    <>
      <i style={{ backgroundPosition: at }} />
      <i />
    </>
  );
  return (
    <div className="k-archive">
      <div className="k-table" aria-hidden>
        <div ref={sheet} className="k-square">
          <div className="k-row">
            <div>{quarter("0 0")}</div>
            <div ref={(el) => void (sides.current[0] = el)}>{quarter("100% 0")}</div>
          </div>
          <div ref={low} className="k-row" data-low>
            <div>{quarter("0 100%")}</div>
            <div ref={(el) => void (sides.current[1] = el)}>{quarter("100% 100%")}</div>
          </div>
        </div>
      </div>
      <FoldButton
        size="lg"
        variant="ink"
        onClick={() => {
          setGone(!gone);
          setOpen(!gone);
        }}
      >
        {gone ? "Restore sheet" : "Archive sheet"}
      </FoldButton>
      <div className="k-slot">
        <FoldToast open={open} onOpenChange={setOpen} onUndo={() => setGone(false)} className="static h-full w-full" grain={0}>
          Sheet archived
        </FoldToast>
      </div>
    </div>
  );
}
