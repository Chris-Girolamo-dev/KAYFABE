// ============================================================================
// Real-time 90s-arcade fighter engine (side view). Pure, dt-stepped, and
// RNG-injected so the whole loop is unit-testable. The rendering layer
// (ArcadeMatchView) draws from this state; this file holds zero canvas code.
//
// Mechanics: move, jump (gravity — airborne dodges grounded attacks), block
// (hold — heavy damage/stun reduction), and four attacks (punch/kick/grapple/
// finisher). Matches open with walk-out entrances. Damage scaling is reused
// from match.ts so balance stays consistent (STR→strike, TEC→grapple, CHA→finisher).
// ============================================================================

import type { StatBlock } from './types';
import { strikeDamage, grappleDamage, finisherDamage, FINISHER_MOMENTUM_COST } from './match';

export const ARENA_WIDTH = 960;
export const ARENA_MARGIN = 90;
export const FIGHTER_REACH = 64; // body half-width for spacing

// Vertical model.
export const GRAVITY = 1700; // px/s²
export const JUMP_VELOCITY = 540; // px/s
export const VERTICAL_HIT_THRESHOLD = 72; // attacks miss if heights differ by more

// Blocking reduces the impact of a frontal blow.
export const BLOCK_DAMAGE = 0.15;
export const BLOCK_STUN = 0.25;
export const BLOCK_KNOCKBACK = 0.4;

export const ENTRANCE_DUR = 2.6; // seconds per wrestler walk-out
export const COUNTDOWN_DUR = 1.4;

export type AttackKind = 'punch' | 'kick' | 'grapple' | 'finisher';
export type FighterState = 'idle' | 'walk' | 'attack' | 'hit' | 'ko';
export type Side = 'player' | 'opponent';
export type Phase = 'entrance' | 'fight';

export interface AttackProfile {
  windup: number; // seconds before the hit is active
  active: number; // seconds the hit can connect
  recovery: number; // seconds locked after active
  range: number; // max horizontal distance to connect
  stun: number; // seconds the victim is stunned
  knockback: number; // px the victim is pushed
  momentumGain: number; // momentum awarded on a clean landing
  needsMomentum: number; // momentum required to throw
  damage: (stats: StatBlock) => number;
}

export const ATTACKS: Record<AttackKind, AttackProfile> = {
  punch: {
    windup: 0.06,
    active: 0.08,
    recovery: 0.16,
    range: 96,
    stun: 0.26,
    knockback: 22,
    momentumGain: 1,
    needsMomentum: 0,
    // Fast jab — a fraction of a full turn-based strike.
    damage: (s) => Math.max(3, Math.round(strikeDamage(s) * 0.45)),
  },
  kick: {
    windup: 0.12,
    active: 0.09,
    recovery: 0.24,
    range: 118, // longest reach of the standard pokes
    stun: 0.34,
    knockback: 34,
    momentumGain: 1,
    needsMomentum: 0,
    // Mid weight: scales on STR with a kicker's stamina kicker.
    damage: (s) => Math.max(4, Math.round(strikeDamage(s) * 0.5 + s.sta * 0.4)),
  },
  grapple: {
    windup: 0.18,
    active: 0.1,
    recovery: 0.34,
    range: 70,
    stun: 0.42,
    knockback: 40,
    momentumGain: 1,
    needsMomentum: 0,
    damage: (s) => Math.max(5, Math.round(grappleDamage(s) * 0.5)),
  },
  finisher: {
    windup: 0.26,
    active: 0.12,
    recovery: 0.5,
    range: 84,
    stun: 0.7,
    knockback: 80,
    momentumGain: 0,
    needsMomentum: FINISHER_MOMENTUM_COST,
    damage: (s) => Math.round(finisherDamage(s) * 0.6),
  },
};

