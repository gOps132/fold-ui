import type { AccordionSong } from './midi';

export const COLUMNS = 6;
export const PAD_COUNT = 24;
export const FIRST_NOTE = 60;
export const MAX_MIDI_BYTES = 2 * 1024 * 1024;

export function padIndex(note: number) {
  const offset = note - FIRST_NOTE;
  if (offset >= 0 && offset < PAD_COUNT) return offset;
  return ((offset % 12) + 12) % 12 + (offset > 0 ? 12 : 0);
}

export function ripple(origin: number) {
  const targets = [];
  for (let index = 0; index < PAD_COUNT; index++) {
    const dx = (index % COLUMNS) - (origin % COLUMNS);
    const dy = Math.floor(index / COLUMNS) - Math.floor(origin / COLUMNS);
    const ring = Math.abs(dx) + Math.abs(dy);
    if (ring <= 2) targets.push({ index, ring, dx, dy });
  }
  return targets;
}

/**
 * Choose which tiles a strike may fold. `held` maps a tile to the ring of the
 * fold it is already performing. A direct hit (ring 0) always wins; an echo
 * never replaces a stronger or equal-ring fold in progress. The result is
 * bounded by PAD_COUNT because each tile appears at most once.
 */
export function strikeTiles(origin: number, held: ReadonlyMap<number, number>) {
  return ripple(origin).filter(({ index, ring }) => {
    const current = held.get(index);
    return current === undefined || ring <= current;
  });
}

/**
 * Pull every note that is due by `elapsed` starting at `cursor`. Notes more than
 * `stale` seconds late (for example after tab suspension) are skipped, not replayed.
 */
export function takeDue(notes: readonly { time: number }[], cursor: number, elapsed: number, stale = 0.08) {
  const due: number[] = [];
  let next = cursor;
  while (next < notes.length && notes[next].time <= elapsed) {
    if (notes[next].time >= elapsed - stale) due.push(next);
    next++;
  }
  return { next, due };
}

const BASS_ROOTS: Record<string, number> = { F: 41, C: 48, G: 43, D: 50, A: 45, E: 40 };

/** Convert a built-in song, including its accompaniment chords, to synth notes. */
export function songNotes(song: AccordionSong): SynthNote[] {
  const notes: SynthNote[] = [];
  for (const { midi, time, duration, bass } of song.events) {
    notes.push({ midi, velocity: 94, time, duration });
    if (bass && Object.hasOwn(BASS_ROOTS, bass[0])) {
      const root = BASS_ROOTS[bass[0]] + 12;
      const minor = bass.endsWith('m');
      const seventh = bass.endsWith('7');
      for (const offset of [0, minor ? 3 : 4, seventh ? 10 : 7]) {
        notes.push({ midi: root + offset, velocity: 49, time, duration });
      }
    }
  }
  return notes.sort((a, b) => a.time - b.time);
}

export interface SynthNote {
  midi: number;
  velocity: number;
  time: number;
  duration: number;
}

