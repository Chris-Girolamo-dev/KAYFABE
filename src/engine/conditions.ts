import type { Condition, GameState, Stat, FlagValue, Alignment } from './types';
import { getHeat, getTrust, getAlignment } from './relationships';

/**
 * Condition builders. Content authors compose these instead of hand-writing
 * predicates, which keeps gating logic consistent and testable. A Choice's
 * `condition` is just `(state) => boolean`, so these are interchangeable.
 */

export function evaluate(condition: Condition | undefined, state: GameState): boolean {
  return condition ? condition(state) : true;
}

export const statAtLeast = (stat: Stat, min: number): Condition => (s) =>
  s.player.stats[stat] >= min;

export const heatAtLeast = (charId: string, min: number): Condition => (s) =>
  getHeat(s, charId) >= min;

export const heatBelow = (charId: string, max: number): Condition => (s) =>
  getHeat(s, charId) < max;

export const trustAtLeast = (charId: string, min: number): Condition => (s) =>
  getTrust(s, charId) >= min;

export const alignmentIs = (alignment: Alignment): Condition => (s) =>
  getAlignment(s) === alignment;

export const flagEquals = (key: string, value: FlagValue): Condition => (s) =>
  s.flags[key] === value;

export const flagIsTrue = (key: string): Condition => (s) => s.flags[key] === true;

export const flagAtLeast = (key: string, min: number): Condition => (s) => {
  const v = s.flags[key];
  return typeof v === 'number' && v >= min;
};

// Combinators.
export const all = (...conds: Condition[]): Condition => (s) => conds.every((c) => c(s));
export const any = (...conds: Condition[]): Condition => (s) => conds.some((c) => c(s));
export const not = (cond: Condition): Condition => (s) => !cond(s);
