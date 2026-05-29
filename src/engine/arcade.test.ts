import { describe, it, expect } from 'vitest';
import {
  createArcade,
  skipEntrance,
  stepArcade,
  ATTACKS,
  ARENA_MARGIN,
  ARENA_WIDTH,
  NO_INPUT,
  canFinisher,
  isGrounded,
  attackDuration,
  JUMP_VELOCITY,
  type ArcadeState,
  type PlayerInput,
} from './arcade';
import type { StatBlock } from './types';

const stats: StatBlock = { str: 7, tec: 7, cha: 8, sta: 6 };

function fresh(): ArcadeState {
  const s = createArcade(
    { name: 'Hero', stats, maxHp: 100 },
    { name: 'Kane', stats: { str: 6, tec: 5, cha: 4, sta: 6 }, maxHp: 100 },
  );
  return skipEntrance(s); // jump straight to the live fight
}

const press = (over: Partial<PlayerInput>): PlayerInput => ({ ...NO_INPUT, ...over });
// Deterministic RNG: the opponent never independently decides to act/block.
const calmRng = () => 0.99;

function closeUp(s: ArcadeState): ArcadeState {
  s.player.x = s.opponent.x - 50;
  return s;
}

describe('entrance phase', () => {
  it('starts in the entrance phase with the player walking out first', () => {
    const s = createArcade({ name: 'A', stats, maxHp: 100 }, { name: 'B', stats, maxHp: 100 });
    expect(s.phase).toBe('entrance');
    expect(s.entranceSide).toBe('player');
  });

  it('freezes attacks until the fight begins', () => {
    let s = createArcade({ name: 'A', stats, maxHp: 100 }, { name: 'B', stats, maxHp: 100 });
    s = stepArcade(s, press({ punch: true }), 0.1, calmRng).state;
    expect(s.player.state).not.toBe('attack');
  });

  it('progresses player → opponent → fight over time', () => {
    let s = createArcade({ name: 'A', stats, maxHp: 100 }, { name: 'B', stats, maxHp: 100 });
    for (let i = 0; i < 400 && s.phase === 'entrance'; i++) {
      s = stepArcade(s, NO_INPUT, 0.016, calmRng).state;
    }
    expect(s.phase).toBe('fight');
    expect(s.player.x).toBeCloseTo(s.player.markX, 0);
    expect(s.opponent.x).toBeCloseTo(s.opponent.markX, 0);
  });

  it('skipEntrance jumps straight to a live fight on the marks', () => {
    const s = fresh();
    expect(s.phase).toBe('fight');
    expect(s.startCountdown).toBe(0);
    expect(s.player.x).toBe(s.player.markX);
  });
});

describe('movement', () => {
  it('moves left and clamps at the arena edge', () => {
    let s = fresh();
    for (let i = 0; i < 200; i++) s = stepArcade(s, press({ left: true }), 0.016, calmRng).state;
    expect(s.player.x).toBe(ARENA_MARGIN);
  });

  it('does not walk through the opponent', () => {
    let s = fresh();
    for (let i = 0; i < 300; i++) s = stepArcade(s, press({ right: true }), 0.016, calmRng).state;
    expect(s.player.x).toBeLessThanOrEqual(s.opponent.x);
    expect(s.player.x).toBeLessThanOrEqual(ARENA_WIDTH - ARENA_MARGIN);
  });
});

describe('jumping', () => {
  it('leaves the ground then returns under gravity', () => {
    let s = fresh();
    s = stepArcade(s, press({ jump: true }), 0.016, calmRng).state;
    expect(s.player.y).toBeGreaterThan(0);
    expect(s.player.vy).toBeGreaterThan(0);
    let maxY = 0;
    for (let i = 0; i < 120; i++) {
      s = stepArcade(s, NO_INPUT, 0.016, calmRng).state;
      maxY = Math.max(maxY, s.player.y);
    }
    expect(maxY).toBeGreaterThan(60); // got real air
    expect(isGrounded(s.player)).toBe(true); // landed again
  });

  it('a jump dodges a grounded attack (vertical separation)', () => {
    let s = closeUp(fresh());
    // Player leaps; opponent is grounded.
    s = stepArcade(s, press({ jump: true }), 0.016, calmRng).state;
    // Force the grounded opponent to swing while the player is airborne.
    s.opponent.x = s.player.x - 40;
    s.opponent.state = 'attack';
    s.opponent.attack = 'kick';
    s.opponent.attackElapsed = 0;
    s.opponent.hasHit = false;
    const hpBefore = s.player.hp;
    for (let i = 0; i < 30; i++) s = stepArcade(s, NO_INPUT, 0.016, calmRng).state;
    // The player was high in the air during the active frames → no damage.
    expect(s.player.hp).toBe(hpBefore);
  });
});

