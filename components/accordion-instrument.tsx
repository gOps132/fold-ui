"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { FoldDrawer } from "@/registry/fold-ui/fold-drawer/fold-drawer";
import {
  BUILTIN_SONGS,
  midiToFreq,
  midiToName,
  parseMidiFile,
  type AccordionSong,
} from "@/lib/midi";

type RegisterVoice = "musette" | "master" | "clarinet";

const PLEAT_COUNT = 10;

/* 15 white keys: C4 (60) through C6 (84) */
const WHITE_KEYS = [
  60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84,
] as const;

/* 10 black keys positioned at the seam between white keys */
const BLACK_KEYS: { midi: number; seamIndex: number }[] = [
  { midi: 61, seamIndex: 1 },
  { midi: 63, seamIndex: 2 },
  { midi: 66, seamIndex: 4 },
  { midi: 68, seamIndex: 5 },
  { midi: 70, seamIndex: 6 },
  { midi: 73, seamIndex: 8 },
  { midi: 75, seamIndex: 9 },
  { midi: 78, seamIndex: 11 },
  { midi: 80, seamIndex: 12 },
  { midi: 82, seamIndex: 13 },
];

/* 24-button Stradella Bass Matrix (6 rows x 4 columns: Bass, Major, Minor, 7th) */
interface BassButton {
  id: string;
  label: string;
  midis: number[];
}

const BASS_ROWS: { root: string; rootMidi: number }[] = [
  { root: "F", rootMidi: 41 },
  { root: "C", rootMidi: 48 },
  { root: "G", rootMidi: 43 },
  { root: "D", rootMidi: 50 },
  { root: "A", rootMidi: 45 },
  { root: "E", rootMidi: 40 },
];

const STRADELLA_MATRIX: BassButton[][] = BASS_ROWS.map(({ root, rootMidi }) => [
  { id: `${root}-root`, label: root, midis: [rootMidi, rootMidi + 12] },
  {
    id: `${root}`,
    label: `${root}M`,
    midis: [rootMidi + 12, rootMidi + 16, rootMidi + 19],
  },
  {
    id: `${root}m`,
    label: `${root}m`,
    midis: [rootMidi + 12, rootMidi + 15, rootMidi + 19],
  },
  {
    id: `${root}7`,
    label: `${root}7`,
    midis: [rootMidi + 12, rootMidi + 16, rootMidi + 22],
  },
]);

const BASS_LOOKUP = new Map<string, BassButton>();
for (const row of STRADELLA_MATRIX) {
  for (const btn of row) {
    BASS_LOOKUP.set(btn.id, btn);
  }
}

