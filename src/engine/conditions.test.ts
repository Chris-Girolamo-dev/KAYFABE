import { describe, it, expect } from 'vitest';
import {
  evaluate,
  statAtLeast,
  heatAtLeast,
  heatBelow,
  trustAtLeast,
  alignmentIs,
  flagIsTrue,
  flagAtLeast,
  all,
  any,
  not,
} from './conditions';
import type { GameState } from './types';

function state(overrides: Partial<GameState> = {}): GameState {
  return {
    saveVersion: 1,
    player: {
      name: 'Test',
      archetype: 'highflyer',
      stats: { str: 4, tec: 7, cha: 8, sta: 5 },
      faceRep: 5,
      heelRep: 2,
    },
    relationships: { kane: { heat: 6, trust: 1 }, cross: { heat: 0, trust: 4 } },
    flags: { betrayedKane: true, titleShots: 2 },
    currentSceneId: 's1',
    chapter: 2,
    ...overrides,
  };
}

describe('condition builders', () => {
  it('evaluate treats undefined as always true', () => {
    expect(evaluate(undefined, state())).toBe(true);
  });

  it('statAtLeast', () => {
    expect(statAtLeast('cha', 7)(state())).toBe(true);
    expect(statAtLeast('str', 7)(state())).toBe(false);
  });

  it('heat gates', () => {
    expect(heatAtLeast('kane', 6)(state())).toBe(true);
    expect(heatAtLeast('kane', 7)(state())).toBe(false);
    expect(heatBelow('cross', 1)(state())).toBe(true);
  });

  it('trust gate', () => {
    expect(trustAtLeast('cross', 4)(state())).toBe(true);
    expect(trustAtLeast('cross', 5)(state())).toBe(false);
  });

  it('alignment derives from rep gap', () => {
    expect(alignmentIs('face')(state())).toBe(true);
    expect(alignmentIs('heel')(state({ player: { ...state().player, faceRep: 1, heelRep: 9 } }))).toBe(true);
    expect(alignmentIs('neutral')(state({ player: { ...state().player, faceRep: 3, heelRep: 3 } }))).toBe(true);
  });

  it('flag gates', () => {
    expect(flagIsTrue('betrayedKane')(state())).toBe(true);
    expect(flagIsTrue('missing')(state())).toBe(false);
    expect(flagAtLeast('titleShots', 2)(state())).toBe(true);
    expect(flagAtLeast('titleShots', 3)(state())).toBe(false);
  });

  it('combinators', () => {
    const s = state();
    expect(all(statAtLeast('cha', 7), heatAtLeast('kane', 6))(s)).toBe(true);
    expect(all(statAtLeast('cha', 7), heatAtLeast('kane', 9))(s)).toBe(false);
    expect(any(statAtLeast('str', 9), trustAtLeast('cross', 4))(s)).toBe(true);
    expect(not(flagIsTrue('betrayedKane'))(s)).toBe(false);
  });
});