describe('attacks & hit detection', () => {
  function landAttack(kind: 'punch' | 'kick' | 'grapple'): ArcadeState {
    let s = closeUp(fresh());
    let landed = false;
    s = stepArcade(s, press({ [kind]: true } as Partial<PlayerInput>), 0.016, calmRng).state;
    for (let i = 0; i < 40 && !landed; i++) {
      const r = stepArcade(s, NO_INPUT, 0.016, calmRng);
      s = r.state;
      if (r.events.some((e) => e.type === 'land' && e.by === 'player')) landed = true;
    }
    expect(landed).toBe(true);
    return s;
  }

  it('a punch in range damages and builds momentum', () => {
    const s = landAttack('punch');
    expect(s.opponent.hp).toBeLessThan(100);
    expect(s.player.momentum).toBeGreaterThanOrEqual(1);
  });

  it('a kick lands from farther away than a punch (longer reach)', () => {
    let s = fresh();
    s.player.x = s.opponent.x - (ATTACKS.punch.range + 12); // out of punch range
    let landed = false;
    s = stepArcade(s, press({ kick: true }), 0.016, calmRng).state;
    for (let i = 0; i < 40 && !landed; i++) {
      const r = stepArcade(s, NO_INPUT, 0.016, calmRng);
      s = r.state;
      if (r.events.some((e) => e.type === 'land' && e.by === 'player')) landed = true;
    }
    expect(landed).toBe(true);
  });

  it('an out-of-range punch whiffs', () => {
    let s = fresh();
    s.player.x = ARENA_MARGIN;
    const hpBefore = s.opponent.hp;
    s = stepArcade(s, press({ punch: true }), 0.016, calmRng).state;
    for (let i = 0; i < 40; i++) s = stepArcade(s, NO_INPUT, 0.016, calmRng).state;
    expect(s.opponent.hp).toBe(hpBefore);
  });

  it('finisher needs momentum, then fires and resets it', () => {
    let s = closeUp(fresh());
    expect(canFinisher(s.player)).toBe(false);
    s = stepArcade(s, press({ finisher: true }), 0.016, calmRng).state;
    expect(s.player.state).not.toBe('attack');

    s = closeUp(fresh());
    s.player.momentum = ATTACKS.finisher.needsMomentum;
    s = stepArcade(s, press({ finisher: true }), 0.016, calmRng).state;
    expect(s.player.attack).toBe('finisher');
    const frames = Math.ceil(attackDuration('finisher') / 0.016) + 2;
    for (let i = 0; i < frames; i++) s = stepArcade(s, NO_INPUT, 0.016, calmRng).state;
    expect(s.player.momentum).toBe(0);
  });
});

describe('blocking', () => {
  it('greatly reduces damage from a frontal blow', () => {
    // Unblocked reference.
    let a = closeUp(fresh());
    a.opponent.x = a.player.x + 40;
    a.opponent.state = 'attack';
    a.opponent.attack = 'punch';
    a.opponent.attackElapsed = 0;
    for (let i = 0; i < 20; i++) a = stepArcade(a, NO_INPUT, 0.016, calmRng).state;
    const unblockedLoss = 100 - a.player.hp;

    // Blocked.
    let b = closeUp(fresh());
    b.opponent.x = b.player.x + 40;
    b.opponent.state = 'attack';
    b.opponent.attack = 'punch';
    b.opponent.attackElapsed = 0;
    let blockEvent = false;
    for (let i = 0; i < 20; i++) {
      const r = stepArcade(b, press({ block: true }), 0.016, calmRng);
      b = r.state;
      if (r.events.some((e) => e.type === 'block')) blockEvent = true;
    }
    const blockedLoss = 100 - b.player.hp;

    expect(unblockedLoss).toBeGreaterThan(0);
    expect(blockEvent).toBe(true);
    expect(blockedLoss).toBeLessThan(unblockedLoss);
  });

  it('blocking locks out movement', () => {
    let s = fresh();
    const startX = s.player.x;
    for (let i = 0; i < 30; i++) s = stepArcade(s, press({ block: true, right: true }), 0.016, calmRng).state;
    expect(s.player.x).toBe(startX);
    expect(s.player.blocking).toBe(true);
  });
});

describe('outcome', () => {
  it('declares a win when the opponent is KOd', () => {
    let s = closeUp(fresh());
    s.opponent.hp = 1;
    let koed = false;
    s = stepArcade(s, press({ grapple: true }), 0.016, calmRng).state;
    for (let i = 0; i < 60 && !koed; i++) {
      const r = stepArcade(s, NO_INPUT, 0.016, calmRng);
      s = r.state;
      if (r.events.some((e) => e.type === 'ko')) koed = true;
    }
    expect(s.outcome).toBe('win');
    expect(s.opponent.state).toBe('ko');
  });

  it('a KOd match ignores further input', () => {
    let s = fresh();
    s.outcome = 'win';
    const r = stepArcade(s, press({ right: true, punch: true }), 0.1, calmRng);
    expect(r.state).toBe(s);
    expect(r.events).toHaveLength(0);
  });
});

describe('purity', () => {
  it('does not mutate the previous state', () => {
    const s = fresh();
    const snap = JSON.stringify(s);
    stepArcade(s, press({ right: true, punch: true, jump: true }), 0.016, calmRng);
    expect(JSON.stringify(s)).toBe(snap);
  });
});

describe('constants', () => {
  it('exposes a sane jump velocity', () => {
    expect(JUMP_VELOCITY).toBeGreaterThan(0);
  });
});