export function AccordionInstrument({
  creaseColor,
}: {
  creaseColor: string;
}) {
  const [songs, setSongs] = React.useState<AccordionSong[]>(BUILTIN_SONGS);
  const [selectedSongId, setSelectedSongId] = React.useState<string>(
    BUILTIN_SONGS[0].id
  );
  const [openPleats, setOpenPleats] = React.useState<number>(6);
  const [activeMidis, setActiveMidis] = React.useState<Set<number>>(new Set());
  const [activeBass, setActiveBass] = React.useState<string | null>(null);
  const [voice, setVoice] = React.useState<RegisterVoice>("musette");
  const [speed, setSpeed] = React.useState<0.75 | 1 | 1.25>(1);
  const [muted, setMuted] = React.useState(false);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [playbackPct, setPlaybackPct] = React.useState(0);
  const [midiStatus, setMidiStatus] = React.useState<string | null>(null);

  const audioCtxRef = React.useRef<AudioContext | null>(null);
  const timersRef = React.useRef<number[]>([]);
  const rafRef = React.useRef<number | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const selectedSong =
    songs.find((s) => s.id === selectedSongId) ?? songs[0];

  const stopPlayback = React.useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsPlaying(false);
    setActiveMidis(new Set());
    setActiveBass(null);
    setPlaybackPct(0);
  }, []);

  React.useEffect(() => {
    return () => {
      stopPlayback();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopPlayback]);

  const playReed = React.useCallback(
    (midi: number, durationSec = 0.42, gainLevel = 0.12) => {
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
        const freq = midiToFreq(midi);

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(
          voice === "clarinet" ? 1100 : voice === "master" ? 2100 : 1550,
          now
        );

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.035);
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          now + Math.max(0.12, durationSec)
        );

        const makeOsc = (type: OscillatorType, f: number) => {
          const osc = ctx.createOscillator();
          osc.type = type;
          osc.frequency.setValueAtTime(f, now);
          osc.connect(filter);
          osc.start(now);
          osc.stop(now + durationSec + 0.04);
        };

        if (voice === "clarinet") {
          makeOsc("triangle", freq);
        } else if (voice === "master") {
          makeOsc("sawtooth", freq);
          makeOsc("triangle", freq * 0.5);
          makeOsc("triangle", freq * 1.003);
        } else {
          // Musette: warm dual-detuned French reeds
          makeOsc("sawtooth", freq);
          makeOsc("triangle", freq * 1.0038);
          makeOsc("triangle", freq * 0.9965);
        }

        filter.connect(gain);
        gain.connect(ctx.destination);
      } catch {
        // Audio blocked or unavailable
      }
    },
    [muted, voice]
  );

  const pressTrebleKey = React.useCallback(
    (midi: number, durationSec = 0.44, bellowsTarget?: number) => {
      setActiveMidis((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });
      const target =
        bellowsTarget ??
        Math.min(
          PLEAT_COUNT,
          Math.max(2, Math.round(((midi - 60) / 24) * 8) + 2)
        );
      setOpenPleats(target);
      playReed(midi, durationSec, 0.11);

      const id = window.setTimeout(() => {
        setActiveMidis((prev) => {
          const next = new Set(prev);
          next.delete(midi);
          return next;
        });
      }, Math.round(durationSec * 820));
      timersRef.current.push(id);
    },
    [playReed]
  );

  const pressBassButton = React.useCallback(
    (btn: BassButton, durationSec = 0.48) => {
      setActiveBass(btn.id);
      btn.midis.forEach((m) => playReed(m, durationSec, 0.06));
      const id = window.setTimeout(() => {
        setActiveBass((curr) => (curr === btn.id ? null : curr));
      }, Math.round(durationSec * 780));
      timersRef.current.push(id);
    },
    [playReed]
  );

  // Optional Web MIDI API hardware keyboard listener
  React.useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !("requestMIDIAccess" in navigator)
    ) {
      return;
    }
    let cancelled = false;
    (
      navigator as unknown as {
        requestMIDIAccess: () => Promise<{
          inputs: Map<
            string,
            {
              name?: string;
              onmidimessage: ((e: { data: Uint8Array }) => void) | null;
            }
          >;
        }>;
      }
    )
      .requestMIDIAccess()
      .then((access) => {
        if (cancelled) return;
        const bind = () => {
          let count = 0;
          access.inputs.forEach((input) => {
            count++;
            input.onmidimessage = (msg) => {
              const [status, note, vel] = msg.data;
              if ((status & 0xf0) === 0x90 && vel > 0) {
                let folded = note;
                while (folded < 60) folded += 12;
                while (folded > 84) folded -= 12;
                pressTrebleKey(folded, 0.45);
              }
            };
          });
          if (count > 0) {
            setMidiStatus(`MIDI IN (${count})`);
          }
        };
        bind();
      })
      .catch(() => {
        // Web MIDI permission declined or unavailable
      });

    return () => {
      cancelled = true;
    };
  }, [pressTrebleKey]);

  const startSong = (song: AccordionSong) => {
    stopPlayback();
    setIsPlaying(true);

    const totalSec = song.totalDuration / speed;
    const startTs = performance.now();
    let cursor = 0;

    const tick = () => {
      const elapsedSec = (performance.now() - startTs) / 1000;
      const pct = Math.min(1, elapsedSec / Math.max(0.01, totalSec));
      setPlaybackPct(pct);

      // Dispatch all events whose timestamp has been reached (scales to any MIDI length)
      while (
        cursor < song.events.length &&
        song.events[cursor].time / speed <= elapsedSec
      ) {
        const ev = song.events[cursor++];
        const durSec = Math.max(0.12, ev.duration / speed);
        pressTrebleKey(ev.midi, durSec + 0.06, ev.bellows);
        if (ev.bass) {
          const btn = BASS_LOOKUP.get(ev.bass);
          if (btn) pressBassButton(btn, durSec + 0.08);
        }
      }

      if (elapsedSec < totalSec + 0.28) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        stopPlayback();
        setOpenPleats(5);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const handleMidiUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseMidiFile(buf, file.name);
      if (parsed.events.length === 0) {
        setMidiStatus("No playable notes found in MIDI");
        return;
      }
      setSongs((prev) => [parsed, ...prev]);
      setSelectedSongId(parsed.id);
      setMidiStatus(`Loaded ${file.name}`);
      startSong(parsed);
    } catch {
      setMidiStatus("Invalid .mid file");
    } finally {
      e.target.value = "";
    }
  };

  const lastPlayedLabel =
    activeMidis.size > 0
      ? Array.from(activeMidis).map(midiToName).join(" + ")
      : activeBass
        ? `BASS ${activeBass}`
        : "READY";

  return (
    <div className="bg-specimen-stage flex flex-col gap-6 rounded-[var(--radius)] border border-border bg-muted/30 p-5 sm:p-8">
      {/* Top Song & MIDI Control Bar */}
      <div className="flex flex-col gap-4 border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Song selector strip */}
          <div className="flex flex-wrap items-center gap-1.5">
            {songs.map((song) => {
              const selected = song.id === selectedSong.id;
              return (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => {
                    setSelectedSongId(song.id);
                    if (isPlaying) startSong(song);
                  }}
                  className={cn(
                    "pressable rounded-[var(--radius)] border px-3 py-1.5 text-left text-xs transition-colors",
                    selected
                      ? "border-foreground bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:border-foreground"
                  )}
                >
                  <span className="font-semibold">{song.title}</span>
                  <span
                    className={cn(
                      "ml-2 font-mono text-[10px]",
                      selected
                        ? "text-primary-foreground/75"
                        : "text-muted-foreground"
                    )}
                  >
                    {song.subtitle}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Transport + Upload .mid */}
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <input
              ref={fileInputRef}
              type="file"
              accept=".mid,.midi"
              onChange={handleMidiUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="pressable rounded-[var(--radius)] border border-border bg-card px-2.5 py-1.5 text-[11px] text-foreground hover:border-foreground"
            >
              LOAD .MID
            </button>

            <button
              type="button"
              onClick={() =>
                isPlaying ? stopPlayback() : startSong(selectedSong)
              }
              className={cn(
                "pressable rounded-[var(--radius)] border px-4 py-1.5 text-[11px] uppercase tracking-wider font-medium",
                isPlaying
                  ? "border-signal bg-signal text-signal-foreground"
                  : "border-foreground bg-primary text-primary-foreground"
              )}
            >
              {isPlaying ? "Stop" : "Play song"}
            </button>
          </div>
        </div>

        {/* Secondary instrument controls: Register voice, Speed, Bellows pump, Mute, Live readout */}
        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-muted-foreground">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span>REED:</span>
              {(["musette", "master", "clarinet"] as RegisterVoice[]).map(
                (v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVoice(v)}
                    className={cn(
                      "border-b px-1 py-0.5 uppercase transition-colors",
                      voice === v
                        ? "border-signal text-foreground"
                        : "border-transparent hover:text-foreground"
                    )}
                  >
                    {v}
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <span>TEMPO:</span>
              {([0.75, 1, 1.25] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={cn(
                    "border-b px-1 py-0.5 tabular-nums transition-colors",
                    speed === s
                      ? "border-signal text-foreground"
                      : "border-transparent hover:text-foreground"
                  )}
                >
                  {s}×
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="border-b border-transparent py-0.5 uppercase hover:text-foreground"
            >
              {muted ? "MUTED" : "AUDIO ON"}
            </button>

            <button
              type="button"
              onClick={() => {
                stopPlayback();
                setOpenPleats((p) => (p >= PLEAT_COUNT ? 1 : PLEAT_COUNT));
              }}
              className="border-b border-transparent py-0.5 uppercase hover:text-foreground"
            >
              {openPleats >= PLEAT_COUNT ? "COMPRESS BELLOWS" : "EXPAND BELLOWS"}
            </button>
          </div>

          <div className="flex items-center gap-3">
            {midiStatus ? (
              <span className="text-signal">{midiStatus}</span>
            ) : null}
            <span className="text-foreground tabular-nums">
              {lastPlayedLabel}
            </span>
            <span className="tabular-nums">
              {openPleats}/{PLEAT_COUNT} PLEATS
            </span>
          </div>
        </div>

        {/* Thin playback progress rail */}
        <div className="h-0.5 w-full overflow-hidden bg-border/60">
          <div
            className="h-full bg-signal transition-[width] duration-75"
            style={{ width: `${Math.round(playbackPct * 100)}%` }}
          />
        </div>
      </div>

      {/* FULL-SCALE PHYSICAL ACCORDION INSTRUMENT */}
      <div className="flex items-center justify-center overflow-x-auto py-3">
        <div className="inline-flex h-[480px] items-stretch select-none">
          {/* LEFT: 24-Button Stradella Bass System */}
          <div className="relative z-20 flex w-[188px] shrink-0 flex-col justify-between rounded-l-[var(--radius)] border border-border bg-card p-4">
            <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
              <span>STRADELLA 24</span>
              <span className="text-signal">BASS</span>
            </div>

            <div className="my-auto flex flex-col gap-2">
              <div className="grid grid-cols-4 gap-1.5 text-center font-mono text-[9px] text-muted-foreground">
                <span>ROOT</span>
                <span>MAJ</span>
                <span>MIN</span>
                <span>7TH</span>
              </div>

              {STRADELLA_MATRIX.map((row, rIdx) => (
                <div
                  key={BASS_ROWS[rIdx].root}
                  className="grid grid-cols-4 gap-1.5"
                >
                  {row.map((btn) => {
                    const active = activeBass === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onPointerDown={() => {
                          stopPlayback();
                          setOpenPleats((p) =>
                            p >= PLEAT_COUNT ? 4 : Math.min(PLEAT_COUNT, p + 2)
                          );
                          pressBassButton(btn);
                        }}
                        aria-label={`Bass ${btn.label}`}
                        className={cn(
                          "pressable flex h-9 items-center justify-center rounded-full border font-mono text-[10px] font-medium",
                          active
                            ? "border-signal bg-signal text-signal-foreground"
                            : "border-border bg-background text-foreground hover:border-foreground"
                        )}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-border pt-2.5 font-mono text-[10px] text-muted-foreground">
              <span>AIR PRESSURE</span>
              <span className="text-signal tabular-nums">
                {Math.round((openPleats / PLEAT_COUNT) * 100)}%
              </span>
            </div>
          </div>

          {/* CENTER: 10-Pleat Breathing Horizontal FoldDrawer Bellows */}
          <div className="flex items-stretch py-3">
            {Array.from({ length: PLEAT_COUNT }).map((_, i) => {
              const pleatOpen = i < openPleats;
              const isEven = i % 2 === 0;
              return (
                <div key={i} className="flex h-full items-stretch">
                  {/* Structural vertical crease rib */}
                  <div className="flex w-1.5 shrink-0 flex-col justify-between border-y border-r border-border bg-muted py-2">
                    <span className="mx-auto h-3 w-0.5 bg-foreground/25" />
                    <span className="mx-auto h-3 w-0.5 bg-foreground/25" />
                  </div>
                  <FoldDrawer
                    orientation="horizontal"
                    origin="left"
                    open={pleatOpen}
                    angle={87}
                    duration={210 + i * 16}
                    perspective={1000}
                    creaseOpacity={0.44}
                    creaseColor={creaseColor}
                    className="h-full"
                    flapClassName={cn(
                      "h-full overflow-hidden border-y border-r border-border",
                      isEven ? "bg-card" : "bg-muted/85"
                    )}
                  >
                    <div className="flex h-full w-7 flex-col items-center justify-between py-4 font-mono text-[9px] text-muted-foreground sm:w-8">
                      <span>{String(i + 1).padStart(2, "0")}</span>
                      <span className="my-3 w-px flex-1 bg-border" />
                      <span className="tabular-nums">
                        {pleatOpen ? "0°" : "87°"}
                      </span>
                    </div>
                  </FoldDrawer>
                </div>
              );
            })}
          </div>

          {/* RIGHT: Authentic 25-Key Vertical Chromatic Piano Accordion Keyboard (C4 - C6) */}
          <div className="relative z-20 flex w-[184px] shrink-0 flex-col rounded-r-[var(--radius)] border border-border bg-card p-3">
            <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-muted-foreground">
              <span>25 KEYS</span>
              <span className="text-signal">C4 – C6</span>
            </div>

            <div className="relative flex flex-1 flex-col">
              {/* 15 White Keys */}
              {WHITE_KEYS.map((midi, idx) => {
                const pressed = activeMidis.has(midi);
                const label = midiToName(midi);
                return (
                  <button
                    key={midi}
                    type="button"
                    onPointerDown={() => {
                      stopPlayback();
                      pressTrebleKey(midi);
                    }}
                    aria-label={`Play ${label}`}
                    className={cn(
                      "pressable flex flex-1 items-center justify-end border-x border-b border-border pr-2.5 font-mono text-[10px] transition-colors",
                      idx === 0 && "border-t rounded-tr-[var(--radius)]",
                      idx === WHITE_KEYS.length - 1 &&
                        "rounded-br-[var(--radius)]",
                      pressed
                        ? "bg-signal text-signal-foreground"
                        : "bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    <span className={cn(midi % 12 === 0 && "font-semibold")}>
                      {label}
                    </span>
                  </button>
                );
              })}

              {/* 10 Black Keys overlaid on the left (bellows-facing) side of the keyboard */}
              {BLACK_KEYS.map(({ midi, seamIndex }) => {
                const pressed = activeMidis.has(midi);
                const label = midiToName(midi);
                const topPct = (seamIndex / WHITE_KEYS.length) * 100;
                return (
                  <button
                    key={midi}
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      stopPlayback();
                      pressTrebleKey(midi);
                    }}
                    aria-label={`Play ${label}`}
                    style={{
                      top: `${topPct}%`,
                      height: `${(100 / WHITE_KEYS.length) * 0.64}%`,
                      transform: "translateY(-50%)",
                    }}
                    className={cn(
                      "absolute left-0 z-10 flex w-[56%] items-center justify-end rounded-r-[2px] border border-border pr-1.5 font-mono text-[8px] transition-colors",
                      pressed
                        ? "border-signal bg-signal text-signal-foreground"
                        : "bg-primary text-primary-foreground/80 hover:opacity-90"
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Footer note */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
        <span>
          25 CHROMATIC KEYS · 24 STRADELLA BASS · DROP OR LOAD ANY .MID FILE
        </span>
        <span>10× HORIZONTAL FOLDDRAWER BELLOWS</span>
      </div>
    </div>
  );
}