export interface Fighter {
  side: Side;
  name: string;
  stats: StatBlock;
  x: number;
  markX: number; // home position for this side (entrance destination)
  facing: 1 | -1; // 1 = facing right
  y: number; // height above the mat (0 = grounded)
  vy: number; // vertical velocity
  blocking: boolean;
  hp: number;
  maxHp: number;
  momentum: number;
  state: FighterState;
  attack: AttackKind | null;
  attackElapsed: number; // seconds into the current attack
  attackAir: boolean; // was this attack thrown while airborne
  hasHit: boolean; // whether the active attack already connected
  stunTimer: number; // seconds remaining of hitstun
}

export interface PlayerInput {
  left: boolean;
  right: boolean;
  jump: boolean; // edge-triggered
  block: boolean; // held
  punch: boolean; // edge-triggered
  kick: boolean; // edge-triggered
  grapple: boolean; // edge-triggered
  finisher: boolean; // edge-triggered
}

export const NO_INPUT: PlayerInput = {
  left: false,
  right: false,
  jump: false,
  block: false,
  punch: false,
  kick: false,
  grapple: false,
  finisher: false,
};

export type ArcadeEvent =
  | { type: 'land'; kind: AttackKind; by: Side; damage: number }
  | { type: 'block'; kind: AttackKind; by: Side }
  | { type: 'whiff'; kind: AttackKind; by: Side }
  | { type: 'jump'; by: Side }
  | { type: 'ko'; loser: Side };

export interface ArcadeState {
  player: Fighter;
  opponent: Fighter;
  outcome: 'win' | 'loss' | null;
  elapsed: number; // total match time
  phase: Phase;
  entranceSide: Side | null; // who is currently walking out
  entranceTimer: number; // seconds left in the current entrance
  startCountdown: number; // "READY? / FIGHT!" before control unlocks
  // Internal AI scratch.
  aiTimer: number;
  aiIntent: 'approach' | 'retreat' | 'attack';
  aiBlockTimer: number; // seconds the AI holds a reactive block
}

const MOVE_SPEED = 270; // px/s
const AIR_MOVE_SPEED = 180;
const clampX = (x: number) => Math.max(ARENA_MARGIN, Math.min(ARENA_WIDTH - ARENA_MARGIN, x));

function makeFighter(side: Side, name: string, stats: StatBlock, hp: number, markX: number, facing: 1 | -1, x: number): Fighter {
  return {
    side,
    name,
    stats,
    x,
    markX,
    facing,
    y: 0,
    vy: 0,
    blocking: false,
    hp,
    maxHp: hp,
    momentum: 0,
    state: 'idle',
    attack: null,
    attackElapsed: 0,
    attackAir: false,
    hasHit: false,
    stunTimer: 0,
  };
}

export function createArcade(
  player: { name: string; stats: StatBlock; maxHp: number },
  opponent: { name: string; stats: StatBlock; maxHp: number },
): ArcadeState {
  const pMark = ARENA_WIDTH * 0.34;
  const oMark = ARENA_WIDTH * 0.66;
  return {
    // Player enters from the left edge; opponent waits off-screen right.
    player: makeFighter('player', player.name, player.stats, player.maxHp, pMark, 1, ARENA_MARGIN),
    opponent: makeFighter('opponent', opponent.name, opponent.stats, opponent.maxHp, oMark, -1, ARENA_WIDTH + 80),
    outcome: null,
    elapsed: 0,
    phase: 'entrance',
    entranceSide: 'player',
    entranceTimer: ENTRANCE_DUR,
    startCountdown: COUNTDOWN_DUR,
    aiTimer: 0.9,
    aiIntent: 'approach',
    aiBlockTimer: 0,
  };
}

/** Test/helper: jump straight to a live fight with fighters on their marks. */
export function skipEntrance(state: ArcadeState): ArcadeState {
  state.phase = 'fight';
  state.entranceSide = null;
  state.entranceTimer = 0;
  state.startCountdown = 0;
  state.player.x = state.player.markX;
  state.opponent.x = state.opponent.markX;
  return state;
}

export function attackDuration(kind: AttackKind): number {
  const a = ATTACKS[kind];
  return a.windup + a.active + a.recovery;
}

export function isGrounded(f: Fighter): boolean {
  return f.y <= 0.001;
}

export function canAct(f: Fighter): boolean {
  return f.state !== 'ko' && f.state !== 'attack' && f.stunTimer <= 0;
}

