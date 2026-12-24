"use client";

import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { foldVars, Grain } from "@/registry/fold-ui/lib/fold-ui/fold-piece";
import { useReducedMotion } from "@/registry/fold-ui/lib/fold-ui/fold-motion";
import { useSpring } from "@/registry/fold-ui/lib/fold-ui/fold-mechanics";

export type FoldNumberProps = {
  /** Names the field and its two buttons. */
  label: string;
  /** The number in controlled use. */
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Form field name. */
  name?: string;
  disabled?: boolean;
  /** Paper fibre grain opacity (0 to 1). */
  grain?: number;
  /** Fold speed multiplier (0.25 to 4). */
  speed?: number;
  className?: string;
};

const decimals = (n: number) => String(n).split(".")[1]?.length ?? 0;

/**
 * A flip counter over two buttons. The number is a native number field, and a new
 * one folds over the old. Pointing at a button lifts the flap toward what it will do.
 */
export function FoldNumber({
  label,
  value,
  defaultValue = 0,
  onValueChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  name,
  disabled,
  grain,
  speed = 1,
  className,
}: FoldNumberProps) {
  const [internal, setInternal] = React.useState(() => Math.min(max, Math.max(min, defaultValue)));
  const [draft, setDraft] = React.useState<string | null>(null);
  const current = value ?? internal;
  const reduced = useReducedMotion();
  const fast = Math.max(0.25, Math.min(4, speed));

  const set = (next: number) => {
    const places = Math.max(decimals(step), decimals(next === min || next === max ? next : current));
    const clamped = Math.min(max, Math.max(min, Number(next.toFixed(places))));
    setDraft(null);
    if (clamped === current) return;
    if (value === undefined) setInternal(clamped);
    onValueChange?.(clamped);
  };
  const commit = () => {
    if (draft === null) return;
    const typed = Number(draft);
    if (draft.trim() === "" || Number.isNaN(typed)) setDraft(null);
    else set(typed);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") return commit();
    const to: Record<string, number> = {
      ArrowUp: current + step,
      ArrowDown: current - step,
      PageUp: current + step * 10,
      PageDown: current - step * 10,
      Home: min,
      End: max,
    };
    const next = to[e.key];
    if (next === undefined || !Number.isFinite(next)) return;
    e.preventDefault();
    set(next);
  };

  // The number being folded away, while a turn is under way.
  const [turn, setTurn] = React.useState<{ page: number; from: number | null }>({ page: current, from: null });
  if (turn.page !== current) setTurn({ page: current, from: turn.page });
  React.useEffect(() => {
    if (turn.from === null) return;
    const done = setTimeout(() => setTurn((t) => ({ ...t, from: null })), reduced ? 180 : 460 / fast);
    return () => clearTimeout(done);
  }, [turn.from, turn.page, reduced, fast]);

  // The button under the pointer, and the flap it has lifted (kept until it lies flat again).
  const [lift, setLift] = React.useState(0);
  const [lifted, setLifted] = React.useState<{ a: number; b: number } | null>(null);
  const toward = Math.min(max, Math.max(min, Number((current + lift * step).toFixed(Math.max(decimals(step), decimals(current))))));
  const leaning = !disabled && !reduced && lift !== 0 && toward !== current && turn.from === null;
  if (leaning && (lifted?.a !== current || lifted.b !== toward)) setLifted({ a: current, b: toward });
  if (lifted && lifted.a !== current) setLifted(null);
  React.useEffect(() => {
    if (leaning || !lifted) return;
    const done = setTimeout(() => setLifted(null), 400 / fast);
    return () => clearTimeout(done);
  }, [leaning, lifted, fast]);

  const pair = turn.from !== null ? { a: turn.from, b: current } : lifted && lifted.a === current ? lifted : null;
  const up = pair ? pair.b > pair.a : true;
  const angle = turn.from !== null ? 180 : leaning ? 30 : 0;
  const flap = React.useRef<HTMLDivElement>(null);
  const flapUp = React.useRef(up);
  const draw = (a: number) => {
    if (flap.current) flap.current.style.transform = `rotateX(${(flapUp.current ? -1 : 1) * Math.max(0, Math.min(a, 180))}deg)`;
  };
  const spring = useSpring(angle, draw, { k: 210 * fast * fast, c: 26 * fast, eps: 0.05 });
  const shown = React.useRef("");
  const key = pair ? `${pair.a}>${pair.b}` : "";
  React.useLayoutEffect(() => {
    flapUp.current = up;
    // Each new flap starts flat; one that was already lifted carries on from there.
    if (key !== shown.current) spring.set(0);
    shown.current = key;
    spring.to(angle);
    draw(spring.get());
  });

  const half = (n: number, bottom: boolean) => (
    <div className="fold-number-half" data-bottom={bottom}>
      <span>{n}</span>
      <Grain />
    </div>
  );
  const button = (by: 1 | -1, name: string, off: boolean, icon: React.ReactNode) => (
    <button
      type="button"
      className="fold-number-step"
      aria-label={`${name} ${label}`}
      disabled={disabled || off}
      onClick={() => set(current + by * step)}
      onPointerEnter={(e) => e.pointerType === "mouse" && setLift(by)}
      onPointerLeave={() => setLift(0)}
    >
      {icon}
    </button>
  );
  const digits = String(current).length;

  return (
    <div
      data-fold-component="number"
      role="group"
      aria-label={label}
      className={cn("fold-number", disabled && "opacity-50", className)}
      style={{ ...foldVars(grain, speed), "--fold-digits": Math.max(2.4, digits) } as React.CSSProperties}
    >
      <span role="status" className="sr-only">{current}</span>
      <div className="fold-number-count">
        <div aria-hidden="true">
          {half(pair && !reduced ? (up ? pair.b : pair.a) : current, false)}
          {half(pair && !reduced ? (up ? pair.a : pair.b) : current, true)}
        </div>
        {pair && (
          <div key={key} data-fold-turning="" aria-hidden="true" inert className="fold-number-turning">
            {reduced ? (
              <div className="fold-number-fade" ref={(el) => void el?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: "forwards" })}>
                {half(pair.a, false)}
                {half(pair.a, true)}
              </div>
            ) : (
              <div ref={flap} className="fold-number-turn" data-bottom={!up}>
                {half(pair.a, !up)}
                {half(pair.b, up)}
              </div>
            )}
          </div>
        )}
        <input
          type="number"
          inputMode="decimal"
          name={name}
          aria-label={label}
          disabled={disabled}
          min={Number.isFinite(min) ? min : undefined}
          max={Number.isFinite(max) ? max : undefined}
          step={step}
          value={draft ?? String(current)}
          data-typing={draft !== null}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={onKeyDown}
          className="fold-number-input"
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        {button(-1, "Decrease", current <= min, <Minus aria-hidden="true" size={24} />)}
        {button(1, "Increase", current >= max, <Plus aria-hidden="true" size={24} />)}
      </div>
    </div>
  );
}
