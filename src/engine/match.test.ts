import { describe, it, expect } from 'vitest';
import {
  createMatch,
  playerAction,
  opponentTurn,
  resolveTurn,
  strikeDamage,
  grappleDamage,
  grappleHitChance,
  finisherDamage,
  canFinish,
  matchOutcomeEffects,
  BASE_HP,
  FINISHER_MOMENTUM_COST,
} from './match';
import type { MatchDefinition, StatBlock } from './types';

const playerStats: StatBlock = { str: 7, tec: 8, cha: 9, sta: 6 };
const oppStats: StatBlock = { str: 6, tec: 5, cha: 4, sta: 6 };

function fresh(def: Partial<MatchDefinition> = {}) {
  return createMatch(
    { id: 'player', name: 'Hero', stats: playerStats },
    { id: 'kane', name: 'Kane', stats: oppStats },
    { opponentId: 'kane', ...def },
  );
}

// Deterministic RNG that always "succeeds" (low value) or "fails" (high value).
const alwaysHit = () => 0;
const alwaysMiss = () => 0.999;

describe('match setup', () => {
  it('both start at base HP, opponent gets bonus HP', () => {
    const m = fresh({ opponentHpBonus: 20 });
    expect(m.player.hp).toBe(BASE_HP);
    expect(m.opponent.hp).toBe(BASE_HP + 20);
    expect(m.outcome).toBeNull();
  });
});

describe('player actions', () => {
  it('strike always lands, deals STR-scaled damage, +1 momentum', () => {
    const m = playerAction(fresh(), 'strike', alwaysHit);
    expect(m.opponent.hp).toBe(BASE_HP - strikeDamage(playerStats));
    expect(m.player.momentum).toBe(1);
  });

  it('grapple lands on success and misses with a counter on failure', () => {
    const hit = playerAction(fresh(), 'grapple', alwaysHit);
    expect(hit.opponent.hp).toBe(BASE_HP - grappleDamage(playerStats));
    expect(hit.player.momentum).toBe(1);

    const miss = playerAction(fresh(), 'grapple', alwaysMiss);
    expect(miss.opponent.hp).toBe(BASE_HP); // no damage to opp
    expect(miss.player.hp).toBeLessThan(BASE_HP); // took counter
    expect(miss.player.momentum).toBe(0);
  });

  it('grapple hit chance scales with TEC and caps at 0.95', () => {
    expect(grappleHitChance({ ...playerStats, tec: 0 })).toBeCloseTo(0.5);
    expect(grappleHitChance({ ...playerStats, tec: 10 })).toBeCloseTo(0.9);
    expect(grappleHitChance({ ...playerStats, tec: 20 })).toBe(0.95);
  });

  it('finisher requires momentum and resets it', () => {
    let m = fresh();
    // No momentum yet — finisher is rejected, turn not consumed.
    const rejected = playerAction(m, 'finisher', alwaysHit);
    expect(rejected.opponent.hp).toBe(BASE_HP);
    expect(rejected.turn).toBe('player');

    // Build momentum then finish.
    m = playerAction(m, 'strike', alwaysHit);
    m = opponentTurn(m, alwaysMiss);
    m = playerAction(m, 'strike', alwaysHit);
    m = opponentTurn(m, alwaysMiss);
    m = playerAction(m, 'strike', alwaysHit);
    m = opponentTurn(m, alwaysMiss);
    expect(canFinish(m.player)).toBe(true);
    const hpBefore = m.opponent.hp;
    m = playerAction(m, 'finisher', alwaysHit);
    expect(m.opponent.hp).toBe(hpBefore - finisherDamage(playerStats));
    expect(m.player.momentum).toBe(0);
    expect(FINISHER_MOMENTUM_COST).toBe(3);
  });
});

describe('outcome', () => {
  it('declares win when opponent reaches 0', () => {
    let m = fresh({ opponentHpBonus: -94 }); // opponent ~6 hp
    m = playerAction(m, 'strike', alwaysHit);
    expect(m.outcome).toBe('win');
  });

  it('declares loss when player reaches 0', () => {
    let m = createMatch(
      { id: 'player', name: 'Hero', stats: { str: 1, tec: 1, cha: 1, sta: 1 } },
      { id: 'kane', name: 'Kane', stats: { str: 10, tec: 10, cha: 10, sta: 10 } },
      { opponentId: 'kane' },
    );
    // Drain player with repeated opponent attacks.
    for (let i = 0; i < 40 && !m.outcome; i++) {
      m = resolveTurn(m, 'strike', alwaysHit);
    }
    expect(m.outcome).toBe('loss');
  });

  it('matchOutcomeEffects selects the right effect list', () => {
    const def: MatchDefinition = {
      opponentId: 'kane',
      onWinEffects: [{ type: 'adjustHeat', charId: 'kane', delta: 1 }],
      onLossEffects: [{ type: 'adjustHeat', charId: 'kane', delta: 3 }],
    };
    expect(matchOutcomeEffects(def, 'win')).toEqual(def.onWinEffects);
    expect(matchOutcomeEffects(def, 'loss')).toEqual(def.onLossEffects);
  });
});

describe('purity', () => {
  it('resolveTurn never mutates the input state', () => {
    const m = fresh();
    const snapshot = JSON.stringify(m);
    resolveTurn(m, 'strike', alwaysHit);
    expect(JSON.stringify(m)).toBe(snapshot);
  });
});