export function canFinisher(f: Fighter): boolean {
  return f.momentum >= ATTACKS.finisher.needsMomentum;
}

function startAttack(f: Fighter, kind: AttackKind): boolean {
  if (!canAct(f)) return false;
  if (f.momentum < ATTACKS[kind].needsMomentum) return false;
  f.state = 'attack';
  f.attack = kind;
  f.attackElapsed = 0;
  f.attackAir = !isGrounded(f);
  f.hasHit = false;
  f.blocking = false;
  return true;
}

/** Apply a connected hit to the victim, accounting for blocking. */
function applyHit(attacker: Fighter, victim: Fighter, kind: AttackKind, events: ArcadeEvent[]): void {
  const profile = ATTACKS[kind];
  // The AI hits at 85% so a learning player isn't bodied; matches stay ~30–90s.
  const factor = attacker.side === 'opponent' ? 0.85 : 1;

  // A grounded, front-facing block soaks most of the blow.
  const facingAttacker = (attacker.x - victim.x) * victim.facing >= 0;
  const blocked = victim.blocking && isGrounded(victim) && facingAttacker;

  let dmg = Math.max(1, Math.round(profile.damage(attacker.stats) * factor));
  let stun = profile.stun;
  let knock = profile.knockback;
  if (blocked) {
    dmg = Math.max(1, Math.round(dmg * BLOCK_DAMAGE));
    stun *= BLOCK_STUN;
    knock *= BLOCK_KNOCKBACK;
  }

  victim.hp = Math.max(0, victim.hp - dmg);
  victim.stunTimer = stun;
  if (victim.hp <= 0) victim.state = 'ko';
  else if (!blocked) victim.state = 'hit'; // blockers keep their guard pose

  const dir = victim.x >= attacker.x ? 1 : -1;
  victim.x = clampX(victim.x + dir * knock);
  attacker.momentum = Math.min(9, attacker.momentum + profile.momentumGain);
  if (kind === 'finisher') attacker.momentum = 0;

  events.push(blocked ? { type: 'block', kind, by: attacker.side } : { type: 'land', kind, by: attacker.side, damage: dmg });
  if (victim.hp <= 0) events.push({ type: 'ko', loser: victim.side });
}

/** Advance an attacker's attack timeline, resolving a hit during active frames. */
function progressAttack(attacker: Fighter, victim: Fighter, dt: number, events: ArcadeEvent[]): void {
  if (attacker.state !== 'attack' || !attacker.attack) return;
  const kind = attacker.attack;
  const profile = ATTACKS[kind];
  attacker.attackElapsed += dt;

  const inActive =
    attacker.attackElapsed >= profile.windup &&
    attacker.attackElapsed < profile.windup + profile.active;

  if (inActive && !attacker.hasHit) {
    const dist = Math.abs(attacker.x - victim.x);
    const facingVictim = (victim.x - attacker.x) * attacker.facing >= 0;
    const sameHeight = Math.abs(attacker.y - victim.y) <= VERTICAL_HIT_THRESHOLD;
    if (dist <= profile.range && facingVictim && sameHeight && victim.state !== 'ko') {
      applyHit(attacker, victim, kind, events);
      attacker.hasHit = true;
    }
  }

  if (attacker.attackElapsed >= attackDuration(kind)) {
    if (!attacker.hasHit) events.push({ type: 'whiff', kind, by: attacker.side });
    attacker.state = 'idle';
    attacker.attack = null;
    attacker.attackElapsed = 0;
  }
}

/** Auto-face toward the opponent when free to turn. */
function faceToward(f: Fighter, other: Fighter): void {
  if (f.state === 'attack' || f.state === 'ko') return;
  f.facing = other.x >= f.x ? 1 : -1;
}

/** Integrate gravity / vertical motion. */
function applyGravity(f: Fighter, dt: number): void {
  if (f.y <= 0 && f.vy <= 0) {
    f.y = 0;
    f.vy = 0;
    return;
  }
  f.vy -= GRAVITY * dt;
  f.y = Math.max(0, f.y + f.vy * dt);
  if (f.y === 0) f.vy = 0;
}

