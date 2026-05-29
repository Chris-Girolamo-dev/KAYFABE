import { describe, it, expect } from 'vitest';
import { applyEffect, applyEffects } from './effects';
import type { GameState } from './types';

function baseState(): GameState {
  return {
    saveVersion: 1,
    player: {
      name: 'Test',
      archetype: 'brawler',
      stats: { str: 7, tec: 5, cha: 6, sta: 6 },
      faceRep: 0,
      heelRep: 0,
    },
    relationships: {},
    flags: {},
    currentSceneId: 's1',
    chapter: 1,
  };
}

describe('applyEffect', () => {
  it('is pure — does not mutate the input', () => {
    const s = baseState();
    const out = applyEffect(s, { type: 'adjustHeat', charId: 'kane', delta: 3 });
    expect(s.relationships.kane).toBeUndefined();
    expect(out.relationships.kane).toEqual({ heat: 3, trust: 0 });
  });

  it('accumulates heat and trust independently on the same character', () => {
    let s = baseState();
    s = applyEffect(s, { type: 'adjustHeat', charId: 'cross', delta: 2 });
    s = applyEffect(s, { type: 'adjustTrust', charId: 'cross', delta: 4 });
    expect(s.relationships.cross).toEqual({ heat: 2, trust: 4 });
  });

  it('clamps heat/trust at zero', () => {
    let s = baseState();
    s = applyEffect(s, { type: 'adjustHeat', charId: 'kane', delta: 2 });
    s = applyEffect(s, { type: 'adjustHeat', charId: 'kane', delta: -10 });
    expect(s.relationships.kane!.heat).toBe(0);
  });

  it('adjusts rep, clamping at zero', () => {
    let s = baseState();
    s = applyEffect(s, { type: 'adjustRep', face: 3, heel: 0 });
    s = applyEffect(s, { type: 'adjustRep', heel: 2 });
    expect(s.player.faceRep).toBe(3);
    expect(s.player.heelRep).toBe(2);
    s = applyEffect(s, { type: 'adjustRep', face: -100 });
    expect(s.player.faceRep).toBe(0);
  });

  it('sets flags of varied types', () => {
    let s = baseState();
    s = applyEffect(s, { type: 'setFlag', key: 'betrayedKane', value: true });
    s = applyEffect(s, { type: 'setFlag', key: 'titleShots', value: 2 });
    s = applyEffect(s, { type: 'setFlag', key: 'faction', value: 'cross' });
    expect(s.flags).toEqual({ betrayedKane: true, titleShots: 2, faction: 'cross' });
  });

  it('clamps stats to 1..10', () => {
    let s = baseState();
    s = applyEffect(s, { type: 'adjustStat', stat: 'str', delta: 10 });
    expect(s.player.stats.str).toBe(10);
    s = applyEffect(s, { type: 'adjustStat', stat: 'tec', delta: -100 });
    expect(s.player.stats.tec).toBe(1);
  });
});

describe('applyEffects', () => {
  it('folds a list left to right', () => {
    const s = applyEffects(baseState(), [
      { type: 'adjustHeat', charId: 'kane', delta: 4 },
      { type: 'adjustHeat', charId: 'kane', delta: 2 },
      { type: 'adjustRep', heel: 5 },
    ]);
    expect(s.relationships.kane!.heat).toBe(6);
    expect(s.player.heelRep).toBe(5);
  });

  it('handles undefined/empty list', () => {
    const s = baseState();
    expect(applyEffects(s, [])).toEqual(s);
    expect(applyEffects(s)).toEqual(s);
  });
});
