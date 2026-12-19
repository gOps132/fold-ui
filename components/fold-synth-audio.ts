import { midiToFreq } from '@/lib/midi';
import type { SynthNote } from '@/lib/fold-synth';

export const VOICES = ['Musette', 'Clarinet', 'Master'] as const;
export type Voice = (typeof VOICES)[number];

export const MAX_VOICES = 32;

// Same recipes as the accordion demo: low-pass cutoff plus oscillator layers [type, frequency ratio].
const RECIPES: Record<Voice, { cutoff: number; layers: [OscillatorType, number][] }> = {
  Musette: { cutoff: 1550, layers: [['sawtooth', 1], ['triangle', 1.0038], ['triangle', 0.9965]] },
  Clarinet: { cutoff: 1100, layers: [['triangle', 1]] },
  Master: { cutoff: 2100, layers: [['sawtooth', 1], ['triangle', 0.5], ['triangle', 1.003]] },
};

interface ActiveVoice {
  playback: boolean;
  stop: () => void;
}

/** A polyphonic Web Audio synth shared by live pads, built-in pieces and MIDI files. */
export function createSynth() {
  const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const context = new Context();
  const output = context.createGain();
  const limiter = context.createDynamicsCompressor();
  output.connect(limiter).connect(context.destination);
  const active = new Set<ActiveVoice>();

  function play(note: SynthNote, when: number, voice: Voice, playback: boolean) {
    if (active.size >= MAX_VOICES) {
      // Prefer stealing the oldest playback voice; never let playback steal a live note.
      const oldest = [...active].find((entry) => entry.playback) ?? (playback ? undefined : active.values().next().value);
      if (!oldest) return;
      oldest.stop();
    }
    const { cutoff, layers } = RECIPES[voice];
    const start = Math.max(context.currentTime, when);
    const duration = Math.max(0.02, note.duration);
    const end = start + duration + 0.09;
    const envelope = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    filter.connect(envelope).connect(output);
    const level = 0.15 * Math.pow(Math.max(1, note.velocity) / 127, 1.5);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(level, start + Math.min(0.035, duration / 2));
    envelope.gain.exponentialRampToValueAtTime(level * 0.54, start + duration);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    const mix = context.createGain();
    mix.gain.value = 1 / layers.length;
    mix.connect(filter);
    const oscillators = layers.map(([type, ratio]) => {
      const oscillator = context.createOscillator();
      oscillator.type = type;
      oscillator.frequency.value = midiToFreq(note.midi) * ratio;
      oscillator.connect(mix);
      oscillator.start(start);
      oscillator.stop(end);
      return oscillator;
    });
    function release() {
      active.delete(entry);
      mix.disconnect();
      filter.disconnect();
      envelope.disconnect();
    }
    const entry: ActiveVoice = {
      playback,
      stop() {
        release();
        for (const oscillator of oscillators) {
          try { oscillator.stop(); } catch { /* already ended */ }
        }
      },
    };
    active.add(entry);
    oscillators[0].onended = release;
  }

  return {
    context,
    play,
    mute(muted: boolean) { output.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.01); },
    /** Silence queued and sounding playback notes; live notes keep ringing. */
    stopPlayback() { for (const entry of [...active]) if (entry.playback) entry.stop(); },
    get voices() { return active.size; },
    close() {
      for (const entry of [...active]) entry.stop();
      void context.close().catch(() => {});
    },
  };
}

export type Synth = ReturnType<typeof createSynth>;
