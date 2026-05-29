import type { GameState } from './types';

export const SAVE_VERSION = 1;
export const PRIMARY_KEY = 'apex_save_v1';
export const SLOT_KEY_PREFIX = 'apex_save_v1_slot_';
export const MAX_SLOTS = 3;

/**
 * Migrate an older save up to the current version. No-op for v1, but the hook
 * MUST exist so future content can evolve the shape without bricking old saves
 * (PRD §6). Each step bumps saveVersion by one.
 */
export function migrate(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<GameState> & { saveVersion?: number };

  let version = typeof data.saveVersion === 'number' ? data.saveVersion : 0;
  let state = data as GameState;

  // Future migrations land here, e.g.:
  //   if (version < 2) { state = migrateV1toV2(state); version = 2; }

  if (version < SAVE_VERSION) {
    version = SAVE_VERSION;
    state = { ...state, saveVersion: SAVE_VERSION };
  }

  return isValidState(state) ? state : null;
}

/** Structural sanity check so a corrupt/partial blob degrades gracefully. */
export function isValidState(state: unknown): state is GameState {
  if (!state || typeof state !== 'object') return false;
  const s = state as GameState;
  return (
    typeof s.saveVersion === 'number' &&
    !!s.player &&
    typeof s.player.name === 'string' &&
    !!s.player.stats &&
    typeof s.currentSceneId === 'string' &&
    typeof s.chapter === 'number' &&
    !!s.relationships &&
    !!s.flags
  );
}

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

/** Parse + migrate a JSON string. Returns null on any failure. */
export function deserialize(json: string): GameState | null {
  try {
    return migrate(JSON.parse(json));
  } catch {
    return null;
  }
}

function keyForSlot(slot?: number): string {
  return slot == null ? PRIMARY_KEY : `${SLOT_KEY_PREFIX}${slot}`;
}

export function saveGame(state: GameState, slot?: number): boolean {
  try {
    localStorage.setItem(keyForSlot(slot), serialize(state));
    return true;
  } catch {
    return false; // quota exceeded, private mode, etc. — never crash the game.
  }
}

export function loadGame(slot?: number): GameState | null {
  try {
    const raw = localStorage.getItem(keyForSlot(slot));
    if (!raw) return null;
    return deserialize(raw);
  } catch {
    return null;
  }
}

export function hasSave(slot?: number): boolean {
  try {
    return localStorage.getItem(keyForSlot(slot)) != null;
  } catch {
    return false;
  }
}

export function clearSave(slot?: number): void {
  try {
    localStorage.removeItem(keyForSlot(slot));
  } catch {
    /* ignore */
  }
}
