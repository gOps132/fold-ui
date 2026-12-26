"use client";

import * as React from "react";

/** The paper mechanics every piece shares: a spring, a peeled corner, a chain of leaves and a row of pleats. */
export const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const rad = Math.PI / 180;

export type Spring = ReturnType<typeof spring>;
export function spring(from: number, draw: (x: number) => void, { k = 190, c = 25, eps = 0.001 } = {}) {
  let x = from, v = 0, goal = from, raf = 0, last = 0;
  const step = (now: number) => {
    const dt = Math.min(0.032, (now - last) / 1000) / 4;
    last = now;
    for (let i = 0; i < 4; i++) { v += (k * (goal - x) - c * v) * dt; x += v * dt; }
    if (Math.abs(goal - x) < eps && Math.abs(v) < eps * 20) { x = goal; v = 0; raf = 0; }
    else raf = requestAnimationFrame(step);
    draw(x);
  };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  return {
    get: () => x,
    stop,
    paint(next: typeof draw) { draw = next; },
    /** Draws the current frame again, for new measurements; a running spring carries on. */
    redraw() { draw(x); },
    set(to: number) { stop(); goal = x = to; v = 0; draw(x); },
    to(next: number) {
      goal = next;
      if (still()) { stop(); x = next; v = 0; draw(x); }
      else if (!raf && x !== next) { last = performance.now(); raf = requestAnimationFrame(step); }
    },
  };
}

/** Follows `target`; `draw` paints each frame straight to the DOM. */
export function useSpring(target: number, draw: (x: number) => void, opts?: { k?: number; c?: number; eps?: number }) {
  const [s] = React.useState(() => spring(target, draw, opts));
  React.useLayoutEffect(() => s.paint(draw));
  React.useLayoutEffect(() => { s.set(s.get()); return s.stop; }, [s]);
  React.useEffect(() => s.to(target), [s, target]);
  return s;
}

type P = [number, number];
/** The part of a polygon where `keep` is positive. */
export const cut = (poly: P[], keep: (p: P) => number): P[] =>
  poly.flatMap((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if (!q) return [];
    const a = keep(p), b = keep(q), out: P[] = a >= 0 ? [p] : [];
    if (a >= 0 !== b >= 0) out.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
    return out;
  });

