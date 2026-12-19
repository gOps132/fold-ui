"use client";

import * as React from "react";
import {
  FIRST_NOTE,
  MAX_MIDI_BYTES,
  PAD_COUNT,
  decodeMidi,
  padIndex,
  songNotes,
  strikeTiles,
  takeDue,
  type SynthNote,
} from "@/lib/fold-synth";
import { BUILTIN_SONGS, midiToName } from "@/lib/midi";
import { VOICES, createSynth, type Synth, type Voice } from "./fold-synth-audio";

const PATTERNS = ["Hinge", "Accordion", "Cascade"] as const;
type Pattern = (typeof PATTERNS)[number];

interface Piece {
  id: string;
  title: string;
  notes: SynthNote[];
  duration: number;
}

interface TileFold {
  animation: Animation;
  ring: number;
  playback: boolean;
}

const PAD_NAMES = Array.from({ length: PAD_COUNT }, (_, i) => midiToName(FIRST_NOTE + i));
const LOOKAHEAD = 0.085;
const LIVE_NOTE = { velocity: 108, duration: 0.28 };
const RING_STRENGTH = [1, 0.6, 0.34];

function makePiece(id: string, title: string, notes: SynthNote[]): Piece {
  const duration = notes.reduce((end, note) => Math.max(end, note.time + note.duration), 0);
  return { id, title, notes, duration };
}

const BUILT_INS: Piece[] = BUILTIN_SONGS.map((song) => makePiece(song.id, song.title, songNotes(song)));