export function decodeMidi(buffer: ArrayBuffer): SynthNote[] {
  if (buffer.byteLength > MAX_MIDI_BYTES) throw new Error('MIDI files must be 2 MiB or smaller.');
  const data = new DataView(buffer);
  let pos = 0;
  let end = data.byteLength;
  function invalid(): never { throw new Error('Invalid MIDI file.'); }
  function requireBytes(count: number) { if (count > end - pos) invalid(); }
  function byte() { requireBytes(1); return data.getUint8(pos++); }
  function word() { requireBytes(2); const n = data.getUint16(pos); pos += 2; return n; }
  function long() { requireBytes(4); const n = data.getUint32(pos); pos += 4; return n; }
  function vlq() {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const b = byte();
      value = value * 128 + (b & 127);
      if (b < 128) return value;
    }
    return invalid();
  }
  function valueByte() { const b = byte(); return b < 128 ? b : invalid(); }

  if (long() !== 0x4d546864) invalid();
  const headerLength = long();
  if (headerLength < 6) invalid();
  requireBytes(headerLength);
  const headerEnd = pos + headerLength;
  const format = word();
  const tracks = word();
  const ppq = word();
  if (format > 1 || ppq > 0x7fff) throw new Error('Use a format 0 or 1 MIDI file with PPQ timing.');
  if (!tracks || !ppq || (format === 0 && tracks !== 1)) invalid();
  pos = headerEnd;

  const tempos = [{ tick: 0, us: 500000, time: 0 }];
  const raw: { midi: number; velocity: number; start: number; stop: number }[] = [];
  for (let track = 0; track < tracks; track++) {
    let chunk = long();
    let length = long();
    // Skip unknown chunk types between tracks, as the SMF spec requires.
    while (chunk !== 0x4d54726b) {
      requireBytes(length);
      pos += length;
      chunk = long();
      length = long();
    }
    requireBytes(length);
    end = pos + length;
    let tick = 0;
    let running = 0;
    let finished = false;
    const active = new Map<number, { notes: { start: number; velocity: number }[]; head: number }>();
    while (pos < end) {
      tick += vlq();
      let status = byte();
      if (status < 128) { if (!running) invalid(); pos--; status = running; }
      else running = status < 240 ? status : 0;
      const type = status >> 4;
      const channel = status & 15;
      if (status === 255) {
        const meta = byte();
        const size = vlq();
        requireBytes(size);
        if (meta === 47) {
          finished = true;
          pos = end;
          break;
        }
        if (meta === 81) {
          if (size !== 3) invalid();
          const us = data.getUint8(pos) * 65536 + data.getUint16(pos + 1);
          if (!us) invalid();
          tempos.push({ tick, us, time: 0 });
        }
        pos += size;
      } else if (status === 240 || status === 247) {
        const size = vlq();
        requireBytes(size);
        pos += size;
      } else if (type >= 8 && type <= 14) {
        const midi = valueByte();
        const velocity = type === 12 || type === 13 ? 0 : valueByte();
        if (channel === 9 || (type !== 8 && type !== 9)) continue;
        const key = channel * 128 + midi;
        const pending = active.get(key);
        if (type === 9 && velocity) {
          if (pending) pending.notes.push({ start: tick, velocity });
          else active.set(key, { notes: [{ start: tick, velocity }], head: 0 });
        } else if (pending) {
          const note = pending.notes[pending.head++];
          raw.push({ ...note, midi, stop: Math.max(note.start + 1, tick) });
          if (pending.head === pending.notes.length) active.delete(key);
        }
      } else invalid();
    }
    if (!finished) invalid();
    // A note never released ends with its track.
    for (const [key, { notes, head }] of active) {
      for (let i = head; i < notes.length; i++) {
        raw.push({ ...notes[i], midi: key % 128, stop: Math.max(notes[i].start + 1, tick) });
      }
    }
    end = data.byteLength;
  }

  tempos.sort((a, b) => a.tick - b.tick);
  const seconds = (ticks: number, us: number) => ticks * us / (ppq * 1e6);
  for (let i = 1; i < tempos.length; i++) {
    const prev = tempos[i - 1];
    tempos[i].time = prev.time + seconds(tempos[i].tick - prev.tick, prev.us);
  }
  function at(tick: number) {
    let low = 0, high = tempos.length;
    while (low + 1 < high) {
      const mid = (low + high) >>> 1;
      if (tempos[mid].tick <= tick) low = mid;
      else high = mid;
    }
    const tempo = tempos[low];
    return tempo.time + seconds(tick - tempo.tick, tempo.us);
  }
  return raw.sort((a, b) => a.start - b.start).map(({ midi, velocity, start, stop }) => {
    const time = at(start);
    return { midi, velocity, time, duration: at(stop) - time };
  });
}
