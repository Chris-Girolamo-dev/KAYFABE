import type { Character } from '../engine/types';

/**
 * The Apex Wrestling roster (PRD §4.1). All original characters. Calloway is a
 * non-combatant authority figure. Heat/trust toward each is tracked per-save.
 */
export const CHARACTERS: Record<string, Character> = {
  kane: {
    id: 'kane',
    name: 'Marcus Kane',
    archetype: 'brawler',
    stats: { str: 8, tec: 6, cha: 5, sta: 8 },
    bio: 'Veteran locker-room enforcer. Proud, territorial, and convinced rookies should be seen and not heard. Your first wall.',
    combatant: true,
  },
  cross: {
    id: 'cross',
    name: "D'Vante Cross",
    archetype: 'highflyer',
    stats: { str: 5, tec: 8, cha: 9, sta: 6 },
    bio: 'A blazing high-flyer who debuted the same night you did. Could be your closest ally — or the rival chasing the same spotlight.',
    combatant: true,
  },
  renner: {
    id: 'renner',
    name: '"The Surgeon" Aldo Renner',
    archetype: 'technician',
    stats: { str: 6, tec: 10, cha: 7, sta: 8 },
    bio: "Apex's top heel and reigning measuring stick. Cold, methodical, untouchable. The climb everyone eventually has to make.",
    combatant: true,
  },
  vega: {
    id: 'vega',
    name: 'Ruby Vega',
    archetype: 'technician',
    stats: { str: 5, tec: 8, cha: 7, sta: 7 },
    bio: 'Savvy mid-card veteran who has seen a hundred rookies come and go. She can sharpen you into a star — or expose you as a fraud.',
    combatant: true,
  },
  calloway: {
    id: 'calloway',
    name: 'Vince Calloway',
    archetype: 'brawler', // unused; non-combatant
    stats: { str: 4, tec: 4, cha: 8, sta: 5 },
    bio: 'The promoter who signs the checks and books the cards. He does not care who you are — only how many tickets your name sells.',
    combatant: false,
  },
};

export const ROSTER_ORDER = ['kane', 'cross', 'renner', 'vega', 'calloway'];
