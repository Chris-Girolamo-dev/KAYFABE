import type { Scene, Condition } from '../engine/types';
import { all, not, heatAtLeast, trustAtLeast } from '../engine/conditions';
import { getHeat, getTrust } from '../engine/relationships';

/**
 * Chapter 3 — "The Climb" (PRD §4.4)
 * Pays off accumulated relationships in a marquee feud with Renner. The shot is
 * gated by reputation; allies/rivals from earlier chapters alter the finish.
 * Exit state: arc resolves; a stinger sets up a hypothetical Chapter 4.
 */

const drawingPower = (min: number): Condition => (s) =>
  s.player.faceRep + s.player.heelRep >= min;

const DRAW_THRESHOLD = 8;

export const CHAPTER3: Scene[] = [
  {
    id: 'c3_start',
    chapter: 3,
    title: 'Chapter 3 — The Climb',
    body: (s) => {
      const draw = s.player.faceRep + s.player.heelRep;
      const hot = draw >= DRAW_THRESHOLD;
      return (
        `Calloway's office. The man himself is behind a desk stacked with ticket reports, and he slides one across to you. ` +
        `"Your name moves these now. ${hot ? 'A lot of them.' : 'Some of them.'}"\n\n` +
        `"Aldo Renner has held this company hostage for two years. The Surgeon. Nobody's taken him to the limit, let alone beaten him." ` +
        `He taps the paper. "${hot
          ? 'You sell. So I\'m giving you the shot. Main event. Renner. You ready to climb?'
          : 'You\'re close, but \"close\" doesn\'t headline. Earn it. Win me one more, and the shot is yours.'}"`
      );
    },
    choices: [
      {
        id: 'c3_accept_shot',
        label: 'Take the shot at Renner. "I was born ready."',
        condition: drawingPower(DRAW_THRESHOLD),
        effects: [{ type: 'setFlag', key: 'c3_earned', value: 'direct' }],
        next: 'c3_prep',
      },
      {
        id: 'c3_earn_shot',
        label: 'Earn it in a qualifier.',
        condition: not(drawingPower(DRAW_THRESHOLD)),
        effects: [{ type: 'setFlag', key: 'c3_earned', value: 'qualifier' }],
        next: 'c3_qualifier_intro',
      },
    ],
  },

  {
    id: 'c3_qualifier_intro',
    chapter: 3,
    title: 'Number One Contender',
    body: (s) =>
      getHeat(s, 'kane') >= 4
        ? `"You want Renner?" Calloway smirks. "Then get through the man who's been trying to end you since night one. Kane. Tonight. Winner gets The Surgeon."`
        : `"One match," Calloway says. "Ruby Vega's volunteered to gatekeep. Beat a real veteran and the contendership is yours."`,
    choices: [
      {
        id: 'c3_qual_go_kane',
        label: 'Head to the ring.',
        condition: heatAtLeast('kane', 4),
        effects: [],
        next: 'c3_qualifier_kane',
      },
      {
        id: 'c3_qual_go_vega',
        label: 'Head to the ring.',
        condition: not(heatAtLeast('kane', 4)),
        effects: [],
        next: 'c3_qualifier_vega',
      },
    ],
  },
  {
    id: 'c3_qualifier_kane',
    chapter: 3,
    title: 'Qualifier — vs. Marcus Kane',
    body: `Everything you two have built since your debut, with a title shot on the line. Kane has never wanted to hurt anyone more.`,
    match: {
      opponentId: 'kane',
      stipulation: 'Number One Contender Match',
      onWinEffects: [{ type: 'adjustRep', face: 1, heel: 1 }],
      onLossEffects: [{ type: 'adjustHeat', charId: 'kane', delta: 2 }],
    },
    onMatchWin: 'c3_prep',
    onMatchLoss: 'c3_qualifier_loss',
  },
  {
    id: 'c3_qualifier_vega',
    chapter: 3,
    title: 'Qualifier — vs. Ruby Vega',
    body: `Vega cracks her neck. "Nothing personal, kid. But I'm not handing anybody a main event. Take it from me."`,
    match: {
      opponentId: 'vega',
      stipulation: 'Number One Contender Match',
      opponentHpBonus: 8,
      onWinEffects: [{ type: 'adjustTrust', charId: 'vega', delta: 2 }],
      onLossEffects: [],
    },
    onMatchWin: 'c3_prep',
    onMatchLoss: 'c3_qualifier_loss',
  },
  {
    id: 'c3_qualifier_loss',
    chapter: 3,
    title: 'The Long Way',
    body: `You come up short — but you went the distance, and Calloway is a businessman before he's a purist. "The people still want to see you try," he says. "You're going in as the underdog replacement. Don't waste it." It's not the entrance you wanted to the biggest match of your life. It'll do.`,
    onEnter: [
      { type: 'adjustStat', stat: 'sta', delta: 1 },
      { type: 'setFlag', key: 'c3_underdog', value: true },
    ],
    choices: [{ id: 'c3_qloss_next', label: 'Prepare for Renner.', effects: [], next: 'c3_prep' }],
  },

  {
    id: 'c3_prep',
    chapter: 3,
    title: 'Before the Bell',
    body: (s) => {
      const lines: string[] = [
        `Gorilla position again — but everything is bigger now. Renner is already in the ring, methodically taping his wrists, staring at the curtain like he can see through it to you.`,
      ];
      if (getTrust(s, 'cross') >= 6) {
        lines.push(`Cross appears at your side in street clothes. "I've got your back out there. Whatever Renner tries — you're not alone tonight."`);
      } else if (getHeat(s, 'cross') >= 6) {
        lines.push(`Cross leans on the wall nearby, arms crossed, enjoying this. "Hope you didn't expect any help from me. Break a leg. Seriously."`);
      }
      if (getTrust(s, 'vega') >= 4) {
        lines.push(`Vega grabs your jaw and makes you look at her. "He'll go for the legs early to kill your finish. Don't let him. You're ready. I made sure of it." (Her lessons sharpen your focus.)`);
      }
      if (getHeat(s, 'kane') >= 6) {
        lines.push(`And somewhere out there, you know, Kane is watching — and a man who hates you that much rarely watches quietly.`);
      }
      return lines.join('\n\n');
    },
    onEnter: [
      // Vega's mentorship pays off as a tangible edge (idempotent via onEnter guard).
      { type: 'setFlag', key: 'c3_prepped', value: true },
    ],
    choices: [{ id: 'c3_prep_go', label: 'Your music hits. Walk to the ring.', effects: [], next: 'c3_route' }],
  },

  // Router: the main event itself, varied by who's in your corner / out for blood.
  {
    id: 'c3_route',
    chapter: 3,
    title: 'The Main Event',
    body: `The roar is deafening. This is the one you'll be remembered for.`,
    choices: [
      {
        id: 'c3_route_kane',
        label: 'Ring the bell.',
        condition: heatAtLeast('kane', 6),
        effects: [],
        next: 'c3_main_kane',
      },
      {
        id: 'c3_route_cross',
        label: 'Ring the bell.',
        condition: all(not(heatAtLeast('kane', 6)), trustAtLeast('cross', 6)),
        effects: [],
        next: 'c3_main_cross',
      },
      {
        id: 'c3_route_clean',
        label: 'Ring the bell.',
        condition: all(not(heatAtLeast('kane', 6)), not(trustAtLeast('cross', 6))),
        effects: [],
        next: 'c3_main_clean',
      },
    ],
  },

  {
    id: 'c3_main_kane',
    chapter: 3,
    title: 'Title Match — vs. Renner (Kane lurking)',
    body: `Renner extends a hand in mock sportsmanship. Behind him, at the top of the ramp, a familiar silhouette appears. Kane. This won't be clean.`,
    match: {
      opponentId: 'renner',
      stipulation: 'Apex Championship',
      // Kane's looming presence makes Renner more dangerous.
      opponentHpBonus: 18,
      onWinEffects: [{ type: 'adjustRep', face: 3 }],
      onLossEffects: [{ type: 'adjustHeat', charId: 'kane', delta: 1 }],
    },
    onMatchWin: 'c3_win',
    onMatchLoss: 'c3_loss',
  },
  {
    id: 'c3_main_cross',
    chapter: 3,
    title: 'Title Match — vs. Renner (Cross in your corner)',
    body: `Renner sizes up Cross at ringside and sneers. He doesn't like the numbers. Neither do his odds tonight.`,
    match: {
      opponentId: 'renner',
      stipulation: 'Apex Championship',
      opponentHpBonus: -6,
      onWinEffects: [
        { type: 'adjustRep', face: 3 },
        { type: 'adjustTrust', charId: 'cross', delta: 2 },
      ],
      onLossEffects: [],
    },
    onMatchWin: 'c3_win',
    onMatchLoss: 'c3_loss',
  },
  {
    id: 'c3_main_clean',
    chapter: 3,
    title: 'Title Match — vs. Renner',
    body: `Just you and The Surgeon. No allies, no enemies at ringside. The purest test there is.`,
    match: {
      opponentId: 'renner',
      stipulation: 'Apex Championship',
      opponentHpBonus: 10,
      onWinEffects: [{ type: 'adjustRep', face: 2, heel: 2 }],
      onLossEffects: [],
    },
    onMatchWin: 'c3_win',
    onMatchLoss: 'c3_loss',
  },

  {
    id: 'c3_win',
    chapter: 3,
    title: 'The Climb',
    body: (s) => {
      const parts: string[] = [];
      if (getHeat(s, 'kane') >= 6) {
        parts.push(
          `Kane charges the ring to cost you the match — but as he slides in, you see him coming. Years of him hunting you taught you exactly how he moves. You duck the clothesline, dump him to the floor, and turn back to a stunned Renner. One finisher later, the referee's hand hits the mat three times. You beat The Surgeon AND the man who tried to end you, in one breath.`,
        );
      } else if (getTrust(s, 'cross') >= 6) {
        parts.push(
          `When Renner reaches for the ropes to cheat, Cross is there to kick his hand away — no interference the ref can see, just a friend making sure it's fair. You hit your finish clean. Three count. You did it together, the way you said you would on that locker room bench.`,
        );
      } else {
        parts.push(
          `No shortcuts. No help. You out-wrestle the best wrestler Apex has ever produced, beat him at his own cold game, and pin him in the middle of the ring. Nobody can ever say it wasn't earned.`,
        );
      }
      parts.push(`The Apex Championship is yours. The crowd is on its feet. The climb is over — and from up here, you can see how much further there is to go.`);
      return parts.join('\n\n');
    },
    onEnter: [
      { type: 'adjustStat', stat: 'cha', delta: 1 },
      { type: 'adjustRep', face: 2 },
      { type: 'setFlag', key: 'c3_result', value: 'win' },
      { type: 'setFlag', key: 'champion', value: true },
    ],
    choices: [{ id: 'c3_win_next', label: 'Roll the credits →', effects: [], next: 'c3_end' }],
  },
  {
    id: 'c3_loss',
    chapter: 3,
    title: 'Not Tonight',
    body: (s) => {
      const parts: string[] = [];
      if (getHeat(s, 'kane') >= 6) {
        parts.push(
          `It's Kane that does it. He yanks you off the top rope behind the referee's back, and Renner pounces on the wreckage. Three count. You stare up at Kane through the lights — he didn't beat you, but he took this from you, and you both know it isn't finished.`,
        );
      } else {
        parts.push(
          `Renner is just better tonight. He dismantles you piece by patient piece and makes you submit in the center of the ring. There's no shame in it — only fuel.`,
        );
      }
      parts.push(`You don't leave with the title. You leave as someone the entire company now takes seriously. That's its own kind of arrival.`);
      return parts.join('\n\n');
    },
    onEnter: [
      { type: 'adjustStat', stat: 'sta', delta: 1 },
      { type: 'adjustRep', face: 1 },
      { type: 'setFlag', key: 'c3_result', value: 'loss' },
    ],
    choices: [{ id: 'c3_loss_next', label: 'Roll the credits →', effects: [], next: 'c3_end' }],
  },

  {
    id: 'c3_end',
    chapter: 3,
    title: 'Stinger',
    isEnding: true,
    body: (s) => {
      const champ = s.flags.champion === true;
      return (
        `${champ ? 'Title over your shoulder' : 'Head held high'}, you walk back through the curtain you debuted from.\n\n` +
        `The locker room is quiet. Then, from the shadows by the catering table, a slow clap. A figure you've never seen before steps into the light, smiling like he already knows how your next story ends.\n\n` +
        `"Enjoy tonight," he says. "Because next quarter, everything changes."\n\n` +
        `— To be continued in Chapter 4 —`
      );
    },
  },
];
