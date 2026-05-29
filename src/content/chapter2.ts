import type { Scene } from '../engine/types';
import { all, heatAtLeast, trustAtLeast, not } from '../engine/conditions';
import { getHeat, getTrust, getAlignment, tierFromHeat } from '../engine/relationships';

/**
 * Chapter 2 — "Choosing Sides" (PRD §4.3)
 * Introduces Cross and Vega; forces a relationship decision. Kane heat from
 * Ch.1 colors the scenes and can trigger an interference beat at high heat.
 * Exit state: at least two tracked relationships beyond Kane, and a faction lean.
 */
export const CHAPTER2: Scene[] = [
  {
    id: 'c2_start',
    chapter: 2,
    title: 'Chapter 2 — Choosing Sides',
    body: (s) => {
      const wonDebut = s.flags.c1_result === 'win';
      const align = getAlignment(s);
      const kaneTier = tierFromHeat(getHeat(s, 'kane'));
      const crowdLine =
        align === 'face'
          ? 'The crowd has decided they like you.'
          : align === 'heel'
            ? 'The crowd has decided they hate you — which, in this business, is its own kind of love.'
            : 'The crowd is still making up its mind about you.';
      const kaneLine =
        kaneTier === 'bloodfeud' || kaneTier === 'nemesis'
          ? `Kane won't even share a locker room with you anymore. Whatever started on your debut has turned personal.`
          : kaneTier === 'rivalry'
            ? `Kane still glares holes through you across the locker room, but he's keeping his distance — for now.`
            : `Kane has, to your surprise, left you mostly alone since your debut.`;
      return (
        `Three weeks in Apex. ${wonDebut ? 'Your debut win is still being replayed on the highlight reels.' : 'You took a loss on debut, but you took it standing — people noticed.'} ` +
        `${crowdLine} ${kaneLine}\n\n` +
        `You're lacing your boots when two very different shadows fall across you.`
      );
    },
    choices: [{ id: 'c2_start_go', label: 'Look up.', effects: [], next: 'c2_cross' }],
  },

  {
    id: 'c2_cross',
    chapter: 2,
    title: 'The Other Rookie',
    body: `D'Vante Cross drops onto the bench beside you, all easy grin and restless energy — the other hot debut everyone's talking about. "So you're the one they're comparing me to," he says. "Management's only got room to push one rookie hard this quarter. Funny how that works." He offers a fist. The offer underneath the offer is obvious: are we a team, or are we a problem?`,
    choices: [
      {
        id: 'c2_cross_ally',
        label: 'Bump his fist. "Two of us push harder than one. Let\'s run together."',
        effects: [
          { type: 'adjustTrust', charId: 'cross', delta: 4 },
          { type: 'setFlag', key: 'cross_path', value: 'ally' },
        ],
        next: 'c2_vega',
      },
      {
        id: 'c2_cross_rival',
        label: 'Leave him hanging. "Only one of us is getting pushed. It\'s me."',
        effects: [
          { type: 'adjustHeat', charId: 'cross', delta: 4 },
          { type: 'adjustRep', heel: 1 },
          { type: 'setFlag', key: 'cross_path', value: 'rival' },
        ],
        next: 'c2_vega',
      },
      {
        id: 'c2_cross_wary',
        label: '"Ask me again when I know you\'re not just managing the competition."',
        effects: [
          { type: 'adjustTrust', charId: 'cross', delta: 1 },
          { type: 'adjustHeat', charId: 'cross', delta: 1 },
          { type: 'setFlag', key: 'cross_path', value: 'wary' },
        ],
        next: 'c2_vega',
      },
    ],
  },

  {
    id: 'c2_vega',
    chapter: 2,
    title: 'The Veteran',
    body: `The other shadow belongs to Ruby Vega, arms folded, leaning on the lockers like she's been there a hundred years. "Cute, the two of you fighting over a spotlight you don't know how to stand in yet," she says dryly. "I've buried better prospects than you in the opening match and gone to catering. Or — I could teach you how not to be one of them. Your call, rookie. I don't offer twice."`,
    choices: [
      {
        id: 'c2_vega_accept',
        label: 'Accept the mentorship. "Teach me. I\'ll do the work."',
        effects: [
          { type: 'adjustTrust', charId: 'vega', delta: 4 },
          { type: 'adjustStat', stat: 'tec', delta: 1 },
          { type: 'setFlag', key: 'vega_path', value: 'mentor' },
        ],
        next: 'c2_main_intro',
      },
      {
        id: 'c2_vega_reject',
        label: '"I learn by doing, not by being lectured." (test her)',
        effects: [
          { type: 'adjustHeat', charId: 'vega', delta: 3 },
          { type: 'setFlag', key: 'vega_path', value: 'reject' },
        ],
        next: 'c2_main_intro',
      },
    ],
  },

  {
    id: 'c2_main_intro',
    chapter: 2,
    title: 'The Booking Sheet',
    body: (s) => {
      const allied = getTrust(s, 'cross') >= 3 && s.flags.cross_path === 'ally';
      const crossRival = getHeat(s, 'cross') >= 3 && s.flags.cross_path === 'rival';
      const kaneHot = getHeat(s, 'kane') >= 4;

      let book: string;
      if (allied) {
        book = `Calloway has booked you and Cross as a tag team against the veterans. Cross slaps your shoulder. "Told you. Together."`;
      } else if (crossRival) {
        book = `Calloway has booked the obvious money match: you versus Cross, one-on-one, to settle which rookie is for real.`;
      } else {
        book = s.flags.vega_path === 'reject'
          ? `Calloway has booked you against Ruby Vega herself. "You wanted to learn by doing," she says coldly. "Class is in session."`
          : `Calloway puts you in a singles match against Vega — a test, not a punishment. "Show me what I'm working with," she says.`;
      }

      const kaneNote = kaneHot
        ? `\n\nAnd there's a note scrawled at the bottom of the sheet: Kane is "available at ringside." Nobody booked him there. He booked himself.`
        : ``;

      return `${book}${kaneNote}\n\nIt's almost bell time.`;
    },
    choices: [
      {
        id: 'c2_go_tag',
        label: 'Head to the ring.',
        condition: all(trustAtLeast('cross', 3)),
        effects: [],
        next: 'c2_match_tag',
      },
      {
        id: 'c2_go_cross',
        label: 'Head to the ring.',
        condition: all(not(trustAtLeast('cross', 3)), heatAtLeast('cross', 3)),
        effects: [],
        next: 'c2_match_cross',
      },
      {
        id: 'c2_go_vega',
        label: 'Head to the ring.',
        // Fallback: neither strongly allied nor rival with Cross.
        condition: all(not(trustAtLeast('cross', 3)), not(heatAtLeast('cross', 3))),
        effects: [],
        next: 'c2_match_vega',
      },
    ],
  },

  // --- Three possible main events --------------------------------------------
  {
    id: 'c2_match_tag',
    chapter: 2,
    title: 'Tag Match — w/ Cross vs. The Veterans',
    body: `Cross holds the ropes open for you. "I take the first fall, you finish it. Trust me." The veterans on the far corner crack their knuckles.`,
    match: {
      opponentId: 'kane',
      stipulation: 'Tag Team Match',
      // Cross watching your back eases the load.
      opponentHpBonus: -10,
      onWinEffects: [
        { type: 'adjustTrust', charId: 'cross', delta: 2 },
        { type: 'adjustRep', face: 2 },
      ],
      onLossEffects: [{ type: 'adjustHeat', charId: 'kane', delta: 1 }],
    },
    onMatchWin: 'c2_win',
    onMatchLoss: 'c2_loss',
  },
  {
    id: 'c2_match_cross',
    chapter: 2,
    title: 'Singles Match — vs. D\'Vante Cross',
    body: `No tag ropes tonight. Just you and Cross, and the question of which rookie Apex bets on. He's grinning, but his eyes aren't.`,
    match: {
      opponentId: 'cross',
      stipulation: 'Rookie Showcase',
      onWinEffects: [
        { type: 'adjustHeat', charId: 'cross', delta: 2 },
        { type: 'adjustRep', face: 1, heel: 1 },
      ],
      onLossEffects: [{ type: 'adjustHeat', charId: 'cross', delta: 3 }],
    },
    onMatchWin: 'c2_win',
    onMatchLoss: 'c2_loss',
  },
  {
    id: 'c2_match_vega',
    chapter: 2,
    title: 'Singles Match — vs. Ruby Vega',
    body: `Vega doesn't bother stretching. She's wrestled a thousand of these. The bell can't make her nervous. Can it make you?`,
    match: {
      opponentId: 'vega',
      stipulation: 'Veteran\'s Test',
      opponentHpBonus: 10,
      onWinEffects: [
        { type: 'adjustTrust', charId: 'vega', delta: 3 },
        { type: 'adjustRep', face: 2 },
      ],
      onLossEffects: [{ type: 'adjustTrust', charId: 'vega', delta: 1 }],
    },
    onMatchWin: 'c2_win',
    onMatchLoss: 'c2_loss',
  },

  // --- Post-main-event, with Kane interference at high heat -------------------
  {
    id: 'c2_win',
    chapter: 2,
    title: 'On the Rise',
    body: (s) => {
      const kaneHot = getHeat(s, 'kane') >= 4;
      const allied = s.flags.cross_path === 'ally';
      let text = `Your hand is raised. The Apex faithful are starting to learn your music. Calloway watches from the aisle, and for the first time he isn't frowning.`;
      if (allied) text += ` Cross is right there beside you, both fists in the air. Whatever this is, it's real now.`;
      if (kaneHot) {
        text += `\n\nThen the lights cut. Kane steamrolls the ring and lays you out from behind to a chorus of boos. He stands over you with the mic: "This isn't over. This is NOWHERE near over." The feud just wrote its next chapter for you.`;
      }
      return text;
    },
    onEnter: [
      { type: 'adjustRep', face: 1 },
      { type: 'setFlag', key: 'c2_result', value: 'win' },
    ],
    choices: [{ id: 'c2_win_next', label: 'End of Chapter 2 →', effects: [], next: 'c3_start' }],
  },
  {
    id: 'c2_loss',
    chapter: 2,
    title: 'A Hard Lesson',
    body: (s) => {
      const kaneHot = getHeat(s, 'kane') >= 4;
      let text = `You come up short. It's not the end — careers are built on the nights you lose right — but it stings, and the locker room files past you without meeting your eyes.`;
      if (kaneHot) {
        text += `\n\nKane is the exception. He crouches by the curtain, grinning. "Knew it. All noise." Whatever you started with him, he's enjoying every second of it.`;
      }
      return text;
    },
    onEnter: [
      { type: 'adjustStat', stat: 'sta', delta: 1 },
      { type: 'setFlag', key: 'c2_result', value: 'loss' },
    ],
    choices: [{ id: 'c2_loss_next', label: 'End of Chapter 2 →', effects: [], next: 'c3_start' }],
  },
];
