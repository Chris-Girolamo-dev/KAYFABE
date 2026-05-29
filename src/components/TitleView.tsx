import { useGame } from '../engine/store';
import MuteButton from './MuteButton';
import styles from './ui.module.css';

export default function TitleView() {
  const startNewGame = useGame((s) => s.startNewGame);
  const continueGame = useGame((s) => s.continueGame);
  const hasExistingSave = useGame((s) => s.hasExistingSave);

  return (
    <div className={styles.title}>
      <div className={styles.titleBg} />
      <h1 className={styles.logo}>KAYFABE</h1>
      <p className={styles.tagline}>Apex Wrestling — a career is a series of rivalries.</p>
      <div className={styles.btnRow}>
        {hasExistingSave && (
          <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={continueGame}>
            Continue Career
          </button>
        )}
        <button
          className={hasExistingSave ? styles.btn : `${styles.btn} ${styles.btnPrimary}`}
          onClick={startNewGame}
        >
          New Career
        </button>
        <MuteButton className={`${styles.btn} ${styles.btnGhost}`} />
      </div>
    </div>
  );
}
