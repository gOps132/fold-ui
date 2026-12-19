import assert from 'node:assert/strict';
import { test } from 'node:test';

const synth = await import('../lib/fold-synth.ts').catch((error) => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  return {};
});

const chunk = (tag, bytes) => [...Buffer.from(tag), 0, 0, bytes.length >> 8, bytes.length & 255, ...bytes];
const midi = (...tracks) => Uint8Array.from([
  ...chunk('MThd', [0, tracks.length > 1 ? 1 : 0, 0, tracks.length, 0, 96]),
  ...tracks.flatMap((track) => chunk('MTrk', [...track, 0, 255, 47, 0])),
]).buffer;

test('visual mapping keeps pitch class at either end of the grid', () => {
  assert.equal(synth.padIndex?.(35), 11);
  assert.equal(synth.padIndex?.(96), 12);
  assert.equal(synth.padIndex?.(60), 0);
});

test('corner ripples never wrap around a row', () => {
  assert.deepEqual(synth.ripple?.(5)?.map(({ index, ring }) => [index, ring]), [
    [3, 2], [4, 1], [5, 0], [10, 2], [11, 1], [17, 2],
  ]);
});

test('MIDI honors cross-track tempo changes, pitches, velocity and running status', () => {
  const score = midi([96, 255, 81, 3, 15, 66, 64], [
    0, 144, 36, 100, 0, 84, 64, 96, 36, 0, 96, 84, 0,
  ]);
  assert.deepEqual(synth.decodeMidi?.(score), [
    { midi: 36, velocity: 100, time: 0, duration: 0.5 },
    { midi: 84, velocity: 64, time: 0, duration: 1.5 },
  ]);
});

test('truncated tracks are rejected', () => {
  assert.throws(() => synth.decodeMidi?.(midi([0, 144, 60, 1]).slice(0, -1)), /Invalid MIDI/);
});

test('overlapping instances of one pitch retain both note starts', () => {
  assert.deepEqual(synth.decodeMidi?.(midi([0, 144, 60, 80, 24, 60, 100, 24, 60, 0, 24, 60, 0])), [
    { midi: 60, velocity: 80, time: 0, duration: 0.25 },
    { midi: 60, velocity: 100, time: 0.125, duration: 0.25 },
  ]);
});

test('format 1 multitrack chords keep every simultaneous pitch and velocity', () => {
  const upper = [0, 144, 72, 90, 0, 148, 76, 70, 48, 128, 72, 0, 0, 132, 76, 0];
  const lower = [0, 145, 48, 110, 48, 129, 48, 0];
  const notes = synth.decodeMidi?.(midi(upper, lower));
  assert.deepEqual(notes.map(({ midi: m, velocity, time, duration }) => [m, velocity, time, duration]), [
    [72, 90, 0, 0.25],
    [76, 70, 0, 0.25],
    [48, 110, 0, 0.25],
  ]);
});

test('tempo changes mid-track stretch only the notes after them', () => {
  // 96 PPQ: quarter at 120 BPM (0.5s), then 60 BPM (1s per quarter).
  const notes = synth.decodeMidi?.(midi([
    0, 144, 60, 64, 96, 128, 60, 0,
    0, 255, 81, 3, 15, 66, 64,
    0, 144, 62, 64, 96, 128, 62, 0,
  ]));
  assert.deepEqual(notes, [
    { midi: 60, velocity: 64, time: 0, duration: 0.5 },
    { midi: 62, velocity: 64, time: 0.5, duration: 1 },
  ]);
});

test('pitches outside the grid keep their audio pitch', () => {
  const notes = synth.decodeMidi?.(midi([0, 144, 21, 64, 8, 128, 21, 0, 0, 144, 108, 64, 8, 128, 108, 0]));
  assert.deepEqual(notes.map((note) => note.midi), [21, 108]);
  assert.deepEqual(notes.map((note) => synth.padIndex(note.midi)), [9, 12]);
});

test('every pitch maps to a pad with its own pitch class', () => {
  for (let pitch = 0; pitch < 128; pitch++) {
    const pad = synth.padIndex(pitch);
    assert.ok(pad >= 0 && pad < synth.PAD_COUNT);
    assert.equal((synth.FIRST_NOTE + pad) % 12, pitch % 12);
  }
  for (let pad = 0; pad < synth.PAD_COUNT; pad++) assert.equal(synth.padIndex(synth.FIRST_NOTE + pad), pad);
});

test('the percussion channel is skipped and silent files decode to no notes', () => {
  assert.deepEqual(synth.decodeMidi?.(midi([0, 153, 36, 100, 24, 137, 36, 0])), []);
  assert.deepEqual(synth.decodeMidi?.(midi([])), []);
});

test('unreleased notes end with their track', () => {
  const notes = synth.decodeMidi?.(midi([0, 144, 60, 64, 96, 176, 7, 100]));
  assert.deepEqual(notes, [{ midi: 60, velocity: 64, time: 0, duration: 0.5 }]);
});

