import { useGame } from '../engine/store';
import { content } from '../content';
import { getAlignment, tierFromHeat, TIER_LABEL } from '../engine/relationships';
import MuteButton from './MuteButton';
import styles from './ui.module.css';

const ALIGN_CLASS = {
  face: styles.alignFace,
  heel: styles.alignHeel,
  neutral: styles.alignNeutral,
};
const ALIGN_LABEL = { face: 'Face', heel: 'Heel', neutral: 'Unaligned' };

export default function StatusBar() {
  const game = useGame((s) => s.game);
  const setRosterOpen = useGame((s) => s.setRosterOpen);
  const setSaveMenuOpen = useGame((s) => s.setSaveMenuOpen);
  if (!game) return null;

  const align = getAlignment(game);

  // Surface the player's hottest rivalries inline.
  const rivals = Object.entries(game.relationships)
    .filter(([, r]) => r.heat >= 3)
    .sort((a, b) => b[1].heat - a[1].heat)
    .slice(0, 2)
    .map(([id, r]) => `${content.characters[id]?.name ?? id}: ${TIER_LABEL[tierFromHeat(r.heat)]}`);

  return (
    <div className={styles.statusBar}>
      <span className={styles.statusName}>{game.player.name}</span>
      <span className={`${styles.alignBadge} ${ALIGN_CLASS[align]}`}>{ALIGN_LABEL[align]}</span>
      <span className={styles.rivalsInline}>
        {rivals.length ? rivals.join('  ·  ') : 'No active rivalries yet'}
      </span>
      <div className={styles.statusActions}>
        <button className={styles.iconBtn} onClick={() => setRosterOpen(true)}>
          Roster
        </button>
        <button className={styles.iconBtn} onClick={() => setSaveMenuOpen(true)}>
          Save
        </button>
        <MuteButton className={styles.iconBtn} />
      </div>
    </div>
  );
}
