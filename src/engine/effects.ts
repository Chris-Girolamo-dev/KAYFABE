import type { Effect, GameState, Relationship } from './types';

/** Clamp helper — heat/trust never go negative; stats stay 1..10. */
const clampLow = (n: number) => (n < 0 ? 0 : n);
const clampStat = (n: number) => Math.max(1, Math.min(10, n));

function withRelationship(
  state: GameState,
  charId: string,
  patch: (r: Relationship) => Relationship,
): GameState {
  const current = state.relationships[charId] ?? { heat: 0, trust: 0 };
  return {
    ...state,
    relationships: {
      ...state.relationships,
      [charId]: patch(current),
    },
  };
}

/**
 * Apply a single effect, returning a new GameState. Pure: never mutates input.
 */
export function applyEffect(state: GameState, effect: Effect): GameState {
  switch (effect.type) {
    case 'adjustHeat':
      return withRelationship(state, effect.charId, (r) => ({
        ...r,
        heat: clampLow(r.heat + effect.delta),
      }));

    case 'adjustTrust':
      return withRelationship(state, effect.charId, (r) => ({
        ...r,
        trust: clampLow(r.trust + effect.delta),
      }));

    case 'adjustRep':
      return {
        ...state,
        player: {
          ...state.player,
          faceRep: clampLow(state.player.faceRep + (effect.face ?? 0)),
          heelRep: clampLow(state.player.heelRep + (effect.heel ?? 0)),
        },
      };

    case 'setFlag':
      return {
        ...state,
        flags: { ...state.flags, [effect.key]: effect.value },
      };

    case 'adjustStat':
      return {
        ...state,
        player: {
          ...state.player,
          stats: {
            ...state.player.stats,
            [effect.stat]: clampStat(state.player.stats[effect.stat] + effect.delta),
          },
        },
      };

    default: {
      // Exhaustiveness guard — a new Effect variant will fail typecheck here.
      const _never: never = effect;
      return _never;
    }
  }
}

/** Fold a list of effects left-to-right. */
export function applyEffects(state: GameState, effects: Effect[] = []): GameState {
  return effects.reduce(applyEffect, state);
}
