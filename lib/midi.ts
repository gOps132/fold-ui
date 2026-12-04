export interface MidiNoteEvent {
  /** Start time in seconds */
  time: number;
  /** Duration in seconds */
  duration: number;
  /** MIDI note number (60 = C4, 84 = C6) */
  midi: number;
  /** Optional Stradella bass button label (e.g. "Am", "E7", "C") */
  bass?: string;
  /** Target number of open bellows pleats (1..10) */
  bellows?: number;
}

export interface AccordionSong {
  id: string;
  title: string;
  subtitle: string;
  bpm: number;
  events: MidiNoteEvent[];
  totalDuration: number;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const;

export function midiToName(midi: number): string {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

type BeatStep = [
  beat: number,
  durBeats: number,
  midi: number,
  bass?: string,
  bellows?: number,
];

function buildSong(
  id: string,
  title: string,
  subtitle: string,
  bpm: number,
  steps: BeatStep[]
): AccordionSong {
  const secPerBeat = 60 / bpm;
  const events: MidiNoteEvent[] = steps.map(
    ([beat, dur, midi, bass, bellows]) => ({
      time: beat * secPerBeat,
      duration: dur * secPerBeat,
      midi,
      bass,
      bellows,
    })
  );
  const totalDuration = events.reduce(
    (max, e) => Math.max(max, e.time + e.duration),
    0
  );
  return { id, title, subtitle, bpm, events, totalDuration };
}

export const BUILTIN_SONGS: AccordionSong[] = [
  // 1. French Musette Waltz (inspired by Montmartre / Amelie style waltz in Em)
  buildSong("valse-paris", "Valse de Montmartre", "3/4 Musette · Em", 132, [
    // Bar 1-2: Em
    [0, 1.5, 76, "Em", 6],
    [1.5, 0.5, 79, undefined, 7],
    [2, 1, 83, "Em", 8],
    [3, 1.5, 79, "E", 7],
    [4.5, 0.5, 76, undefined, 6],
    [5, 1, 71, "Em", 5],
    // Bar 3-4: Am
    [6, 1.5, 72, "Am", 7],
    [7.5, 0.5, 76, undefined, 8],
    [8, 1, 81, "Am", 9],
    [9, 1.5, 79, "A", 8],
    [10.5, 0.5, 76, undefined, 6],
    [11, 1, 72, "Am", 5],
    // Bar 5-6: D -> G
    [12, 1, 74, "D", 7],
    [13, 1, 78, "D", 8],
    [14, 1, 81, "D", 9],
    [15, 1.5, 79, "G", 7],
    [16.5, 0.5, 76, undefined, 6],
    [17, 1, 74, "G", 5],
    // Bar 7-8: E7 -> Em resolution
    [18, 1, 75, "E7", 8],
    [19, 1, 78, "E7", 9],
    [20, 1, 83, "E7", 10],
    [21, 3, 76, "Em", 4],
  ]),

  // 2. Korobeiniki (Russian folk / Tetris accordion classic in Am)
  buildSong("korobeiniki", "Korobeiniki", "4/4 Folk · Am", 142, [
    [0, 1, 76, "Am", 8],
    [1, 0.5, 71, undefined, 6],
    [1.5, 0.5, 72, undefined, 7],
    [2, 1, 74, "E7", 8],
    [3, 0.5, 72, undefined, 6],
    [3.5, 0.5, 71, undefined, 5],
    [4, 1, 69, "Am", 4],
    [5, 0.5, 69, undefined, 5],
    [5.5, 0.5, 72, undefined, 7],
    [6, 1, 76, "Am", 9],
    [7, 0.5, 74, undefined, 7],
    [7.5, 0.5, 72, undefined, 6],
    [8, 1.5, 71, "E7", 5],
    [9.5, 0.5, 72, undefined, 6],
    [10, 1, 74, "E7", 8],
    [11, 1, 76, "E7", 9],
    [12, 1, 72, "Am", 7],
    [13, 1, 69, "Am", 5],
    [14, 2, 69, "Am", 3],
    // Part B
    [16.5, 1, 74, "Dm", 8],
    [17.5, 0.5, 77, undefined, 9],
    [18, 1, 81, "Dm", 10],
    [19, 0.5, 79, undefined, 8],
    [19.5, 0.5, 77, undefined, 7],
    [20, 1.5, 76, "C", 8],
    [21.5, 0.5, 72, undefined, 6],
    [22, 1, 76, "C", 8],
    [23, 0.5, 74, undefined, 7],
    [23.5, 0.5, 72, undefined, 6],
    [24, 1, 71, "E7", 7],
    [25, 0.5, 71, undefined, 6],
    [25.5, 0.5, 72, undefined, 7],
    [26, 1, 74, "E7", 8],
    [27, 1, 76, "E7", 9],
    [28, 1, 72, "Am", 7],
    [29, 1, 69, "Am", 5],
    [30, 2, 69, "Am", 3],
  ]),

  // 3. Tarantella Napoletana (6/8 brisk Italian dance in Am)
  buildSong("tarantella", "Tarantella Napoletana", "6/8 Dance · Am", 168, [
    [0, 0.5, 69, "Am", 5],
    [0.5, 0.5, 72, undefined, 7],
    [1, 0.5, 76, "Am", 9],
    [1.5, 0.5, 74, undefined, 7],
    [2, 0.5, 72, "Am", 6],
    [2.5, 0.5, 71, undefined, 5],
    [3, 0.5, 69, "Am", 4],
    [3.5, 0.5, 72, undefined, 6],
    [4, 0.5, 76, "Am", 8],
    [4.5, 0.5, 74, undefined, 7],
    [5, 0.5, 72, "Am", 6],
    [5.5, 0.5, 71, undefined, 5],
    [6, 0.5, 68, "E7", 7],
    [6.5, 0.5, 71, undefined, 8],
    [7, 0.5, 74, "E7", 9],
    [7.5, 0.5, 76, undefined, 10],
    [8, 0.5, 74, "E7", 8],
    [8.5, 0.5, 71, undefined, 6],
    [9, 1, 69, "Am", 5],
    [10, 0.5, 76, "Am", 9],
    [10.5, 0.5, 77, undefined, 9],
    [11, 0.5, 76, "Dm", 8],
    [11.5, 0.5, 74, undefined, 7],
    [12, 0.5, 72, "C", 6],
    [12.5, 0.5, 74, undefined, 7],
    [13, 0.5, 76, "C", 8],
    [13.5, 0.5, 72, undefined, 6],
    [14, 0.5, 71, "E7", 7],
    [14.5, 0.5, 72, undefined, 8],
    [15, 0.5, 74, "E7", 9],
    [15.5, 0.5, 71, undefined, 7],
    [16, 2, 69, "Am", 4],
  ]),

  // 4. Bella Ciao (Italian Folk Anthem in Am)
  buildSong("bella-ciao", "Bella Ciao", "4/4 Folk · Am", 128, [
    [0, 0.5, 64, "Am", 4],
    [0.5, 0.5, 69, undefined, 6],
    [1, 0.5, 71, undefined, 7],
    [1.5, 0.5, 72, undefined, 8],
    [2, 1.5, 69, "Am", 6],
    [3.5, 0.5, 64, undefined, 4],
    [4, 0.5, 69, "Am", 6],
    [4.5, 0.5, 71, undefined, 7],
    [5, 0.5, 72, undefined, 8],
    [5.5, 1.5, 69, "Am", 6],
    [7, 0.5, 64, undefined, 4],
    [7.5, 0.5, 69, "Am", 6],
    [8, 0.5, 71, undefined, 7],
    [8.5, 1, 72, "Am", 8],
    [9.5, 0.5, 71, undefined, 7],
    [10, 0.5, 69, undefined, 6],
    [10.5, 1, 72, "Am", 8],
    [11.5, 0.5, 71, undefined, 7],
    [12, 0.5, 69, undefined, 6],
    [12.5, 1, 76, "E7", 9],
    [13.5, 1, 76, "E7", 10],
    [14.5, 1, 76, "Dm", 9],
    [15.5, 0.5, 74, undefined, 8],
    [16, 0.5, 76, undefined, 9],
    [16.5, 0.5, 77, undefined, 10],
    [17, 1.5, 77, "Dm", 9],
    [18.5, 0.5, 77, undefined, 8],
    [19, 0.5, 76, "Am", 7],
    [19.5, 0.5, 74, undefined, 6],
    [20, 0.5, 77, undefined, 8],
    [20.5, 1.5, 76, "Am", 7],
    [22, 0.5, 74, "E7", 6],
    [22.5, 0.5, 72, undefined, 5],
    [23, 1, 71, "E7", 6],
    [24, 1, 76, "E7", 8],
    [25, 1, 71, "E7", 6],
    [26, 2, 69, "Am", 3],
  ]),

  // 5. Vivaldi: Concerto for 4 Violins (RV 580, Op. 3 No. 10 — Allegro, transposed Bm -> Am for Stradella accordion)
  buildSong(
    "vivaldi-rv580",
    "Concerto for 4 Violins",
    "Vivaldi RV 580 · Am",
    136,
    [
      // Opening tutti: driving Baroque arpeggio in Am
      [0, 0.5, 69, "Am", 5],
      [0.5, 0.5, 72, undefined, 6],
      [1, 0.5, 76, "Am", 8],
      [1.5, 0.5, 81, undefined, 9],
      [2, 0.5, 76, "Am", 8],
      [2.5, 0.5, 72, undefined, 6],
      [3, 0.5, 76, "Am", 8],
      [3.5, 0.5, 81, undefined, 10],
      // Dominant E7 answer
      [4, 0.5, 68, "E7", 6],
      [4.5, 0.5, 71, undefined, 7],
      [5, 0.5, 76, "E7", 8],
      [5.5, 0.5, 80, undefined, 10],
      [6, 0.5, 76, "E7", 8],
      [6.5, 0.5, 71, undefined, 6],
      [7, 0.5, 76, "E7", 8],
      [7.5, 0.5, 80, undefined, 9],
      // Bar 3: Am -> Dm cascade
      [8, 0.5, 81, "Am", 10],
      [8.5, 0.5, 76, undefined, 8],
      [9, 0.5, 72, "Am", 7],
      [9.5, 0.5, 76, undefined, 8],
      [10, 0.5, 77, "Dm", 9],
      [10.5, 0.5, 74, undefined, 7],
      [11, 0.5, 69, "Dm", 5],
      [11.5, 0.5, 74, undefined, 7],
      // Bar 4: Circle-of-fifths 4-violin solo handoff (G -> C)
      [12, 0.5, 79, "G", 9],
      [12.5, 0.5, 74, undefined, 7],
      [13, 0.5, 71, "G", 6],
      [13.5, 0.5, 74, undefined, 7],
      [14, 0.5, 76, "C", 8],
      [14.5, 0.5, 72, undefined, 6],
      [15, 0.5, 67, "C", 5],
      [15.5, 0.5, 72, undefined, 6],
      // Bar 5: F -> Dm -> E7 climb
      [16, 0.5, 77, "F", 8],
      [16.5, 0.5, 72, undefined, 6],
      [17, 0.5, 69, "F", 5],
      [17.5, 0.5, 72, undefined, 6],
      [18, 0.5, 74, "Dm", 7],
      [18.5, 0.5, 77, undefined, 8],
      [19, 0.5, 81, "Dm", 9],
      [19.5, 0.5, 77, undefined, 8],
      // Bar 6: Virtuosic 4-violin trill & cadence into Am
      [20, 0.5, 76, "E7", 9],
      [20.5, 0.5, 80, undefined, 10],
      [21, 0.5, 83, "E7", 10],
      [21.5, 0.5, 80, undefined, 9],
      [22, 0.5, 81, "Am", 9],
      [22.5, 0.5, 76, undefined, 7],
      [23, 0.5, 72, "E7", 6],
      [23.5, 0.5, 71, undefined, 5],
      [24, 2, 69, "Am", 3],
    ]
  ),
];

/**
 * Zero-dependency Standard MIDI File (.mid, Format 0 & 1) binary parser.
 * Extracts Note On/Off events and tempo changes into playable AccordionSong events.
 */
export function parseMidiFile(
  buffer: ArrayBuffer,
  filename: string
): AccordionSong {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let pos = 0;

  const readStr = (len: number) => {
    let out = "";
    for (let i = 0; i < len && pos + i < bytes.length; i++) {
      out += String.fromCharCode(bytes[pos + i]);
    }
    pos += len;
    return out;
  };

  const readUint32 = () => {
    const val = view.getUint32(pos, false);
    pos += 4;
    return val;
  };

  const readUint16 = () => {
    const val = view.getUint16(pos, false);
    pos += 2;
    return val;
  };

  const readVarLen = () => {
    let value = 0;
    while (pos < bytes.length) {
      const b = bytes[pos++];
      value = (value << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return value;
  };

  if (readStr(4) !== "MThd") {
    throw new Error("Invalid MIDI header (expected MThd)");
  }

  const headerLen = readUint32();
  const headerEnd = pos + headerLen;
  readUint16(); // format
  const trackCount = readUint16();
  const division = readUint16();
  const ticksPerBeat = division & 0x8000 ? 480 : division || 480;
  pos = headerEnd;

  let tempoUsPerBeat = 500000; // default 120 BPM
  interface RawNote {
    startTick: number;
    endTick: number;
    midi: number;
  }
  const rawNotes: RawNote[] = [];

  for (let t = 0; t < trackCount && pos < bytes.length; t++) {
    const chunkId = readStr(4);
    const chunkLen = readUint32();
    const trackEnd = Math.min(bytes.length, pos + chunkLen);

    if (chunkId !== "MTrk") {
      pos = trackEnd;
      continue;
    }

    let tick = 0;
    let runningStatus = 0;
    const activeNotes = new Map<string, number>();

    while (pos < trackEnd) {
      tick += readVarLen();
      if (pos >= trackEnd) break;

      let status = bytes[pos];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) runningStatus = status;
      }

      const type = status & 0xf0;
      const channel = status & 0x0f;

      if (type === 0x90 || type === 0x80) {
        const note = bytes[pos++];
        const velocity = bytes[pos++];
        const key = `${channel}:${note}`;

        if (type === 0x90 && velocity > 0) {
          activeNotes.set(key, tick);
        } else {
          const startTick = activeNotes.get(key);
          if (startTick !== undefined) {
            activeNotes.delete(key);
            if (channel !== 9) {
              // Skip percussion channel 10
              rawNotes.push({
                startTick,
                endTick: Math.max(startTick + 1, tick),
                midi: note,
              });
            }
          }
        }
      } else if (type === 0xa0 || type === 0xb0 || type === 0xe0) {
        pos += 2;
      } else if (type === 0xc0 || type === 0xd0) {
        pos += 1;
      } else if (status === 0xff) {
        const metaType = bytes[pos++];
        const len = readVarLen();
        if (metaType === 0x51 && len === 3 && pos + 3 <= trackEnd) {
          tempoUsPerBeat =
            (bytes[pos] << 16) | (bytes[pos + 1] << 8) | bytes[pos + 2];
        }
        pos += len;
      } else if (status === 0xf0 || status === 0xf7) {
        const len = readVarLen();
        pos += len;
      } else {
        break;
      }
    }

    pos = trackEnd;
  }

  const secPerTick = tempoUsPerBeat / 1_000_000 / ticksPerBeat;
  const bpm = Math.round(60_000_000 / tempoUsPerBeat);

  // Fold notes into playable accordion range (C4..C6 = 60..84) and cap to first 160 notes
  const events: MidiNoteEvent[] = rawNotes
    .sort((a, b) => a.startTick - b.startTick)
    .slice(0, 180)
    .map((n, idx) => {
      let m = n.midi;
      while (m < 60) m += 12;
      while (m > 84) m -= 12;
      const bellows = Math.min(10, Math.max(2, Math.round(((m - 60) / 24) * 8) + 2));
      return {
        time: n.startTick * secPerTick,
        duration: Math.max(0.14, Math.min(2.2, (n.endTick - n.startTick) * secPerTick)),
        midi: m,
        bellows: idx % 2 === 0 ? bellows : Math.max(2, bellows - 1),
      };
    });

  const totalDuration = events.reduce(
    (max, e) => Math.max(max, e.time + e.duration),
    0
  );

  return {
    id: `midi-${Date.now()}`,
    title: filename.replace(/\.(mid|midi)$/i, ""),
    subtitle: `MIDI · ${bpm} BPM · ${events.length} notes`,
    bpm,
    events,
    totalDuration,
  };
}