test('unknown chunks between tracks are ignored', () => {
  const header = chunk('MThd', [0, 0, 0, 1, 0, 96]);
  const bytes = Uint8Array.from([...header, ...chunk('XFIH', [1, 2, 3]), ...chunk('MTrk', [0, 144, 60, 64, 48, 128, 60, 0, 0, 255, 47, 0])]);
  assert.equal(synth.decodeMidi?.(bytes.buffer).length, 1);
});

test('malformed, unsupported and oversized files are rejected with a clear message', () => {
  const good = new Uint8Array(midi([0, 144, 60, 64, 24, 128, 60, 0]));
  const withHeader = (...bytes) => { const copy = good.slice(); copy.set(bytes, 8); return copy.buffer; };
  assert.throws(() => synth.decodeMidi(new ArrayBuffer(0)), /Invalid MIDI/);
  assert.throws(() => synth.decodeMidi(Uint8Array.from([...Buffer.from('RIFF'), 0, 0, 0, 6]).buffer), /Invalid MIDI/);
  assert.throws(() => synth.decodeMidi(good.slice(0, 10).buffer), /Invalid MIDI/);
  assert.throws(() => synth.decodeMidi(good.slice(0, 22).buffer), /Invalid MIDI/);
  assert.throws(() => synth.decodeMidi(withHeader(0, 2, 0, 1, 0, 96)), /format 0 or 1/);
  assert.throws(() => synth.decodeMidi(withHeader(0, 0, 0, 1, 0xe7, 0x28)), /PPQ/);
  assert.throws(() => synth.decodeMidi(withHeader(0, 0, 0, 1, 0, 0)), /Invalid MIDI/);
  assert.throws(() => synth.decodeMidi(new ArrayBuffer(synth.MAX_MIDI_BYTES + 1)), /2 MiB/);
  assert.throws(() => synth.decodeMidi(midi([0, 144, 200, 64])), /Invalid MIDI/);
  assert.throws(() => synth.decodeMidi(midi([0, 0x90, 60])), /Invalid MIDI/);
  assert.throws(() => synth.decodeMidi(midi([0x80, 0x80, 0x80, 0x80, 0x00, 144, 60, 64])), /Invalid MIDI/);
});

test('ripples stay on the grid from every pad and never exceed the tile count', () => {
  for (let origin = 0; origin < synth.PAD_COUNT; origin++) {
    const targets = synth.ripple(origin);
    const ox = origin % synth.COLUMNS;
    const oy = Math.floor(origin / synth.COLUMNS);
    assert.ok(targets.length <= synth.PAD_COUNT);
    assert.equal(new Set(targets.map(({ index }) => index)).size, targets.length);
    for (const { index, ring } of targets) {
      assert.ok(index >= 0 && index < synth.PAD_COUNT);
      assert.equal(ring, Math.abs((index % synth.COLUMNS) - ox) + Math.abs(Math.floor(index / synth.COLUMNS) - oy));
      assert.ok(ring <= 2);
    }
    assert.equal(targets.find(({ ring }) => ring === 0).index, origin);
  }
});

test('overlapping triggers: direct hits beat echoes and echoes never displace stronger folds', () => {
  const held = new Map();
  const apply = (origin) => {
    const targets = synth.strikeTiles(origin, held);
    for (const { index, ring } of targets) held.set(index, ring);
    return targets;
  };
  apply(7);
  assert.equal(held.get(7), 0);
  const second = apply(8);
  assert.ok(!second.some(({ index }) => index === 7 && index !== 8), 'echo cannot replace a direct hit');
  assert.ok(second.some(({ index, ring }) => index === 8 && ring === 0));
  assert.equal(held.get(7), 0);
  apply(7);
  assert.equal(held.get(7), 0, 'a repeated direct hit may refold its own tile');
  for (let i = 0; i < 200; i++) apply(i % synth.PAD_COUNT);
  assert.ok(held.size <= synth.PAD_COUNT);
});

test('stale notes after a suspended clock are skipped, not replayed', () => {
  const notes = Array.from({ length: 1000 }, (_, i) => ({ time: i * 0.01 }));
  const resumed = synth.takeDue(notes, 0, 9.995);
  assert.equal(resumed.next, 1000);
  assert.ok(resumed.due.length <= 9);
  assert.deepEqual(synth.takeDue(notes, 3, 0.0301), { next: 4, due: [3] });
});

test('built-in songs keep their accompaniment as extra chord voices', () => {
  const song = { id: 's', title: 's', subtitle: '', bpm: 120, totalDuration: 1, events: [
    { time: 0, duration: 1, midi: 76, bass: 'Em' },
    { time: 1, duration: 1, midi: 71, bass: 'E7' },
    { time: 2, duration: 1, midi: 70 },
  ] };
  assert.deepEqual(synth.songNotes(song).map(({ midi: m, velocity }) => [m, velocity]), [
    [76, 94], [52, 49], [55, 49], [59, 49], [71, 94], [52, 49], [56, 49], [62, 49], [70, 94],
  ]);
});