function tryJump(f: Fighter, events: ArcadeEvent[]): void {
  if (isGrounded(f) && canAct(f) && !f.blocking) {
    f.vy = JUMP_VELOCITY;
    f.y = 0.01;
    events.push({ type: 'jump', by: f.side });
  }
}

// --- AI --------------------------------------------------------------------

function decideAi(state: ArcadeState, dt: number, rng: () => number, events: ArcadeEvent[]): void {
  const ai = state.opponent;
  const foe = state.player;

  // Reactive block: if the player is winding up an attack at close range, the
  // AI may raise its guard (more often the more skilled it is).
  state.aiBlockTimer = Math.max(0, state.aiBlockTimer - dt);
  if (canAct(ai) && isGrounded(ai)) {
    const skill = (ai.stats.tec + ai.stats.sta) / 20;
    const dist = Math.abs(ai.x - foe.x);
    if (foe.state === 'attack' && dist <= ATTACKS.kick.range && state.aiBlockTimer <= 0 && rng() < 0.5 * skill) {
      state.aiBlockTimer = 0.3;
    }
  }
  ai.blocking = state.aiBlockTimer > 0;
  if (ai.blocking) return; // committed to the guard this frame

  if (!canAct(ai)) return;
  state.aiTimer -= dt;
  const dist = Math.abs(ai.x - foe.x);
  // Aggression & reflexes scale with the opponent's offense.
  const skill = (ai.stats.str + ai.stats.tec) / 20; // ~0.3..1.0

  if (state.aiTimer <= 0) {
    if (dist > ATTACKS.kick.range) {
      state.aiIntent = 'approach';
    } else if (rng() < 0.12 * (1 - skill)) {
      state.aiIntent = 'retreat';
    } else {
      state.aiIntent = 'attack';
    }
    // More aggressive cadence: faster the more skilled the opponent.
    state.aiTimer = 0.28 + (1 - skill) * 0.45 + rng() * 0.22;
  }

  // Occasionally hop in to close distance or bait (skilled opponents jump more).
  if (isGrounded(ai) && dist > ATTACKS.grapple.range && dist < 260 && rng() < 0.02 + 0.03 * skill) {
    tryJump(ai, events);
  }

  if (state.aiIntent === 'attack') {
    const r = rng();
    if (dist <= ATTACKS.grapple.range && canFinisher(ai) && r < 0.45) startAttack(ai, 'finisher');
    else if (dist <= ATTACKS.grapple.range && r < 0.7) startAttack(ai, 'grapple');
    else if (dist <= ATTACKS.kick.range && r < 0.9) startAttack(ai, 'kick');
    else if (dist <= ATTACKS.punch.range) startAttack(ai, 'punch');
    state.aiIntent = 'approach';
  }
}

function moveAi(state: ArcadeState, dt: number): void {
  const ai = state.opponent;
  const foe = state.player;
  if (!canAct(ai) || ai.blocking) return;
  const dist = Math.abs(ai.x - foe.x);
  const speed = (220 + ai.stats.sta * 7) * dt;
  let dir = 0;
  if (state.aiIntent === 'approach' && dist > FIGHTER_REACH) dir = foe.x > ai.x ? 1 : -1;
  else if (state.aiIntent === 'retreat') dir = foe.x > ai.x ? -1 : 1;
  if (dir !== 0) {
    ai.x = clampX(ai.x + dir * speed);
    if (isGrounded(ai)) ai.state = 'walk';
  } else if (ai.state === 'walk') {
    ai.state = 'idle';
  }
}

// --- Entrance --------------------------------------------------------------

