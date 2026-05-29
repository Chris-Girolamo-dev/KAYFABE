import { create } from 'zustand';
import type {
  ArchetypeId,
  Choice,
  GameState,
  MatchState,
  Scene,
} from './types';
import { applyEffects } from './effects';
import { evaluate } from './conditions';
import {
  SAVE_VERSION,
  saveGame,
  loadGame,
  clearSave,
  hasSave,
} from './save';
import {
  createMatch,
  matchOutcomeEffects,
  playerCombatantInput,
} from './match';
import { content } from '../content';
import { play, unlockAudio } from './audio';

export type Screen = 'title' | 'creator' | 'scene' | 'match' | 'summary';

interface StoreState {
  game: GameState | null;
  screen: Screen;
  match: MatchState | null;
  matchSceneId: string | null; // scene that launched the active match
  rosterOpen: boolean;
  saveMenuOpen: boolean;
  hasExistingSave: boolean;

  // navigation
  goTitle: () => void;
  startNewGame: () => void;
  continueGame: () => void;
  createPlayer: (name: string, archetype: ArchetypeId) => void;

  // scene flow
  currentScene: () => Scene | null;
  visibleChoices: () => Choice[];
  choose: (choice: Choice) => void;
  advanceTo: (sceneId: string) => void;

  // match flow (real-time arcade match reports its outcome here)
  finishMatch: (outcome: 'win' | 'loss') => void;

  // overlays + persistence
  setRosterOpen: (open: boolean) => void;
  setSaveMenuOpen: (open: boolean) => void;
  save: (slot?: number) => boolean;
  load: (slot?: number) => boolean;
  reset: () => void;
}

function buildInitialState(name: string, archetype: ArchetypeId): GameState {
  const arch = content.archetypes[archetype];
  return {
    saveVersion: SAVE_VERSION,
    player: {
      name: name.trim() || 'The Rookie',
      archetype,
      stats: { ...arch.stats },
      faceRep: 0,
      heelRep: 0,
    },
    relationships: {},
    flags: {},
    currentSceneId: content.startSceneId,
    chapter: 1,
  };
}

/** Apply a scene's onEnter effects (idempotent guard via a per-scene flag). */
function applyOnEnter(game: GameState, scene: Scene): GameState {
  if (!scene.onEnter || scene.onEnter.length === 0) return game;
  const guard = `__entered_${scene.id}`;
  if (game.flags[guard]) return game;
  const next = applyEffects(game, scene.onEnter);
  return { ...next, flags: { ...next.flags, [guard]: true } };
}

export const useGame = create<StoreState>((set, get) => ({
  game: null,
  screen: 'title',
  match: null,
  matchSceneId: null,
  rosterOpen: false,
  saveMenuOpen: false,
  hasExistingSave: hasSave(),

  goTitle: () => set({ screen: 'title', hasExistingSave: hasSave() }),

  startNewGame: () => {
    unlockAudio();
    play('click');
    set({ screen: 'creator' });
  },

  continueGame: () => {
    unlockAudio();
    const loaded = loadGame();
    if (!loaded) {
      // Corrupt/absent save: fall back to a fresh start, never crash (PRD §6).
      set({ screen: 'creator', hasExistingSave: false });
      return;
    }
    play('click');
    // Re-enter the saved scene (re-launches a match scene if that's where we were).
    advance(set, get, loaded, loaded.currentSceneId);
  },

  createPlayer: (name, archetype) => {
    const game = buildInitialState(name, archetype);
    const scene = content.scenes[game.currentSceneId];
    const entered = scene ? applyOnEnter(game, scene) : game;
    saveGame(entered);
    play('bell');
    set({ game: entered, screen: 'scene', hasExistingSave: true });
  },

  currentScene: () => {
    const { game } = get();
    if (!game) return null;
    return content.scenes[game.currentSceneId] ?? null;
  },

  visibleChoices: () => {
    const { game } = get();
    const scene = get().currentScene();
    if (!game || !scene || !scene.choices) return [];
    return scene.choices.filter((c) => evaluate(c.condition, game));
  },

  choose: (choice) => {
    const { game } = get();
    if (!game) return;
    play('pageTurn');
    const next = applyEffects(game, choice.effects);
    advance(set, get, next, choice.next);
  },

  advanceTo: (sceneId) => {
    const { game } = get();
    if (!game) return;
    advance(set, get, game, sceneId);
  },

  // Called by the real-time arcade match when one wrestler is knocked out.
  finishMatch: (outcome) => {
    const { game, match, matchSceneId } = get();
    if (!game || !match || !matchSceneId) return;
    const scene = content.scenes[matchSceneId];
    if (!scene || !scene.match) return;

    const withEffects = applyEffects(game, matchOutcomeEffects(scene.match, outcome));
    const nextId = outcome === 'win' ? scene.onMatchWin : scene.onMatchLoss;

    if (!nextId) {
      set({ match: null, matchSceneId: null, screen: 'scene' });
      return;
    }
    set({ match: null, matchSceneId: null });
    advance(set, get, withEffects, nextId);
  },

  setRosterOpen: (open) => {
    if (open) play('click');
    set({ rosterOpen: open });
  },
  setSaveMenuOpen: (open) => {
    if (open) play('click');
    set({ saveMenuOpen: open });
  },

  save: (slot) => {
    const { game } = get();
    if (!game) return false;
    const ok = saveGame(game, slot);
    set({ hasExistingSave: hasSave() });
    return ok;
  },

  load: (slot) => {
    const loaded = loadGame(slot);
    if (!loaded) return false;
    set({ game: loaded, match: null, matchSceneId: null, screen: 'scene', rosterOpen: false, saveMenuOpen: false });
    return true;
  },

  reset: () => {
    clearSave();
    set({ game: null, match: null, matchSceneId: null, screen: 'title', hasExistingSave: hasSave() });
  },
}));

/**
 * Shared advance routine: enters a scene, applies its onEnter effects, decides
 * whether it's a match or a choice/ending scene, autosaves, and updates screen.
 */
function advance(
  set: (partial: Partial<StoreState>) => void,
  _get: () => StoreState,
  baseGame: GameState,
  sceneId: string,
): void {
  const scene = content.scenes[sceneId];
  if (!scene) {
    // Unknown target — stay put rather than crash. Surfaces as a content bug.
    console.error(`[kayfabe] Unknown scene id: ${sceneId}`);
    set({ game: { ...baseGame, currentSceneId: sceneId } });
    return;
  }

  let game: GameState = { ...baseGame, currentSceneId: sceneId, chapter: scene.chapter };
  game = applyOnEnter(game, scene);

  // Play transition sound between scenes (skip on match launch — bell plays instead).
  if (!scene.match) play('transition');

  // Autosave on every scene entry (single primary slot).
  saveGame(game);

  if (scene.match) {
    const opp = content.characters[scene.match.opponentId];
    if (!opp) {
      console.error(`[kayfabe] Match opponent not found: ${scene.match.opponentId}`);
      set({ game, screen: 'scene' });
      return;
    }
    const player = playerCombatantInput(game);
    const matchState = createMatch(
      player,
      { id: opp.id, name: opp.name, stats: opp.stats },
      scene.match,
    );
    play('bell');
    set({
      game,
      match: matchState,
      matchSceneId: sceneId,
      screen: 'match',
      hasExistingSave: true,
    });
    return;
  }

  set({
    game,
    screen: scene.isEnding ? 'summary' : 'scene',
    match: null,
    matchSceneId: null,
    hasExistingSave: true,
  });
}