/** Pulls one corner of a sheet toward a point. The crease is where paper would really bend: halfway between the two. */
export function peeler(box: HTMLElement, under: HTMLElement, svg: SVGSVGElement) {
  const [cast, flap, dim] = Array.from(svg.children) as SVGPolygonElement[];
  let c: P = [1, 0], d: P = [0, 0], v: P = [0, 0], goal: P = [0, 0], next: { c: P; goal: P } | null = null;
  let raf = 0, last = 0, sweep: { from: P; t0: number; done: () => void } | null = null;
  const draw = () => {
    const W = box.offsetWidth, H = box.offsetHeight, L = Math.hypot(d[0], d[1]);
    svg.style.visibility = L < 0.6 ? "hidden" : "visible";
    if (L < 0.6) { under.style.clipPath = "polygon(0 0,0 0,0 0)"; return; }
    const n: P = [d[0] / L, d[1] / L], at = (p: P) => p[0] * n[0] + p[1] * n[1];
    const m = at([c[0] * W, c[1] * H]) + L / 2, sheet: P[] = [[0, 0], [W, 0], [W, H], [0, H]];
    const str = (poly: P[], unit = "", dx = 0, dy = 0) => poly.map((p) => `${(p[0] + dx).toFixed(1)}${unit} ${(p[1] + dy).toFixed(1)}${unit}`).join(",");
    // The sheet under shows through where the corner has lifted away.
    under.style.clipPath = `polygon(${str(cut(sheet, (p) => m - at(p)), "px") || "0 0"})`;
    const over = cut(sheet, (p) => m - at(p)).map((p): P => { const k = 2 * (m - at(p)); return [p[0] + k * n[0], p[1] + k * n[1]]; });
    svg.style.overflow = sweep ? "hidden" : "visible";
    cast?.setAttribute("points", str(over, "", 3 * n[0], 3 * n[1] + 3));
    flap?.setAttribute("points", str(over));
    dim?.setAttribute("points", str(over));
  };
  const step = (now: number) => {
    const dt = Math.min(0.032, (now - last) / 1000) / 4;
    last = now;
    raf = requestAnimationFrame(step);
    if (sweep) {
      const t = clamp((now - sweep.t0) / 520), e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      const end: P = [(c[0] ? -1 : 1) * 2.02 * box.offsetWidth, (c[1] ? -1 : 1) * 2.02 * box.offsetHeight];
      d = [sweep.from[0] + (end[0] - sweep.from[0]) * e, sweep.from[1] + (end[1] - sweep.from[1]) * e];
      if (t === 1) { const { done } = sweep; sweep = null; done(); d = [0, 0]; v = [0, 0]; }
    } else {
      const to: P = next ? [0, 0] : goal;
      for (let i = 0; i < 4; i++) for (const a of [0, 1] as const) { v[a] += (260 * (to[a] - d[a]) - 24 * v[a]) * dt; d[a] += v[a] * dt; }
      // A sheet can't be pulled outward past its own corner.
      for (const a of [0, 1] as const) if (d[a] * (c[a] ? -1 : 1) < 0) { d[a] = 0; v[a] = 0; }
      if (next && Math.hypot(d[0], d[1]) < 6) { c = next.c; goal = next.goal; next = null; d = [0, 0]; v = [0, 0]; }
      else if (!next && Math.hypot(d[0] - goal[0], d[1] - goal[1]) < 0.3 && Math.hypot(v[0], v[1]) < 3) { d = [...goal]; cancelAnimationFrame(raf); raf = 0; }
    }
    draw();
  };
  const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
  const pull = (corner: P, to: P) => {
    if (sweep) return;
    if (still()) { c = corner; d = [...to]; goal = to; draw(); return; }
    if (corner[0] === c[0] && corner[1] === c[1]) { goal = to; next = null; } else next = { c: corner, goal: to };
    go();
  };
  return {
    stop() { cancelAnimationFrame(raf); raf = 0; },
    pull,
    rest: () => pull(next?.c ?? c, [0, 0]),
    /** Lean the nearest corner toward the pointer. */
    lean(x: number, y: number, press = false) {
      const W = box.offsetWidth, H = box.offsetHeight, corner: P = [x > W / 2 ? 1 : 0, y > H / 2 ? 1 : 0];
      let a = 12 + 0.4 * Math.abs(x - corner[0] * W), b = 12 + 0.55 * Math.abs(y - corner[1] * H);
      const cap = Math.min(1, ((press ? 0.95 : 0.72) * H) / Math.hypot(a, b));
      a *= cap; b *= cap;
      pull(corner, [corner[0] ? -a : a, corner[1] ? -b : b]);
    },
    /** Turn the whole sheet over, starting at the lifted corner. */
    sweep(done: () => void, corner?: P) {
      if (sweep) return;
      if (corner && (corner[0] !== c[0] || corner[1] !== c[1])) { c = corner; d = [0, 0]; v = [0, 0]; }
      if (still()) { d = [0, 0]; goal = [0, 0]; draw(); done(); return; }
      next = null; goal = [0, 0];
      sweep = { from: [...d], t0: performance.now(), done };
      go();
    },
  };
}

export function Flap({ ref }: { ref: React.Ref<SVGSVGElement> }) {
  return <svg ref={ref} className="fold-flap" aria-hidden><polygon /><polygon /><polygon /></svg>;
}

export type LeafDir = "up" | "down" | "left" | "right";