function stepEntrance(state: ArcadeState, input: PlayerInput, dt: number): void {
  const skip = input.jump || input.punch || input.kick || input.grapple || input.finisher;
  state.entranceTimer = Math.max(0, state.entranceTimer - dt - (skip ? ENTRANCE_DUR : 0));

  const entering = state.entranceSide === 'player' ? state.player : state.opponent;
  // Walk the entering wrestler from the edge toward their mark.
  const t = 1 - state.entranceTimer / ENTRANCE_DUR;
  entering.x = entering.x + (entering.markX - entering.x) * Math.min(1, t * 1.6);
  entering.state = Math.abs(entering.x - entering.markX) > 4 ? 'walk' : 'idle';

  if (state.entranceTimer <= 0) {
    entering.x = entering.markX;
    entering.state = 'idle';
    if (state.entranceSide === 'player') {
      // Cue the opponent's walk-out next.
      state.entranceSide = 'opponent';
      state.entranceTimer = ENTRANCE_DUR;
    } else {
      // Both out — start the fight.
      state.entranceSide = null;
      state.phase = 'fight';
      state.startCountdown = COUNTDOWN_DUR;
    }
  }
}

// --- Main step -------------------------------------------------------------

export function stepArcade(
  prev: ArcadeState,
  input: PlayerInput,
  dt: number,
  rng: () => number = Math.random,
): { state: ArcadeState; events: ArcadeEvent[] } {
  const events: ArcadeEvent[] = [];
  if (prev.outcome) return { state: prev, events };

  const state: ArcadeState = {
    ...prev,
    player: { ...prev.player },
    opponent: { ...prev.opponent },
  };
  state.elapsed += dt;

  // Entrances: walk-outs before the bell.
  if (state.phase === 'entrance') {
    stepEntrance(state, input, dt);
    return { state, events };
  }

  // "READY? / FIGHT!" — control is frozen but fighters still face off.
  if (state.startCountdown > 0) {
    state.startCountdown = Math.max(0, state.startCountdown - dt);
    faceToward(state.player, state.opponent);
    faceToward(state.opponent, state.player);
    return { state, events };
  }

  // Tick hitstun.
  for (const f of [state.player, state.opponent]) {
    if (f.stunTimer > 0) {
      f.stunTimer = Math.max(0, f.stunTimer - dt);
      if (f.stunTimer === 0 && f.state === 'hit') f.state = 'idle';
    }
  }

  faceToward(state.player, state.opponent);
  faceToward(state.opponent, state.player);

  // --- Player control ---
  const p = state.player;
  if (canAct(p)) {
    // Block (held) — only while grounded; locks movement & attacks.
    p.blocking = input.block && isGrounded(p);

    if (!p.blocking) {
      if (input.jump) tryJump(p, events);

      let dir = 0;
      if (input.left) dir -= 1;
      if (input.right) dir += 1;
      if (dir !== 0) {
        const spd = isGrounded(p) ? MOVE_SPEED : AIR_MOVE_SPEED;
        p.x = clampX(p.x + dir * spd * dt);
        const gap = p.x - state.opponent.x;
        if (Math.abs(gap) < FIGHTER_REACH) {
          const side = gap === 0 ? -dir : Math.sign(gap);
          p.x = clampX(state.opponent.x + side * FIGHTER_REACH);
        }
        if (isGrounded(p)) p.state = 'walk';
      } else if (p.state === 'walk') {
        p.state = 'idle';
      }

      // Edge-triggered attacks (priority: finisher > grapple > kick > punch).
      if (input.finisher) startAttack(p, 'finisher');
      else if (input.grapple) startAttack(p, 'grapple');
      else if (input.kick) startAttack(p, 'kick');
      else if (input.punch) startAttack(p, 'punch');
    }
  } else {
    p.blocking = false;
  }

  // --- Opponent AI ---
  decideAi(state, dt, rng, events);
  moveAi(state, dt);

  // --- Vertical integration ---
  applyGravity(state.player, dt);
  applyGravity(state.opponent, dt);

  // --- Resolve attacks (both directions) ---
  progressAttack(state.player, state.opponent, dt, events);
  progressAttack(state.opponent, state.player, dt, events);

  // --- Outcome ---
  if (state.opponent.hp <= 0) {
    state.outcome = 'win';
    state.opponent.state = 'ko';
  } else if (state.player.hp <= 0) {
    state.outcome = 'loss';
    state.player.state = 'ko';
  }

  return { state, events };
}
