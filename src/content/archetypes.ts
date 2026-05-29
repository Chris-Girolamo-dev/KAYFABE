import type { Archetype, ArchetypeId } from '../engine/types';

export const ARCHETYPES: Record<ArchetypeId, Archetype> = {
  powerhouse: {
    id: 'powerhouse',
    name: 'Powerhouse',
    blurb: 'A wall of muscle. You hit like a truck and soak punishment, but you grapple clumsily.',
    stats: { str: 8, tec: 4, cha: 5, sta: 7 },
  },
  highflyer: {
    id: 'highflyer',
    name: 'High-flyer',
    blurb: 'Electric and charismatic. The crowd loves the risk — your finisher brings the house down.',
    stats: { str: 4, tec: 7, cha: 8, sta: 5 },
  },
  technician: {
    id: 'technician',
    name: 'Technician',
    blurb: 'A surgeon on the mat. Your grapples rarely miss, but you lack star-power flash.',
    stats: { str: 5, tec: 9, cha: 4, sta: 7 },
  },
  brawler: {
    id: 'brawler',
    name: 'Brawler',
    blurb: 'A scrapper with no weak spot. Balanced across the board — adaptable to any fight.',
    stats: { str: 7, tec: 5, cha: 6, sta: 6 },
  },
};
