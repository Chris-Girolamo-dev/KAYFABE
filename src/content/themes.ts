import type { SeqStep, ThemeOptions } from '../engine/audio';

// ============================================================================
// Entrance themes — procedurally synthesized (no audio files). Each is a short
// looping riff with a flavor that fits the character. Notes are frequencies in
// Hz; `beats` defaults to 1. A rest is freq 0.
// ============================================================================

export interface EntranceTheme {
  steps: SeqStep[];
  options: ThemeOptions;
  /** A shouty announce-line shown on the entrance banner. */
  tagline: string;
}

// Note helpers (equal temperament, A4 = 440).
const N = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99,
};
const R: SeqStep = { freq: 0 };

// The player's anthem — heroic, rising.
export const PLAYER_THEME: EntranceTheme = {
  tagline: 'making their entrance...',
  options: { wave: 'sawtooth', beat: 0.2, gain: 0.2, bass: true, loop: true },
  steps: [
    { freq: N.C4 }, { freq: N.E4 }, { freq: N.G4 }, { freq: N.C5 },
    { freq: N.B4 }, { freq: N.G4 }, { freq: N.A4, beats: 2 },
    { freq: N.F4 }, { freq: N.A4 }, { freq: N.C5 }, { freq: N.A4 },
    { freq: N.G4, beats: 2 }, R,
  ],
};

export const THEMES: Record<string, EntranceTheme> = {
  // Kane — heavy, menacing, low and slow.
  kane: {
    tagline: 'the locker-room enforcer',
    options: { wave: 'square', beat: 0.26, gain: 0.22, bass: true, loop: true },
    steps: [
      { freq: N.E3, beats: 1.5 }, { freq: N.E3, beats: 0.5 }, { freq: N.G3 }, { freq: N.E3 },
      { freq: N.A3, beats: 1.5 }, { freq: N.G3, beats: 0.5 }, { freq: N.E3, beats: 2 },
    ],
  },
  // Cross — fast, bright, flashy.
  cross: {
    tagline: 'the high-flying phenom',
    options: { wave: 'triangle', beat: 0.16, gain: 0.2, loop: true },
    steps: [
      { freq: N.G4 }, { freq: N.B4 }, { freq: N.D5 }, { freq: N.G5 },
      { freq: N.D5 }, { freq: N.B4 }, { freq: N.D5 }, { freq: N.G5 },
      { freq: N.E5 }, { freq: N.D5 }, { freq: N.B4, beats: 2 },
    ],
  },
  // Renner — cold, clinical, minor key.
  renner: {
    tagline: 'the measuring stick',
    options: { wave: 'sawtooth', beat: 0.22, gain: 0.2, bass: true, loop: true },
    steps: [
      { freq: N.A3 }, { freq: N.C4 }, { freq: N.E4 }, { freq: N.A4 },
      { freq: N.G4 }, { freq: N.E4 }, { freq: N.F4 }, { freq: N.E4 },
      { freq: N.D4, beats: 2 }, R,
    ],
  },
  // Vega — mid-tempo, groovy, confident.
  vega: {
    tagline: 'the veteran',
    options: { wave: 'square', beat: 0.2, gain: 0.2, loop: true },
    steps: [
      { freq: N.D4 }, { freq: N.F4 }, { freq: N.A4 }, { freq: N.F4 },
      { freq: N.G4 }, { freq: N.A4 }, { freq: N.D5, beats: 2 },
      { freq: N.C5 }, { freq: N.A4 }, { freq: N.F4, beats: 2 },
    ],
  },
};

const DEFAULT_OPP: EntranceTheme = {
  tagline: 'the challenger',
  options: { wave: 'square', beat: 0.22, gain: 0.2, bass: true, loop: true },
  steps: [
    { freq: N.C4 }, { freq: N.D4 }, { freq: N.E4 }, { freq: N.G4 },
    { freq: N.E4 }, { freq: N.D4 }, { freq: N.C4, beats: 2 },
  ],
};

export function themeFor(charId: string): EntranceTheme {
  return THEMES[charId] ?? DEFAULT_OPP;
}
