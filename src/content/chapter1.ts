import type { Scene } from '../engine/types';
import { statAtLeast } from '../engine/conditions';
import { getHeat } from '../engine/relationships';

/**
 * Chapter 1 — "The Debut" (PRD §4.2)
 * Establishes identity, alignment, and the first rivalry (Marcus Kane).
 * Exit state: an identity, an alignment, and persistent Kane heat (1–4+).
 */
export const CHAPTER1: Scene[] = [
  {
    id: 'c1_arrival',
    chapter: 1,
    title: 'Gorilla Position',
    body: (s) =>
      `The corridor behind the Apex Wrestling curtain smells like sweat and floor cleaner. ` +
      `Tonight you debut. A production assistant clips a mic to your collar and mutters, "You're on in five, ${s.player.name}." ` +
      `Beyond the black drape, eight hundred people are chanting for blood that isn't yours yet.\n\n` +
      `This is the moment you've chased your whole life. How do you walk through that curtain?`,
    choices: [
      {
        id: 'c1_arrival_confident',
        label: 'Stride out grinning — own the room.',
        effects: [{ type: 'setFlag', key: 'debut_entrance', value: 'confident' }],
        next: 'c1_promo',
      },
      {
        id: 'c1_arrival_intense',
        label: 'Stalk out cold and silent — let them wonder.',
        effects: [{ type: 'setFlag', key: 'debut_entrance', value: 'intense' }],
        next: 'c1_promo',
      },
    ],
  },

  {
    id: 'c1_promo',
    chapter: 1,
    title: 'The Debut Promo',
    body: `The lights hit you. A microphone is thrust into your hand. The crowd doesn't know whether to cheer or boo — that's your decision to make, right now, in front of all of them.`,
    choices: [
      {
        id: 'c1_promo_face',
        label: '"I fought my whole life to stand here — and I fight for every one of you."',
        effects: [
          { type: 'adjustRep', face: 4 },
          { type: 'setFlag', key: 'c1_promo', value: 'face' },
        ],
        next: 'c1_kane',
      },
      {
        id: 'c1_promo_heel',
        label: '"Look around. Not one of you belongs in the same building as me."',
        effects: [
          { type: 'adjustRep', heel: 4 },
          { type: 'setFlag', key: 'c1_promo', value: 'heel' },
        ],
        next: 'c1_kane',
      },
      {
        id: 'c1_promo_starmaker',
        // CHA-gated: only a natural talker can pull off the tightrope walk.
        label: '[Charisma] Work the crowd on a knife-edge — make them love to hate you.',
        condition: statAtLeast('cha', 7),
        effects: [
          { type: 'adjustRep', face: 3, heel: 3 },
          { type: 'setFlag', key: 'c1_promo', value: 'starmaker' },
          { type: 'setFlag', key: 'crowd_electric', value: true },
        ],
        next: 'c1_kane',
      },
    ],
  },

  {
    id: 'c1_kane',
    chapter: 1,
    title: 'The Enforcer',
    body: (s) => {
      const electric = s.flags.crowd_electric === true;
      return (
        `You come through the curtain still buzzing${electric ? ', the crowd noise ringing in your ears like a bell' : ''}. ` +
        `A slab of a man is waiting in the half-dark — Marcus Kane, the locker room's self-appointed gatekeeper. ` +
        `He blocks the corridor with his shoulder.\n\n` +
        `"Cute. Real cute," he says, not smiling. "Out here you think the crowd makes you. Back here, ` +
        `I decide who eats and who gets sent home. So let's hear it, kid. What are you to me?"`
      );
    },
    choices: [
      {
        id: 'c1_kane_defer',
        label: '"I respect the veterans. I just want to earn my spot." (defuse)',
        effects: [
          { type: 'adjustHeat', charId: 'kane', delta: 1 },
          { type: 'adjustTrust', charId: 'kane', delta: 2 },
          { type: 'setFlag', key: 'kane_path', value: 'respect' },
        ],
        next: 'c1_kane_match_intro',
      },
      {
        id: 'c1_kane_stand',
        label: '"I came to take a spot, not ask for one." (stand your ground)',
        effects: [
          { type: 'adjustHeat', charId: 'kane', delta: 3 },
          { type: 'setFlag', key: 'kane_path', value: 'rival' },
        ],
        next: 'c1_kane_match_intro',
      },
      {
        id: 'c1_kane_disrespect',
        label: '"You? You\'re the guy whose spot I\'m about to take." (humiliate him)',
        effects: [
          { type: 'adjustHeat', charId: 'kane', delta: 4 },
          { type: 'adjustRep', heel: 2 },
          { type: 'setFlag', key: 'kane_path', value: 'enemy' },
        ],
        next: 'c1_kane_match_intro',
      },
    ],
  },

  {
    id: 'c1_kane_match_intro',
    chapter: 1,
    title: 'Booked',
    body: (s) => {
      const heat = getHeat(s, 'kane');
      const venom =
        heat >= 4
          ? `Kane's jaw flexes. "Oh, you and me have a problem now." He's not booking a match. He's booking a beating.`
          : heat >= 3
            ? `Kane snorts. "Big talk. Let's see it in the ring, rookie."`
            : `Kane studies you a moment, then nods slowly. "Alright. Respectful. Let's still see what you've got."`;
      return (
        `${venom}\n\n` +
        `Calloway's voice crackles over the corridor speaker: "Change of plans, people. Kane — you're christening the new kid. Ring. Now."\n\n` +
        `Your debut match. Against the one man who already wants you gone.`
      );
    },
    choices: [
      {
        id: 'c1_kane_match_go',
        label: 'Head to the ring.',
        effects: [],
        next: 'c1_kane_match',
      },
    ],
  },

  {
    id: 'c1_kane_match',
    chapter: 1,
    title: 'Debut Match — vs. Marcus Kane',
    body: `Kane rolls his shoulders and cracks his neck. The bell is seconds away.`,
    match: {
      opponentId: 'kane',
      stipulation: 'Singles Match',
      // Losing your debut to Kane stings worse — the feud festers harder.
      onWinEffects: [{ type: 'adjustHeat', charId: 'kane', delta: 1 }],
      onLossEffects: [{ type: 'adjustHeat', charId: 'kane', delta: 2 }],
    },
    onMatchWin: 'c1_win',
    onMatchLoss: 'c1_loss',
  },

  {
    id: 'c1_win',
    chapter: 1,
    title: 'Statement Made',
    body: () =>
      `You drop Kane in the center of the ring and the referee's hand slaps the mat three times. ` +
      `The crowd erupts. Kane rolls to the floor, staring up at you with something between fury and grudging recalculation.\n\n` +
      `You didn't just survive your debut. You announced yourself. Calloway, watching from the ramp, scribbles something on his clipboard.\n\n` +
      `(Your charisma grows from the moment — the business is about moments like this.)`,
    onEnter: [
      { type: 'adjustStat', stat: 'cha', delta: 1 },
      { type: 'adjustRep', face: 1 },
      { type: 'setFlag', key: 'c1_result', value: 'win' },
    ],
    choices: [
      { id: 'c1_win_next', label: 'End of Chapter 1 →', effects: [], next: 'c2_start' },
    ],
  },

  {
    id: 'c1_loss',
    chapter: 1,
    title: 'Welcome to Apex',
    body: () =>
      `Kane catches you flush and the lights go white. You kick out late — too late. Three count.\n\n` +
      `He leans over you as the crowd jeers, close enough that only you can hear: "That's the difference between wanting it and being it. ` +
      `Now you know what I'm worth." The loss burns. It also lights something in you.\n\n` +
      `(Your resolve hardens — you'll carry this forward.)`,
    onEnter: [
      { type: 'adjustStat', stat: 'sta', delta: 1 },
      { type: 'setFlag', key: 'c1_result', value: 'loss' },
    ],
    choices: [
      { id: 'c1_loss_next', label: 'End of Chapter 1 →', effects: [], next: 'c2_start' },
    ],
  },
];
