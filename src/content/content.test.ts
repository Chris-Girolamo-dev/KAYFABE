import { describe, it, expect } from 'vitest';
import { content, validateContent } from './index';
import type { GameState, Scene, Choice } from '../engine/types';
import { applyEffects } from '../engine/effects';
import { evaluate } from '../engine/conditions';
import { SAVE_VERSION } from '../engine/save';
import { createMatch, resolveTurn, matchOutcomeEffects, playerCombatantInput } from '../engine/match';

// --- A headless playthrough harness ----------------------------------------

type ChoiceStrategy = (choices: Choice[], scene: Scene) => Choice;

/** Picks the choice whose id contains any preferred substring, else the first. */
function preferring(...keys: string[]): ChoiceStrategy {
  return (choices) => {
    for (const key of keys) {
      const hit = choices.find((c) => c.id.includes(key));
      if (hit) return hit;
    }
    return choices[0]!;
  };
}

function initialState(): GameState {
  const arch = content.archetypes.brawler;
  return {
    saveVersion: SAVE_VERSION,
    player: {
      name: 'Test Wrestler',
      archetype: 'brawler',
      stats: { ...arch.stats, cha: 9, str: 9, tec: 9 }, // strong so matches are winnable
      faceRep: 0,
      heelRep: 0,
    },
    relationships: {},
    flags: {},
    currentSceneId: content.startSceneId,
    chapter: 1,
  };
}

interface RunResult {
  visited: string[];
  endScene: string;
  finalState: GameState;
}

/** Plays the whole arc. `forceWin` controls deterministic match outcomes. */
function playThrough(strategy: ChoiceStrategy, forceWin: boolean): RunResult {
  let state = initialState();
  const visited: string[] = [];
  let sceneId = state.currentSceneId;
  let guard = 0;

  while (guard++ < 200) {
    const scene = content.scenes[sceneId];
    if (!scene) throw new Error(`Dangling scene: ${sceneId}`);
    visited.push(sceneId);
    state = { ...state, currentSceneId: sceneId, chapter: scene.chapter };
    if (scene.onEnter) state = applyEffects(state, scene.onEnter);

    if (scene.isEnding) break;

    if (scene.match) {
      // Resolve the match deterministically.
      const opp = content.characters[scene.match.opponentId]!;
      let m = createMatch(
        playerCombatantInput(state),
        { id: opp.id, name: opp.name, stats: opp.stats },
        scene.match,
      );
      // Bias rng: forceWin → player always hits; else opponent dominates.
      const rng = () => (forceWin ? 0 : 0.99);
      // If forcing a loss, just take strikes until player is gone (opp strong path
      // not guaranteed, so cap and fall through to whichever side drops first).
      let turns = 0;
      while (!m.outcome && turns++ < 300) {
        m = resolveTurn(m, forceWin && m.player.momentum >= 3 ? 'finisher' : 'strike', rng);
      }
      const outcome = m.outcome ?? 'win';
      state = applyEffects(state, matchOutcomeEffects(scene.match, outcome));
      const next = outcome === 'win' ? scene.onMatchWin : scene.onMatchLoss;
      if (!next) throw new Error(`Match scene ${sceneId} missing routing`);
      sceneId = next;
      continue;
    }

    const choices = (scene.choices ?? []).filter((c) => evaluate(c.condition, state));
    if (choices.length === 0) throw new Error(`Scene ${sceneId} has no available choices`);
    const choice = strategy(choices, scene);
    state = applyEffects(state, choice.effects);
    sceneId = choice.next;
  }

  return { visited, endScene: sceneId, finalState: state };
}

// --- Tests ------------------------------------------------------------------

describe('content integrity', () => {
  it('has no dangling scene links or bad match defs', () => {
    expect(validateContent()).toEqual([]);
  });

  it('exposes all five roster members', () => {
    for (const id of ['kane', 'cross', 'renner', 'vega', 'calloway']) {
      expect(content.characters[id]).toBeDefined();
    }
  });
});

describe('full-arc playability (PRD §9)', () => {
  it('a face/ally winner reaches the ending without crashing', () => {
    const run = playThrough(preferring('face', 'ally', 'accept', 'defer', 'next', 'go'), true);
    expect(run.endScene).toBe('c3_end');
    expect(run.finalState.flags.c3_result).toBe('win');
  });

  it('a heel/rival path also reaches the ending', () => {
    const run = playThrough(preferring('heel', 'rival', 'disrespect', 'reject', 'next', 'go'), true);
    expect(run.endScene).toBe('c3_end');
  });

  it('a loser still reaches a valid ending (no dead ends)', () => {
    const run = playThrough(preferring('face', 'ally', 'next', 'go'), false);
    expect(run.endScene).toBe('c3_end');
  });
});

describe('choices diverge the story (PRD §4.5)', () => {
  const faceRun = playThrough(preferring('face', 'ally', 'accept', 'defer', 'next', 'go'), true);
  const heelRun = playThrough(preferring('heel', 'rival', 'disrespect', 'reject', 'next', 'go'), true);

  it('the two playthroughs visit meaningfully different scenes', () => {
    const a = new Set(faceRun.visited);
    const b = new Set(heelRun.visited);
    const onlyA = [...a].filter((x) => !b.has(x));
    const onlyB = [...b].filter((x) => !a.has(x));
    // At least 3 distinct scene/match pairings differ (success criterion).
    expect(onlyA.length + onlyB.length).toBeGreaterThanOrEqual(3);
  });

  it('produces different relationship states', () => {
    const faceKaneHeat = faceRun.finalState.relationships.kane?.heat ?? 0;
    const heelKaneHeat = heelRun.finalState.relationships.kane?.heat ?? 0;
    expect(heelKaneHeat).toBeGreaterThan(faceKaneHeat);
  });

  it('the rival path books a different match opponent than the ally path', () => {
    expect(faceRun.visited).toContain('c2_match_tag'); // ally → tag
    expect(heelRun.visited).toContain('c2_match_cross'); // rival → singles vs Cross
  });
});