/** Leaves joined end to end, each hinged to the one before. */
export function Leaves({ items, dir = "down", at, as: Tag = "div" }: { items: React.ReactNode[]; dir?: LeafDir; at: React.RefObject<(HTMLElement | null)[]>; as?: "div" | "span" }) {
  const leaf = (i: number): React.ReactNode =>
    i < items.length && (
      <Tag role="none" className="fold-leaf" data-dir={dir} ref={(el: HTMLElement | null) => { at.current[i] = el; }}>
        <Tag role="none" className="fold-leaf-face">{items[i]}</Tag>
        <i className="fold-leaf-back" aria-hidden />
        {leaf(i + 1)}
      </Tag>
    );
  return leaf(0);
}
/** 0 is a closed packet behind the first hinge, 1 is flat. Leaves let go one after another. */
export function unfold(leaves: (HTMLElement | null)[], count: number, p: number, dir: LeafDir = "down") {
  const lag = 0.4, span = 1 + lag * (count - 1);
  const horizontal = dir === "left" || dir === "right";
  const flip = dir === "up" || dir === "right" ? -1 : 1;
  for (let i = 0; i < count; i++) {
    const el = leaves[i];
    if (!el) continue;
    const t = clamp(p * span - lag * i), sign = (i % 2 ? 1 : -1) * flip;
    const a = (1 - t) * 178;
    el.style.transform = a ? `${horizontal ? "rotateY" : "rotateX"}(${(sign * a).toFixed(2)}deg)` : "";
    el.style.setProperty("--dim", (Math.sin(a * rad) * 0.32).toFixed(3));
    el.style.visibility = p < 0.004 ? "hidden" : "visible";
  }
}

/** Zigzag panels, end to end. Angles are in degrees from flat; returns the length they cover. */
export function pleat(panels: (HTMLElement | null)[], sizes: number[], angles: number[], axis: "x" | "y", raised = false) {
  let at = 0, z = 0;
  panels.forEach((el, i) => {
    if (!el) return;
    const away = (i % 2 === 0) !== raised, a = angles[i] ?? 0, size = sizes[i] ?? 0, r = a * rad;
    const turn = axis === "x" ? `rotateY(${away ? a : -a}deg)` : `rotateX(${away ? -a : a}deg)`;
    el.style.transform = axis === "x" ? `translate3d(${at.toFixed(2)}px,0,${z.toFixed(2)}px) ${turn}` : `translate3d(0,${at.toFixed(2)}px,${z.toFixed(2)}px) ${turn}`;
    el.style.setProperty("--dim", (Math.sin(r) * (away ? 0.42 : 0.14)).toFixed(3));
    z += (away ? -1 : 1) * size * Math.sin(r);
    at += size * Math.cos(r);
  });
  return at;
}

/** Content on pleats that pushes the page down as it opens. */
export function PleatBox({ open, children, className = "", ...rest }: { open: boolean; children: React.ReactNode[] } & Omit<React.ComponentProps<"div">, "children">) {
  const box = React.useRef<HTMLDivElement>(null);
  const panels = React.useRef<(HTMLElement | null)[]>([]);
  const motion = useSpring(open ? 1 : 0, (p) => {
    const el = box.current, a = Math.acos(clamp(p)) / rad;
    if (!el) return;
    el.style.height = `${pleat(panels.current, children.map((_, i) => panels.current[i]?.offsetHeight ?? 0), children.map(() => a), "y")}px`;
    el.style.visibility = p < 0.004 ? "hidden" : "visible";
  }, { k: 150, c: 23 });
  // A narrower page wraps the words and makes a panel taller, so the pleats are laid out again.
  React.useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => motion.redraw());
    panels.current.forEach((panel) => panel && watch.observe(panel));
    return () => watch.disconnect();
  }, [motion, children.length]);
  return (
    <div {...rest} ref={box} inert={!open} className={`fold-pleats ${className}`}>
      {children.map((c, i) => <div key={i} ref={(el) => { panels.current[i] = el; }} className="fold-pleat-panel">{c}</div>)}
    </div>
  );
}
