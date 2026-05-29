// ============================================================================
// Synthesized SFX via the Web Audio API. No asset files — every sound is
// generated procedurally, so the game stays fully offline (PRD §7) and ships
// zero binary weight. Lazily creates the AudioContext on first user gesture
// (browsers block audio before interaction). Mute state persists.
// ============================================================================

export type Sfx =
  | 'click'
  | 'strike'
  | 'grappleHit'
  | 'grappleMiss'
  | 'finisher'
  | 'win'
  | 'loss'
  | 'bell'
  | 'crowdPop'
  | 'heat'
  | 'transition'
  | 'pageTurn';

const MUTE_KEY = 'apex_muted_v1';

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let muted = readMutedPref();

function readMutedPref(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.5;
    masterGain.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function toggleMuted(): boolean {
  setMuted(!muted);
  return muted;
}

/** Call once on the first user interaction to unlock audio in the browser.
 *  iOS Safari is stricter: we must resume on every gesture until state is 'running'.
 */
export function unlockAudio(): void {
  const c = ensureContext();
  if (c && c.state === 'suspended') void c.resume();
}

// --- Low-level voices ------------------------------------------------------

interface ToneOpts {
  freq: number;
  type?: OscillatorType;
  dur: number;
  gain?: number;
  attack?: number;
  /** Slide to this frequency over the duration (for impacts / stingers). */
  glideTo?: number;
  delay?: number;
}

function tone(c: AudioContext, dest: AudioNode, o: ToneOpts) {
  const osc = c.createOscillator();
  const g = c.createGain();
  const start = c.currentTime + (o.delay ?? 0);
  const peak = o.gain ?? 0.3;
  const attack = o.attack ?? 0.005;

  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, start);
  if (o.glideTo != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.glideTo), start + o.dur);
  }

  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + o.dur);

  osc.connect(g);
  g.connect(dest);
  osc.start(start);
  osc.stop(start + o.dur + 0.02);
}

function noiseBurst(c: AudioContext, dest: AudioNode, dur: number, gain = 0.3, delay = 0) {
  const frames = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, frames, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < frames; i++) {
    // fade out for a "smack" envelope
    data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  g.gain.value = gain;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1800;
  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  const start = c.currentTime + delay;
  src.start(start);
  src.stop(start + dur + 0.02);
}

// --- Music sequencer (entrance themes) -------------------------------------

export interface SeqStep {
  /** Frequency in Hz; 0 = a rest. */
  freq: number;
  /** Beats this step lasts. */
  beats?: number;
}

export interface ThemeOptions {
  wave?: OscillatorType;
  beat?: number; // seconds per beat
  gain?: number;
  bass?: boolean; // double the melody an octave down
  loop?: boolean;
}

/**
 * Play a melodic sequence (used for walk-out themes). Returns a stop()
 * function. Honors mute and degrades to a no-op when audio is unavailable.
 */
export function playSequence(steps: SeqStep[], opts: ThemeOptions = {}): () => void {
  if (muted) return () => {};
  const c = ensureContext();
  if (!c || !masterGain) return () => {};

  const beat = opts.beat ?? 0.22;
  const wave = opts.wave ?? 'square';
  const gain = opts.gain ?? 0.22;
  const out = masterGain;

  let stopped = false;
  const oscillators: OscillatorNode[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  const schedule = (startAt: number): number => {
    let t = startAt;
    for (const step of steps) {
      const dur = (step.beats ?? 1) * beat;
      if (step.freq > 0) {
        voice(step.freq, t, dur, gain);
        if (opts.bass) voice(step.freq / 2, t, dur, gain * 0.5, 'triangle');
      }
      t += dur;
    }
    return t - startAt; // total duration
  };

  const voice = (freq: number, at: number, dur: number, g: number, w: OscillatorType = wave) => {
    const osc = c.createOscillator();
    const env = c.createGain();
    osc.type = w;
    osc.frequency.setValueAtTime(freq, at);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(g, at + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur * 0.95);
    osc.connect(env);
    env.connect(out);
    osc.start(at);
    osc.stop(at + dur);
    oscillators.push(osc);
  };

  const total = schedule(c.currentTime + 0.02);
  if (opts.loop) {
    const loopMs = total * 1000;
    const reloop = () => {
      if (stopped) return;
      schedule(c.currentTime + 0.02);
      timer = setTimeout(reloop, loopMs);
    };
    timer = setTimeout(reloop, loopMs);
  }

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    for (const o of oscillators) {
      try {
        o.stop();
        o.disconnect();
      } catch {
        /* already stopped */
      }
    }
  };
}

// --- Public play -----------------------------------------------------------

export function play(sfx: Sfx): void {
  if (muted) return;
  const c = ensureContext();
  if (!c || !masterGain) return;
  const out = masterGain;

  switch (sfx) {
    case 'click':
      tone(c, out, { freq: 420, type: 'triangle', dur: 0.06, gain: 0.18 });
      break;
    case 'strike':
      noiseBurst(c, out, 0.09, 0.35);
      tone(c, out, { freq: 180, type: 'square', dur: 0.08, glideTo: 90, gain: 0.22 });
      break;
    case 'grappleHit':
      noiseBurst(c, out, 0.14, 0.4);
      tone(c, out, { freq: 140, type: 'sawtooth', dur: 0.16, glideTo: 70, gain: 0.28 });
      break;
    case 'grappleMiss':
      tone(c, out, { freq: 300, type: 'sine', dur: 0.18, glideTo: 120, gain: 0.18 });
      break;
    case 'finisher':
      noiseBurst(c, out, 0.25, 0.5);
      tone(c, out, { freq: 220, type: 'sawtooth', dur: 0.4, glideTo: 60, gain: 0.35 });
      tone(c, out, { freq: 110, type: 'square', dur: 0.45, glideTo: 40, gain: 0.3, delay: 0.04 });
      break;
    case 'bell':
      tone(c, out, { freq: 880, type: 'sine', dur: 0.6, gain: 0.3 });
      tone(c, out, { freq: 1320, type: 'sine', dur: 0.6, gain: 0.18 });
      tone(c, out, { freq: 880, type: 'sine', dur: 0.6, gain: 0.3, delay: 0.32 });
      tone(c, out, { freq: 1320, type: 'sine', dur: 0.6, gain: 0.18, delay: 0.32 });
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((f, i) =>
        tone(c, out, { freq: f, type: 'triangle', dur: 0.3, gain: 0.28, delay: i * 0.11 }),
      );
      break;
    case 'loss':
      [392, 330, 262, 196].forEach((f, i) =>
        tone(c, out, { freq: f, type: 'sawtooth', dur: 0.35, gain: 0.24, delay: i * 0.13 }),
      );
      break;
    case 'crowdPop':
      noiseBurst(c, out, 0.7, 0.22);
      break;
    case 'heat':
      tone(c, out, { freq: 200, type: 'sawtooth', dur: 0.3, glideTo: 320, gain: 0.2 });
      break;
    case 'transition':
      // Subtle whoosh for scene transitions.
      noiseBurst(c, out, 0.18, 0.12);
      tone(c, out, { freq: 600, type: 'sine', dur: 0.15, glideTo: 200, gain: 0.08 });
      break;
    case 'pageTurn':
      // Soft click-rustle for choice selection.
      tone(c, out, { freq: 500, type: 'triangle', dur: 0.04, gain: 0.12 });
      tone(c, out, { freq: 350, type: 'triangle', dur: 0.04, gain: 0.08, delay: 0.03 });
      break;
  }
}
