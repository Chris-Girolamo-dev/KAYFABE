import { useGame } from '../engine/store';
import { content } from '../content';
import { ROSTER_ORDER } from '../content/characters';
import { getRelationship, getAlignment, tierFromHeat, TIER_LABEL } from '../engine/relationships';
import styles from './ui.module.css';

const ALIGN_LABEL = { face: 'a beloved Face', heel: 'a hated Heel', neutral: 'an unaligned wildcard' };

export default function SummaryView() {
  const game = useGame((s) => s.game);
  const scene = useGame((s) => s.currentScene());
  const reset = useGame((s) => s.reset);
  if (!game) return null;

  const stinger = scene ? (typeof scene.body === 'function' ? scene.body(game) : scene.body) : '';
  const align = getAlignment(game);
  const champion = game.flags.champion === true;

  // The path you carved, summarized from flags.
  const beats: string[] = [];
  if (game.flags.c1_result) beats.push(`Debut vs. Kane: ${game.flags.c1_result === 'win' ? 'Won' : 'Lost'}`);
  if (game.flags.cross_path) beats.push(`Cross: ${String(game.flags.cross_path)}`);
  if (game.flags.vega_path) beats.push(`Vega: ${game.flags.vega_path === 'mentor' ? 'mentored you' : 'tested you'}`);
  if (game.flags.c3_result) beats.push(`Renner title match: ${game.flags.c3_result === 'win' ? 'Won the Apex Championship' : 'Came up short'}`);

  const combatants = ROSTER_ORDER.filter((id) => content.characters[id]?.combatant);

  return (
    <div className={styles.summary}>
      <div className={styles.chapterTag}>The End of the Arc</div>
      <h2 className={styles.sceneTitle}>
        {champion && <span className={styles.trophyBounce}>🏆 </span>}
        {champion ? 'Apex Champion' : 'A Name People Know'}
      </h2>

      <p className={styles.summaryStinger}>{stinger}</p>

      <div className={styles.staggerItem} style={{ animationDelay: '0.2s' }}>
        <div className={styles.label}>The path you carved</div>
        <p className={styles.body}>
          {game.player.name} ends the arc as {ALIGN_LABEL[align]}.
        </p>
        <ul className={styles.body}>
          {beats.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      </div>

      <div className={styles.staggerItem} style={{ animationDelay: '0.5s' }}>
        <div className={styles.label}>Where your relationships landed</div>
        {combatants.map((id, i) => {
          const rel = getRelationship(game, id);
          const tier = tierFromHeat(rel.heat);
          return (
            <div
              key={id}
              className={`${styles.charRow} ${styles.staggerItem}`}
              style={{ marginTop: 8, animationDelay: `${0.7 + i * 0.15}s` }}
            >
              <div className={styles.charTop}>
                <span className={styles.charName}>{content.characters[id]?.name}</span>
                <span className={styles.tierBadge}>{TIER_LABEL[tier]}</span>
              </div>
              <div className={styles.charBio}>Heat {rel.heat} · Trust {rel.trust}</div>
            </div>
          );
        })}
      </div>

      <button
        className={`${styles.btn} ${styles.btnPrimary} ${styles.staggerItem}`}
        style={{ animationDelay: '1.2s' }}
        onClick={reset}
      >
        Start a New Career
      </button>
    </div>
  );
}
