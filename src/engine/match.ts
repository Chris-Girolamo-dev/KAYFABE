import type {
  Combatant,
  GameState,
  MatchAction,
  MatchDefinition,
  MatchState,
  StatBlock,
} from './types';

// ============================================================================
// Match resolution (PRD §3.5). Turn-based, abstract, fast. Pure functions so
// the whole loop is unit-testable; randomness is injected as an RNG argument.
// Clean extension points are intentional: resolveTurn + MatchDefinition.
// ============================================================================

export const BASE_HP = 100;
export const FINISHER_MOMENTUM_COST = 3;

export type Rng = () => number; // returns [0, 1)

const clampHp = (n: number) => Math.max(0, n);

function makeCombatant(
  id: string,
  name: string,
  stats: StatBlock,
  hpBonus = 0,
): Combatant {
  const maxHp = BASE_HP + hpBonus;
  return { id, name, hp: maxHp, maxHp, momentum: 0, stats };
}

export function createMatch(
  player: { id: string; name: string; stats: StatBlock },
  opponent: { id: string; name: string; stats: StatBlock },
  def: MatchDefinition,
): MatchState {
  return {
    player: makeCombatant(player.id, player.name, player.stats),
    opponent: makeCombatant(
      opponent.id,
      opponent.name,
      opponent.stats,
      def.opponentHpBonus ?? 0,
    ),
    log: [`The bell rings. ${player.name} vs. ${opponent.name}!`],
    outcome: null,
    turn: 'player',
  };
}

// --- Damage model ----------------------------------------------------------

export function strikeDamage(stats: StatBlock): number {
  return 6 + Math.round(stats.str * 1.1); // reliable, STR-scaled
}

export function grappleDamage(stats: StatBlock): number {
  return 9 + Math.round(stats.tec * 1.4); // bigger, TEC-scaled
}

export function grappleHitChance(stats: StatBlock): number {
  return Math.min(0.95, 0.5 + stats.tec * 0.04);
}

export function finisherDamage(stats: StatBlock): number {
  return 24 + Math.round(stats.cha * 1.6); // large, CHA-scaled
}

export function counterDamage(stats: StatBlock): number {
  return 5 + Math.round(stats.str * 0.8);
}

export function opponentDamage(stats: StatBlock): number {
  return 5 + Math.round((stats.str + stats.tec) * 0.45);
}

export function canFinish(c: Combatant): boolean {
  return c.momentum >= FINISHER_MOMENTUM_COST;
}

// --- Turn resolution -------------------------------------------------------

function finalize(state: MatchState): MatchState {
  if (state.opponent.hp <= 0) {
    return { ...state, outcome: 'win', turn: 'player' };
  }
  if (state.player.hp <= 0) {
    return { ...state, outcome: 'loss', turn: 'player' };
  }
  return state;
}

/** Resolve the player's chosen action. Returns new state + appended log. */
export function playerAction(
  state: MatchState,
  action: MatchAction,
  rng: Rng = Math.random,
): MatchState {
  if (state.outcome) return state;

  let player = { ...state.player };
  let opponent = { ...state.opponent };
  const log = [...state.log];

  switch (action) {
    case 'strike': {
      const dmg = strikeDamage(player.stats);
      opponent = { ...opponent, hp: clampHp(opponent.hp - dmg) };
      player = { ...player, momentum: player.momentum + 1 };
      log.push(`${player.name} lands a strike for ${dmg}. (+1 momentum)`);
      break;
    }
    case 'grapple': {
      const hit = rng() < grappleHitChance(player.stats);
      if (hit) {
        const dmg = grappleDamage(player.stats);
        opponent = { ...opponent, hp: clampHp(opponent.hp - dmg) };
        player = { ...player, momentum: player.momentum + 1 };
        log.push(`${player.name} hits a grapple for ${dmg}! (+1 momentum)`);
      } else {
        const dmg = counterDamage(opponent.stats);
        player = { ...player, hp: clampHp(player.hp - dmg) };
        log.push(`${opponent.name} counters the grapple for ${dmg}!`);
      }
      break;
    }
    case 'finisher': {
      if (!canFinish(player)) {
        log.push(`No momentum for a finisher yet (need ${FINISHER_MOMENTUM_COST}).`);
        return { ...state, log }; // illegal move, no turn consumed
      }
      const dmg = finisherDamage(player.stats);
      opponent = { ...opponent, hp: clampHp(opponent.hp - dmg) };
      player = { ...player, momentum: 0 };
      log.push(`${player.name} hits the FINISHER for ${dmg}!! 💥`);
      break;
    }
  }

  const next = finalize({ ...state, player, opponent, log, turn: 'opponent' });
  return next;
}

/** Resolve the opponent's reaction. Simple weighted AI (PRD: do not over-engineer). */
export function opponentTurn(state: MatchState, rng: Rng = Math.random): MatchState {
  if (state.outcome || state.turn !== 'opponent') return state;

  let player = { ...state.player };
  const opponent = { ...state.opponent };
  const log = [...state.log];

  // ~75% the opponent attacks, else they reset/stalk (no damage) — keeps pace.
  if (rng() < 0.75) {
    const dmg = opponentDamage(opponent.stats);
    player = { ...player, hp: clampHp(player.hp - dmg) };
    log.push(`${opponent.name} fires back for ${dmg}.`);
  } else {
    log.push(`${opponent.name} circles, looking for an opening.`);
  }

  return finalize({ ...state, player, log, turn: 'player' });
}

/** Convenience: resolve a full round (player action + opponent reaction). */
export function resolveTurn(
  state: MatchState,
  action: MatchAction,
  rng: Rng = Math.random,
): MatchState {
  const afterPlayer = playerAction(state, action, rng);
  if (afterPlayer.outcome || afterPlayer.turn !== 'opponent') return afterPlayer;
  return opponentTurn(afterPlayer, rng);
}

/** Pick the effects to apply to GameState based on match outcome. */
export function matchOutcomeEffects(def: MatchDefinition, outcome: 'win' | 'loss') {
  return outcome === 'win' ? (def.onWinEffects ?? []) : (def.onLossEffects ?? []);
}

// Re-export for callers that build a player combatant from GameState.
export function playerCombatantInput(state: GameState, fallbackId = 'player') {
  return {
    id: fallbackId,
    name: state.player.name || 'You',
    stats: state.player.stats,
  };
}
