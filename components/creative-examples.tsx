"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";

/* -------------------------------------------------------------------------- */
/* Example 1: 4-Panel Cascading Pocket Map (chained FoldDrawers)              */
/* -------------------------------------------------------------------------- */

const MAP_FOLDS = [
  {
    code: "F01",
    title: "North Concourse",
    coords: "35.6580° N",
    detail: "Main glass atrium and ticket concourse. Elevators to Level 3.",
  },
  {
    code: "F02",
    title: "Paper Archive Hall",
    coords: "35.6584° N",
    detail: "420 physical specimen bindings, letterpress matrices, and jigs.",
  },
  {
    code: "F03",
    title: "East Courtyard",
    coords: "35.6589° N",
    detail: "Covered cedar walkway leading to the sculpture terrace.",
  },
  {
    code: "F04",
    title: "Observation Deck",
    coords: "35.6593° N",
    detail: "Open-air timber deck overlooking the canal. Closes at dusk.",
  },
] as const;

function CascadeProfileSvg({
  panels,
}: {
  panels: [boolean, boolean, boolean, boolean];
}) {
  const open1 = panels[0];
  const open2 = open1 && panels[1];
  const open3 = open2 && panels[2];
  const open4 = open3 && panels[3];

  const x0 = 2;
  const x1 = 14;
  const y1 = 4;
  const x2 = open1 ? 26 : 18;
  const y2 = open1 ? 4 : 13;
  const x3 = open2 ? 38 : x2 + 4;
  const y3 = open2 ? 4 : Math.min(18, y2 + 4);
  const x4 = open3 ? 50 : x3 + 4;
  const y4 = open3 ? 4 : Math.min(20, y3 + 3);
  const x5 = open4 ? 62 : x4 + 3;
  const y5 = open4 ? 4 : Math.min(22, y4 + 2);

  return (
    <svg
      viewBox="0 0 66 24"
      fill="none"
      aria-hidden="true"
      className="h-5 w-16 text-foreground"
    >
      <line x1={x0} y1={y1} x2={x1} y2={y1} stroke="currentColor" strokeWidth="1.5" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth="1.3" />
      <line x1={x2} y1={y2} x2={x3} y2={y3} stroke="currentColor" strokeWidth="1.3" />
      <line x1={x3} y1={y3} x2={x4} y2={y4} stroke="currentColor" strokeWidth="1.3" />
      <line x1={x4} y1={y4} x2={x5} y2={y5} stroke="currentColor" strokeWidth="1.3" />
      <circle cx={x1} cy={y1} r="1.5" className="fill-signal" />
      <circle cx={x2} cy={y2} r="1.5" className="fill-signal" />
      <circle cx={x3} cy={y3} r="1.5" className="fill-signal" />
      <circle cx={x4} cy={y4} r="1.5" className="fill-signal" />
    </svg>
  );
}