const control =
  "min-h-10 min-w-0 rounded-[var(--radius)] border border-border bg-background px-2 font-mono text-xs text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function FoldSynth({ creaseColor }: { creaseColor: string }) {
  const [pieces, setPieces] = React.useState(BUILT_INS);
  const [selected, setSelected] = React.useState(BUILT_INS[0].id);
  const [pattern, setPattern] = React.useState<Pattern>("Hinge");
  const [voice, setVoice] = React.useState<Voice>("Musette");
  const [muted, setMuted] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [status, setStatus] = React.useState<{ text: string; error: boolean }>({
    text: "MIDI files are read on this device and never uploaded.",
    error: false,
  });
  const [dragging, setDragging] = React.useState(false);
  const inputId = React.useId();

  const settings = React.useRef({ pattern, voice, muted });
  const engine = React.useRef<Synth | null>(null);
  const frame = React.useRef(0);
  const runs = React.useRef({ playback: 0, load: 0 });
  const faces = React.useRef<(HTMLSpanElement | null)[]>([]);
  const folds = React.useRef(new Map<number, TileFold>());
  const held = React.useRef(new Map<number, number>());

  const current = pieces.find((piece) => piece.id === selected) ?? BUILT_INS[0];

  React.useEffect(() => {
    const tiles = folds.current;
    const ring = held.current;
    const run = runs.current;
    return () => {
      run.playback++;
      run.load++;
      cancelAnimationFrame(frame.current);
      for (const { animation } of [...tiles.values()]) animation.cancel();
      tiles.clear();
      ring.clear();
      engine.current?.close();
      engine.current = null;
    };
  }, []);

  /** Create or resume audio. Called from user gestures only. */
  function unlock() {
    try {
      const audio = (engine.current ??= createSynth());
      audio.mute(settings.current.muted);
      if (audio.context.state !== "running") {
        void audio.context.resume().catch(() => {});
      }
      return audio;
    } catch {
      setStatus({ text: "This browser could not start Web Audio.", error: true });
      return null;
    }
  }

  function release(index: number, animation: Animation) {
    if (folds.current.get(index)?.animation !== animation) return;
    folds.current.delete(index);
    held.current.delete(index);
  }

  function foldTile(index: number, ring: number, dx: number, dy: number, velocity: number, playback: boolean, reduced: boolean) {
    const face = faces.current[index];
    if (!face || typeof face.animate !== "function") return;
    folds.current.get(index)?.animation.cancel();
    const mode = settings.current.pattern;
    const strength = RING_STRENGTH[ring] * (0.7 + (velocity / 127) * 0.3);
    let animation: Animation;
    if (reduced) {
      // No rotation: a short highlight on the direct hit only.
      animation = face.animate(
        [{ opacity: 1 }, { opacity: 0.45, offset: 0.25 }, { opacity: 1 }],
        { duration: 220 }
      );
    } else {
      const sideways = mode === "Accordion" || (mode === "Cascade" && Math.abs(dx) > Math.abs(dy));
      const sign = mode === "Accordion" ? (index % 2 ? 1 : -1) : (sideways ? dx : dy) <= 0 ? -1 : 1;
      const axis = sideways ? "Y" : "X";
      const turn = (degrees: number) => `rotate${axis}(${sign * degrees}deg)`;
      animation = face.animate(
        [
          { transform: turn(0) },
          { transform: turn(176 * strength), offset: 0.4 },
          { transform: turn(0) },
        ],
        {
          duration: 420 - ring * 40,
          delay: ring * (mode === "Cascade" ? 70 : 42),
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        }
      );
    }
    folds.current.set(index, { animation, ring, playback });
    held.current.set(index, ring);
    animation.onfinish = animation.oncancel = () => release(index, animation);
  }

  function strike(origin: number, velocity: number, playback: boolean) {
    const reduced = reducedMotion();
    for (const { index, ring, dx, dy } of strikeTiles(origin, held.current)) {
      if (reduced && ring > 0) continue;
      foldTile(index, ring, dx, dy, velocity, playback, reduced);
    }
  }

  function hitPad(index: number) {
    const audio = unlock();
    audio?.play({ midi: FIRST_NOTE + index, time: 0, ...LIVE_NOTE }, audio.context.currentTime, settings.current.voice, false);
    strike(index, LIVE_NOTE.velocity, false);
  }

  function stopPlayback(reset = true) {
    runs.current.playback++;
    cancelAnimationFrame(frame.current);
    engine.current?.stopPlayback();
    // Drop pending and running playback folds; live folds keep going.
    for (const [index, { animation, playback }] of [...folds.current]) {
      if (playback) {
        animation.cancel();
        release(index, animation);
      }
    }
    if (reset) setProgress(0);
    setPlaying(false);
  }

  function startPlayback() {
    const audio = unlock();
    const clock = () => audio?.context.currentTime ?? performance.now() / 1000;
    const origin = clock() + 0.05;
    const token = ++runs.current.playback;
    const { notes, duration } = current;
    let soundCursor = 0;
    let visualCursor = 0;
    let lastPercent = -1;
    setPlaying(true);
    setProgress(0);

    function tick() {
      if (token !== runs.current.playback) return;
      const elapsed = clock() - origin;
      // Notes that fell behind (for example while the tab slept) are skipped, never replayed.
      const sound = takeDue(notes, soundCursor, elapsed + LOOKAHEAD, LOOKAHEAD + 0.08);
      soundCursor = sound.next;
      for (const i of sound.due) audio?.play(notes[i], origin + notes[i].time, settings.current.voice, true);
      const visual = takeDue(notes, visualCursor, elapsed);
      visualCursor = visual.next;
      for (const i of visual.due) strike(padIndex(notes[i].midi), notes[i].velocity, true);

      const percent = Math.min(100, Math.max(0, Math.floor((elapsed / duration) * 100)));
      if (percent !== lastPercent) {
        lastPercent = percent;
        setProgress(percent);
      }
      if (elapsed >= duration + 0.1) stopPlayback(false);
      else frame.current = requestAnimationFrame(tick);
    }
    tick();
  }

  async function loadFile(file: File) {
    const run = ++runs.current.load;
    const fail = (text: string) => {
      if (run === runs.current.load) setStatus({ text, error: true });
    };
    try {
      if (!/\.midi?$/i.test(file.name)) return fail("Choose a .mid or .midi file.");
      if (file.size > MAX_MIDI_BYTES) return fail("MIDI files must be 2 MiB or smaller.");
      const notes = decodeMidi(await file.arrayBuffer());
      if (run !== runs.current.load) return;
      if (!notes.length) return fail("This file has no playable notes.");
      stopPlayback();
      const loaded = makePiece("loaded", file.name.replace(/\.midi?$/i, ""), notes);
      setPieces([loaded, ...BUILT_INS]);
      setSelected(loaded.id);
      setStatus({ text: `Loaded ${file.name} · ${notes.length} notes. Press Play to listen.`, error: false });
    } catch (error) {
      fail(error instanceof Error ? error.message : "Could not read the MIDI file.");
    }
  }

  const minutes = Math.floor(current.duration / 60);
  const seconds = String(Math.floor(current.duration % 60)).padStart(2, "0");

  return (
    <div className="grid min-w-0 gap-4 border border-border bg-card p-3 font-mono sm:p-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div
        role="group"
        aria-label="Fold Synth pads, C4 to B5"
        className="mx-auto grid w-full max-w-[26rem] grid-cols-6 gap-1 sm:gap-1.5"
      >
        {PAD_NAMES.map((name, index) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            className="relative aspect-square min-w-0 cursor-pointer touch-manipulation select-none overflow-hidden rounded-[calc(var(--radius)*0.5)] border border-border bg-background p-0 text-foreground [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            style={{ perspective: "260px" }}
            onPointerDown={(event) => {
              // Contact plays immediately; each finger is its own pointer, so chords work.
              if (event.pointerType === "mouse" && event.button !== 0) return;
              hitPad(index);
            }}
            onPointerUp={() => unlock()}
            onKeyDown={(event) => {
              // Holding Enter must not machine-gun the note.
              if (event.repeat) event.preventDefault();
            }}
            onClick={(event) => {
              // Pointer clicks (detail > 0) already played on contact; this is keyboard / assistive tech.
              if (event.detail === 0) hitPad(index);
            }}
            onContextMenu={(event) => event.preventDefault()}
          >
            <span
              ref={(node) => {
                faces.current[index] = node;
              }}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 block"
              style={{ transformStyle: "preserve-3d" }}
            >
              <span
                className="absolute inset-0 grid place-items-center bg-card text-[10px] font-semibold sm:text-xs"
                style={{
                  backfaceVisibility: "hidden",
                  backgroundImage: `linear-gradient(to bottom, transparent calc(50% - 1px), rgb(${creaseColor} / 0.22) 50%, transparent calc(50% + 1px))`,
                }}
              >
                <span className="bg-card px-0.5">{name}</span>
              </span>
              <span
                className="absolute inset-0 bg-signal"
                style={{
                  backfaceVisibility: "hidden",
                  transform: "rotateX(180deg)",
                  backgroundImage: `linear-gradient(to bottom, transparent calc(50% - 1px), rgb(${creaseColor} / 0.4) 50%, transparent calc(50% + 1px))`,
                }}
              />
            </span>
          </button>
        ))}
      </div>

      <div className="grid min-w-0 content-start gap-3">
        <div className="flex items-baseline justify-between gap-3 text-[10px] tracking-wider text-muted-foreground">
          <span>FOLD SYNTH · 6 × 4 · C4–B5</span>
          <span className="tabular-nums">
            {minutes}:{seconds}
          </span>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2">
          <select
            className={control}
            aria-label="Piece"
            value={selected}
            onChange={(event) => {
              stopPlayback();
              setSelected(event.target.value);
            }}
          >
            {pieces.map((piece) => (
              <option key={piece.id} value={piece.id}>
                {piece.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={`${control} min-w-16 border-signal/60 font-semibold`}
            onClick={() => (playing ? stopPlayback() : startPlayback())}
          >
            {playing ? "Stop" : "Play"}
          </button>
          <button
            type="button"
            className={control}
            aria-pressed={muted}
            onClick={() => {
              const next = !muted;
              settings.current.muted = next;
              engine.current?.mute(next);
              setMuted(next);
            }}
          >
            {muted ? "Unmute" : "Mute"}
          </button>
          <progress aria-label="Playback progress" className="col-span-3 h-1.5 w-full accent-signal" value={progress} max={100} />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="grid min-w-0 gap-1 text-[10px] text-muted-foreground">
            FOLD
            <select
              className={control}
              value={pattern}
              onChange={(event) => {
                const next = event.target.value as Pattern;
                settings.current.pattern = next;
                setPattern(next);
              }}
            >
              {PATTERNS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-[10px] text-muted-foreground">
            VOICE
            <select
              className={control}
              value={voice}
              onChange={(event) => {
                const next = event.target.value as Voice;
                settings.current.voice = next;
                setVoice(next);
              }}
            >
              {VOICES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
        </div>

        <div
          className="grid gap-1.5"
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes("Files")) {
              event.preventDefault();
              setDragging(true);
            }
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files[0];
            if (file) void loadFile(file);
          }}
        >
          <label
            htmlFor={inputId}
            className={`grid min-h-12 cursor-pointer place-items-center rounded-[var(--radius)] border border-dashed px-2 text-center text-xs text-foreground focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-signal ${
              dragging ? "border-signal bg-accent" : "border-border"
            }`}
          >
            Choose or drop a .mid file
            <input
              id={inputId}
              type="file"
              accept=".mid,.midi,audio/midi,audio/x-midi"
              className="sr-only"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void loadFile(file);
              }}
            />
          </label>
          <p
            role={status.error ? "alert" : "status"}
            className={`break-words text-[11px] leading-snug ${
              status.error ? "border-l-2 border-signal pl-2 font-semibold text-foreground" : "text-muted-foreground"
            }`}
          >
            {status.text}
          </p>
        </div>
      </div>
    </div>
  );
}
