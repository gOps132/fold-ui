"use client";

import * as React from "react";

import { Shape } from "../canvases";

const SHAPES = [
  { name: "Star", d: "M120 16 149 88 224 94 166 142 184 218 120 178 56 218 74 142 16 94 91 88z" },
  { name: "Heart", d: "M120 214 24 118 20 72 48 34 90 30 120 62 150 30 192 34 220 72 216 118z" },
  { name: "Boat", d: "M20 142H104V24L190 126H120V142H220L184 206H56z" },
];

export default function Demo({ ready, back }: { ready: boolean; back: string }) {
  const [at, setAt] = React.useState(0);
  return (
    <div className="grid w-full gap-4">
      <div className="h-88 w-full">{ready && <Shape key={at} d={SHAPES[at].d} name={SHAPES[at].name} back={back} />}</div>
      <div role="group" aria-label="Shape" className="k-shapes">
        {SHAPES.map((shape, i) => (
          <button key={shape.name} type="button" aria-pressed={i === at} aria-label={shape.name} onClick={() => setAt(i)}>
            <svg viewBox="0 0 240 240" width="34" height="34" aria-hidden>
              <path d={shape.d} />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}