export function CascadingFoldExample({
  creaseColor,
}: {
  creaseColor: string;
}) {
  const [panels, setPanels] = React.useState<
    [boolean, boolean, boolean, boolean]
  >([true, true, true, true]);
  const [staggerMs, setStaggerMs] = React.useState<70 | 115 | 180>(115);
  const timersRef = React.useRef<number[]>([]);

  const clearTimers = React.useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  React.useEffect(() => clearTimers, [clearTimers]);

  const anyOpen = panels.some(Boolean);
  const openCount =
    (panels[0] ? 1 : 0) +
    (panels[0] && panels[1] ? 1 : 0) +
    (panels[0] && panels[1] && panels[2] ? 1 : 0) +
    (panels[0] && panels[1] && panels[2] && panels[3] ? 1 : 0);

  const runCascade = (targetOpen: boolean) => {
    clearTimers();
    const order: (0 | 1 | 2 | 3)[] = targetOpen ? [0, 1, 2, 3] : [3, 2, 1, 0];
    order.forEach((idx, step) => {
      const id = window.setTimeout(() => {
        setPanels((prev) => {
          const next: [boolean, boolean, boolean, boolean] = [...prev];
          next[idx] = targetOpen;
          return next;
        });
      }, step * staggerMs);
      timersRef.current.push(id);
    });
  };

  const togglePanel = (idx: 0 | 1 | 2 | 3) => {
    clearTimers();
    setPanels((prev) => {
      const next: [boolean, boolean, boolean, boolean] = [...prev];
      next[idx] = !next[idx];
      return next;
    });
  };

  return (
    <div className="bg-specimen-stage flex min-h-[460px] flex-col justify-between gap-6 rounded-[var(--radius)] border border-border bg-muted/30 p-6 sm:p-8">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-3 font-mono text-xs">
        <div className="flex items-center gap-3">
          <CascadeProfileSvg panels={panels} />
          <span className="text-muted-foreground tabular-nums">
            {openCount}/4 UNFOLDED
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span>STAGGER:</span>
            {([70, 115, 180] as const).map((ms) => (
              <button
                key={ms}
                type="button"
                onClick={() => setStaggerMs(ms)}
                className={cn(
                  "border-b px-1 py-0.5 tabular-nums transition-colors",
                  staggerMs === ms
                    ? "border-signal text-foreground"
                    : "border-transparent hover:text-foreground"
                )}
              >
                {ms}ms
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              clearTimers();
              setPanels([true, true, false, false]);
            }}
            className="pressable border border-border bg-card px-2.5 py-1 text-[11px] text-foreground hover:border-foreground"
          >
            Half-fold
          </button>

          <button
            type="button"
            onClick={() => runCascade(!anyOpen)}
            className="pressable border border-foreground bg-primary px-3 py-1 text-[11px] uppercase tracking-wider text-primary-foreground"
          >
            {anyOpen ? "Cascade fold" : "Cascade unfold"}
          </button>
        </div>
      </div>

      {/* 4-Panel Chained Origami Map */}
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-start">
        <button
          type="button"
          onClick={() => togglePanel(0)}
          aria-expanded={panels[0]}
          className={cn(
            "pressable relative z-40 flex w-full items-center justify-between border border-border bg-card px-4 py-3 text-left text-sm font-semibold hover:bg-muted",
            panels[0]
              ? "rounded-t-[var(--radius)] border-b-dashed"
              : "rounded-[var(--radius)]"
          )}
        >
          <span className="flex items-center gap-3">
            <span className="font-mono text-xs text-signal">MAP</span>
            <span>Pavilion Pocket Guide</span>
          </span>
          <span className="font-mono text-xs text-muted-foreground">
            {panels[0] ? "FOLD −" : "OPEN +"}
          </span>
        </button>

        {MAP_FOLDS.map((item, idx) => {
          const i = idx as 0 | 1 | 2 | 3;
          const isOpen =
            i === 0
              ? panels[0]
              : i === 1
                ? panels[0] && panels[1]
                : i === 2
                  ? panels[0] && panels[1] && panels[2]
                  : panels[0] && panels[1] && panels[2] && panels[3];
          const isLast = i === 3;
          const nextIdx = (i + 1) as 1 | 2 | 3;
          const nextOpen = !isLast && panels[nextIdx];

          return (
            <FoldDrawer
              key={item.code}
              open={isOpen}
              angle={-86}
              duration={320}
              perspective={1150}
              creaseOpacity={0.28 + i * 0.03}
              creaseColor={creaseColor}
              flapClassName={cn(
                "overflow-hidden border-x border-b border-border bg-card",
                (isLast || !nextOpen) && "rounded-b-[var(--radius)]"
              )}
            >
              <div className="flex flex-col gap-1.5 px-4 py-3.5">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-signal">{item.code}</span>
                  <span className="text-muted-foreground">{item.coords}</span>
                </div>
                <div className="text-sm font-semibold text-foreground">
                  {item.title}
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {item.detail}
                </p>
              </div>

              {!isLast && (
                <button
                  type="button"
                  onClick={() => togglePanel(nextIdx)}
                  aria-expanded={panels[nextIdx]}
                  className="flex w-full items-center justify-between border-t border-dashed border-border bg-muted/40 px-4 py-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <span>CREASE {MAP_FOLDS[nextIdx].code}</span>
                  <span>{panels[nextIdx] ? "FOLD −" : "UNFOLD +"}</span>
                </button>
              )}
            </FoldDrawer>
          );
        })}
      </div>

      <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
        <span>UNFOLDS TOP-DOWN · FOLDS BOTTOM-UP</span>
        <span>4× CHAINED FOLDDRAWER</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Example 2: Playable Accordion Instrument (bellows built from FoldDrawers)  */
/* -------------------------------------------------------------------------- */

interface AccordionNote {
  note: string;
  keyHint: string;
  freq: number;
  pleatsOpen: number; // How many of the 5 FoldDrawer bellows pleats open
}

const ACCORDION_NOTES: AccordionNote[] = [
  { note: "C4", keyHint: "A", freq: 261.63, pleatsOpen: 1 },
  { note: "D4", keyHint: "S", freq: 293.66, pleatsOpen: 2 },
  { note: "E4", keyHint: "D", freq: 329.63, pleatsOpen: 3 },
  { note: "F4", keyHint: "F", freq: 349.23, pleatsOpen: 3 },
  { note: "G4", keyHint: "G", freq: 392.0, pleatsOpen: 4 },
  { note: "A4", keyHint: "H", freq: 440.0, pleatsOpen: 4 },
  { note: "B4", keyHint: "J", freq: 493.88, pleatsOpen: 5 },
  { note: "C5", keyHint: "K", freq: 523.25, pleatsOpen: 5 },
];

const VALSE_MELODY = [
  { idx: 2, ms: 320 }, // E4
  { idx: 4, ms: 320 }, // G4
  { idx: 7, ms: 440 }, // C5
  { idx: 6, ms: 260 }, // B4
  { idx: 5, ms: 340 }, // A4
  { idx: 4, ms: 320 }, // G4
  { idx: 3, ms: 280 }, // F4
  { idx: 2, ms: 460 }, // E4
  { idx: 1, ms: 300 }, // D4
  { idx: 0, ms: 520 }, // C4
];

const PLEAT_COUNT = 6;

const BASS_BUTTONS = [
  { label: "C", freq: 130.81 },
  { label: "G", freq: 196.0 },
  { label: "F", freq: 174.61 },
  { label: "Am", freq: 220.0 },
] as const;

export function AccordionInstrumentExample({
  creaseColor,
}: {
  creaseColor: string;
}) {
  const [openPleats, setOpenPleats] = React.useState<number>(4);
  const [activeNote, setActiveNote] = React.useState<string | null>(null);
  const [muted, setMuted] = React.useState(false);
  const [isPlayingSong, setIsPlayingSong] = React.useState(false);
  const audioCtxRef = React.useRef<AudioContext | null>(null);
  const songTimersRef = React.useRef<number[]>([]);

  const clearSong = React.useCallback(() => {
    songTimersRef.current.forEach((id) => window.clearTimeout(id));
    songTimersRef.current = [];
    setIsPlayingSong(false);
  }, []);

  React.useEffect(() => {
    return () => {
      clearSong();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [clearSong]);

  const playReedTone = React.useCallback(
    (freq: number, durationSec = 0.42) => {
      if (muted || typeof window === "undefined") return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1450, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.14, now + 0.045);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

        // Two slightly detuned musette reeds (sawtooth + triangle)
        const osc1 = ctx.createOscillator();
        osc1.type = "sawtooth";
        osc1.frequency.setValueAtTime(freq, now);

        const osc2 = ctx.createOscillator();
        osc2.type = "triangle";
        osc2.frequency.setValueAtTime(freq * 1.0035, now);

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + durationSec + 0.03);
        osc2.stop(now + durationSec + 0.03);
      } catch {
        // Audio blocked or unsupported
      }
    },
    [muted]
  );

  const triggerNote = React.useCallback(
    (item: AccordionNote, durationSec = 0.42) => {
      setActiveNote(item.note);
      setOpenPleats(Math.min(PLEAT_COUNT, item.pleatsOpen + 1));
      playReedTone(item.freq, durationSec);
      const id = window.setTimeout(() => {
        setActiveNote((curr) => (curr === item.note ? null : curr));
      }, Math.round(durationSec * 800));
      songTimersRef.current.push(id);
    },
    [playReedTone]
  );

  const triggerBass = (label: string, freq: number) => {
    clearSong();
    setActiveNote(label);
    setOpenPleats((prev) => (prev >= PLEAT_COUNT ? 2 : PLEAT_COUNT));
    playReedTone(freq, 0.55);
    playReedTone(freq * 1.5, 0.55); // Fifth harmony
    const id = window.setTimeout(() => {
      setActiveNote((curr) => (curr === label ? null : curr));
    }, 420);
    songTimersRef.current.push(id);
  };

  const playValse = () => {
    if (isPlayingSong) {
      clearSong();
      setActiveNote(null);
      setOpenPleats(3);
      return;
    }
    clearSong();
    setIsPlayingSong(true);

    let cursor = 0;
    VALSE_MELODY.forEach((step) => {
      const id = window.setTimeout(() => {
        const noteObj = ACCORDION_NOTES[step.idx];
        triggerNote(noteObj, step.ms / 1000 + 0.14);
      }, cursor);
      songTimersRef.current.push(id);
      cursor += step.ms;
    });

    const endId = window.setTimeout(() => {
      setIsPlayingSong(false);
      setActiveNote(null);
      setOpenPleats(3);
    }, cursor + 220);
    songTimersRef.current.push(endId);
  };

  const pumpBellows = () => {
    clearSong();
    setOpenPleats((prev) => (prev >= PLEAT_COUNT ? 0 : PLEAT_COUNT));
  };

  return (
    <div className="bg-specimen-stage flex min-h-[480px] flex-col justify-between gap-6 rounded-[var(--radius)] border border-border bg-muted/30 p-6 sm:p-8">
      {/* Instrument header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-3 font-mono text-xs">
        <div className="flex items-center gap-3">
          <span className="text-foreground">
            {activeNote ? `PLAYING ${activeNote}` : "READY"}
          </span>
          <span className="text-muted-foreground tabular-nums">
            {openPleats}/{PLEAT_COUNT} PLEATS
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="pressable border border-border bg-card px-2.5 py-1 text-[11px] text-muted-foreground hover:border-foreground hover:text-foreground"
          >
            {muted ? "SOUND OFF" : "SOUND ON"}
          </button>

          <button
            type="button"
            onClick={pumpBellows}
            className="pressable border border-border bg-card px-2.5 py-1 text-[11px] text-foreground hover:border-foreground"
          >
            {openPleats >= PLEAT_COUNT ? "COMPRESS" : "EXPAND"}
          </button>

          <button
            type="button"
            onClick={playValse}
            className={cn(
              "pressable border px-3 py-1 text-[11px] uppercase tracking-wider",
              isPlayingSong
                ? "border-signal bg-signal text-signal-foreground"
                : "border-foreground bg-primary text-primary-foreground"
            )}
          >
            {isPlayingSong ? "Stop valse" : "Play valse"}
          </button>
        </div>
      </div>

      {/* Physical Horizontal Accordion: Bass Left | Vertical Bellows Center | Vertical Keys Right */}
      <div className="flex flex-1 items-center justify-center overflow-x-auto py-2">
        <div className="inline-flex h-[320px] items-stretch">
          {/* Left Bass Housing */}
          <div className="relative z-20 flex w-20 shrink-0 flex-col justify-between rounded-l-[var(--radius)] border border-border bg-card p-3">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              BASS
            </span>

            <div className="grid grid-cols-1 gap-2">
              {BASS_BUTTONS.map((bass) => {
                const pressed = activeNote === bass.label;
                return (
                  <button
                    key={bass.label}
                    type="button"
                    onPointerDown={() => triggerBass(bass.label, bass.freq)}
                    aria-label={`Play ${bass.label} bass chord`}
                    className={cn(
                      "pressable flex h-9 w-full items-center justify-center rounded-[var(--radius)] border font-mono text-xs font-medium",
                      pressed
                        ? "border-signal bg-signal text-signal-foreground"
                        : "border-border bg-background text-foreground hover:border-foreground"
                    )}
                  >
                    {bass.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between font-mono text-[9px] text-muted-foreground">
              <span>AIR</span>
              <span className="text-signal tabular-nums">
                {Math.round((openPleats / PLEAT_COUNT) * 100)}%
              </span>
            </div>
          </div>

          {/* Center Vertical-Crease Bellows (6 horizontal FoldDrawers) */}
          <div className="flex items-stretch py-2">
            {Array.from({ length: PLEAT_COUNT }).map((_, i) => {
              const pleatOpen = i < openPleats;
              const isEven = i % 2 === 0;
              return (
                <div key={i} className="flex h-full items-stretch">
                  {/* Vertical structural rib edge */}
                  <div className="w-1.5 shrink-0 border-y border-r border-border bg-muted" />
                  <FoldDrawer
                    orientation="horizontal"
                    origin="left"
                    open={pleatOpen}
                    angle={87}
                    duration={220 + i * 24}
                    perspective={900}
                    creaseOpacity={0.42}
                    creaseColor={creaseColor}
                    className="h-full"
                    flapClassName={cn(
                      "h-full overflow-hidden border-y border-r border-border",
                      isEven ? "bg-card" : "bg-muted/85"
                    )}
                  >
                    <div className="flex h-full w-7 flex-col items-center justify-between py-3 font-mono text-[9px] text-muted-foreground">
                      <span>0{i + 1}</span>
                      <span className="w-px flex-1 my-2 bg-border" />
                      <span>{pleatOpen ? "0°" : "87°"}</span>
                    </div>
                  </FoldDrawer>
                </div>
              );
            })}
          </div>

          {/* Right Vertical Treble Keyboard */}
          <div className="relative z-20 flex w-28 shrink-0 flex-col justify-between rounded-r-[var(--radius)] border border-border bg-card p-2.5">
            <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-muted-foreground">
              <span>TREBLE</span>
              <span className="text-signal">C4–C5</span>
            </div>

            <div className="flex flex-1 flex-col gap-1">
              {ACCORDION_NOTES.map((item) => {
                const pressed = activeNote === item.note;
                return (
                  <button
                    key={item.note}
                    type="button"
                    onPointerDown={() => {
                      clearSong();
                      triggerNote(item);
                    }}
                    aria-label={`Play ${item.note}`}
                    className={cn(
                      "pressable flex flex-1 items-center justify-between rounded-[calc(var(--radius)/2)] border px-2.5 font-mono text-[10px]",
                      pressed
                        ? "border-signal bg-signal text-signal-foreground"
                        : "border-border bg-background text-foreground hover:border-foreground"
                    )}
                  >
                    <span className="font-semibold">{item.note}</span>
                    <span className="opacity-55">{item.keyHint}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
        <span>PLAY BASS + TREBLE KEYS OR VALSE</span>
        <span>6× HORIZONTAL FOLDDRAWER</span>
      </div>
    </div>
  );
}
