import type { ContentRegistry, Scene, ChapterMeta } from '../engine/types';
import { ARCHETYPES } from './archetypes';
import { CHARACTERS } from './characters';
import { CHAPTER1 } from './chapter1';
import { CHAPTER2 } from './chapter2';
import { CHAPTER3 } from './chapter3';

const ALL_SCENES: Scene[] = [...CHAPTER1, ...CHAPTER2, ...CHAPTER3];

// Index scenes by id, failing loudly on duplicates (a content authoring bug).
function indexScenes(scenes: Scene[]): Record<string, Scene> {
  const map: Record<string, Scene> = {};
  for (const scene of scenes) {
    if (map[scene.id]) {
      throw new Error(`[kayfabe] Duplicate scene id: ${scene.id}`);
    }
    map[scene.id] = scene;
  }
  return map;
}

const CHAPTERS: ChapterMeta[] = [
  { number: 1, title: 'The Debut', startSceneId: 'c1_arrival' },
  { number: 2, title: 'Choosing Sides', startSceneId: 'c2_start' },
  { number: 3, title: 'The Climb', startSceneId: 'c3_start' },
];

export const content: ContentRegistry = {
  scenes: indexScenes(ALL_SCENES),
  characters: CHARACTERS,
  chapters: CHAPTERS,
  archetypes: ARCHETYPES,
  startSceneId: 'c1_arrival',
};

/**
 * Dev-only integrity check: every `next`/`onMatchWin`/`onMatchLoss` target must
 * resolve to a real scene, and every match opponent must be a known character.
 * Catches dangling links before they crash a playthrough.
 */
export function validateContent(): string[] {
  const errors: string[] = [];
  const ids = new Set(Object.keys(content.scenes));
  for (const scene of ALL_SCENES) {
    const targets: Array<[string, string | undefined]> = [
      ['onMatchWin', scene.onMatchWin],
      ['onMatchLoss', scene.onMatchLoss],
    ];
    for (const choice of scene.choices ?? []) {
      targets.push([`choice ${choice.id}.next`, choice.next]);
    }
    for (const [label, target] of targets) {
      if (target && !ids.has(target)) {
        errors.push(`Scene "${scene.id}" → ${label} points to missing scene "${target}"`);
      }
    }
    if (scene.match && !content.characters[scene.match.opponentId]) {
      errors.push(`Scene "${scene.id}" match opponent "${scene.match.opponentId}" not in roster`);
    }
    if (scene.match && !scene.onMatchWin) {
      errors.push(`Match scene "${scene.id}" missing onMatchWin`);
    }
    if (scene.match && !scene.onMatchLoss) {
      errors.push(`Match scene "${scene.id}" missing onMatchLoss`);
    }
  }
  return errors;
}
