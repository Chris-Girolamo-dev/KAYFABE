import { describe, it, expect, beforeEach } from 'vitest';
import {
  SAVE_VERSION,
  migrate,
  isValidState,
  serialize,
  deserialize,
  saveGame,
  loadGame,
  hasSave,
  clearSave,
} from './save';
import type { GameState } from './types';

function validState(): GameState {
  return {
    saveVersion: SAVE_VERSION,
    player: {
      name: 'Iron Mike',
      archetype: 'powerhouse',
      stats: { str: 8, tec: 4, cha: 5, sta: 7 },
      faceRep: 3,
      heelRep: 1,
    },
    relationships: { kane: { heat: 5, trust: 0 } },
    flags: { debutDone: true },
    currentSceneId: 'ch2_start',
    chapter: 2,
  };
}

describe('save/load round trip', () => {
  beforeEach(() => localStorage.clear());

  it('serializes and deserializes losslessly', () => {
    const s = validState();
    expect(deserialize(serialize(s))).toEqual(s);
  });

  it('persists to and reads from localStorage', () => {
    const s = validState();
    expect(saveGame(s)).toBe(true);
    expect(hasSave()).toBe(true);
    expect(loadGame()).toEqual(s);
  });

  it('clears a save', () => {
    saveGame(validState());
    clearSave();
    expect(hasSave()).toBe(false);
    expect(loadGame()).toBeNull();
  });

  it('supports separate slots', () => {
    const a = validState();
    const b = { ...validState(), chapter: 3, currentSceneId: 'ch3_start' };
    saveGame(a, 1);
    saveGame(b, 2);
    expect(loadGame(1)?.chapter).toBe(2);
    expect(loadGame(2)?.chapter).toBe(3);
  });
});

describe('robustness (PRD §6)', () => {
  beforeEach(() => localStorage.clear());

  it('returns null on corrupt JSON instead of throwing', () => {
    localStorage.setItem('apex_save_v1', '{not valid json');
    expect(() => loadGame()).not.toThrow();
    expect(loadGame()).toBeNull();
  });

  it('returns null for structurally invalid blobs', () => {
    localStorage.setItem('apex_save_v1', JSON.stringify({ foo: 'bar' }));
    expect(loadGame()).toBeNull();
  });

  it('returns null when no save exists', () => {
    expect(loadGame()).toBeNull();
  });
});

describe('migration', () => {
  it('rejects non-objects', () => {
    expect(migrate(null)).toBeNull();
    expect(migrate(42)).toBeNull();
  });

  it('bumps an older save version to current', () => {
    const old = { ...validState(), saveVersion: 0 };
    const migrated = migrate(old);
    expect(migrated?.saveVersion).toBe(SAVE_VERSION);
  });

  it('isValidState guards required fields', () => {
    expect(isValidState(validState())).toBe(true);
    expect(isValidState({ saveVersion: 1 })).toBe(false);
  });
});
