"use client";

import * as React from "react";

import { FoldTabs } from "@/registry/fold-ui/fold-tabs/fold-tabs";
import { clamp, pleat, useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

/** A strip that bends with the pointer: left is flat, right is nearly closed. */
function Strip({ count, raised }: { count: number; raised: boolean }) {
  const box = React.useRef<HTMLDivElement>(null);
  const row = React.useRef<HTMLDivElement>(null);
  const panels = React.useRef<(HTMLElement | null)[]>([]);
  const [angle, setAngle] = React.useState(48);
  const motion = useSpring(
    angle,
    (a) => {
      // A resize can still redraw after the strip has left the page.
      if (!box.current || !row.current) return;
      const full = box.current.offsetWidth;
      const covered = pleat(panels.current, Array(count).fill(full / count), Array(count).fill(a), "x", raised);
      row.current.style.transform = `rotateX(-24deg) translateX(${(full - covered) / 2}px)`;
    },
    { k: 120, c: 15, eps: 0.05 },
  );
  React.useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => motion.redraw());
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [motion]);
  return (
    <div
      className="k-stripzone"
      aria-hidden
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setAngle(8 + clamp((e.clientX - r.left) / r.width) * 68);
      }}
      onPointerLeave={() => setAngle(48)}
    >
      <div ref={box} className="k-stripbox">
        <div ref={row}>
          {Array.from({ length: count }, (_, i) => (
            <i key={i} ref={(el) => void (panels.current[i] = el)} style={{ width: `${100 / count}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

const FOLDS = [
  { id: "valley", label: "Valley", text: "Fold toward you. The crease sinks.", count: 2, raised: false },
  { id: "mountain", label: "Mountain", text: "Fold away from you. The crease rises.", count: 2, raised: true },
  { id: "pleat", label: "Pleat", text: "One after the other, all the way along.", count: 8, raised: false },
];

export default function Demo() {
  return (
    <FoldTabs
      className="k-folds w-full max-w-xl"
      label="Folds"
      grain={0}
      items={FOLDS.map((fold) => ({
        id: fold.id,
        label: fold.label,
        panel: (
          <div className="k-page">
            <Strip count={fold.count} raised={fold.raised} />
            <p className="d-m">{fold.text}</p>
          </div>
        ),
      }))}
    />
  );
}
