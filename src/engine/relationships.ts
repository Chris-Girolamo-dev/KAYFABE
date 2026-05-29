import type { GameState, Relationship, RelationshipTier, Alignment } from './types';

const EMPTY: Relationship = { heat: 0, trust: 0 };

/** Always returns a relationship, defaulting to neutral for unknown characters. */
export function getRelationship(state: GameState, charId: string): Relationship {
  return state.relationships[charId] ?? EMPTY;
}

export function getHeat(state: GameState, charId: string): number {
  return getRelationship(state, charId).heat;
}

export function getTrust(state: GameState, charId: string): number {
  return getRelationship(state, charId).trust;
}

/** Narrative tier derived from heat (PRD §3.2). */
export function tierFromHeat(heat: number): RelationshipTier {
  if (heat <= 0) return 'neutral';
  if (heat <= 2) return 'friction';
  if (heat <= 5) return 'rivalry';
  if (heat <= 8) return 'bloodfeud';
  return 'nemesis';
}

export function getTier(state: GameState, charId: string): RelationshipTier {
  return tierFromHeat(getHeat(state, charId));
}

export const TIER_LABEL: Record<RelationshipTier, string> = {
  neutral: 'Neutral',
  friction: 'Friction',
  rivalry: 'Rivalry',
  bloodfeud: 'Blood Feud',
  nemesis: 'Nemesis',
};

/** Current alignment: whichever rep is higher; tie/zero = neutral (PRD §3.1). */
export function getAlignment(state: GameState): Alignment {
  const { faceRep, heelRep } = state.player;
  if (faceRep === heelRep) return 'neutral';
  return faceRep > heelRep ? 'face' : 'heel';
}

/** How strongly the crowd reads the player = magnitude of the rep gap. */
export function getAlignmentMagnitude(state: GameState): number {
  return Math.abs(state.player.faceRep - state.player.heelRep);
}
