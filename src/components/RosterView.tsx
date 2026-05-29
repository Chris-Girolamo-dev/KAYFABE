import { useGame } from '../engine/store';
import { content } from '../content';
import { ROSTER_ORDER } from '../content/characters';
import { getRelationship, tierFromHeat, TIER_LABEL } from '../engine/relationships';
import styles from './ui.module.css';

/** One-line status derived from the heat/trust combination. */
function statusLine(heat: number, trust: number): string {
  if (heat === 0 && trust === 0) return "You haven't made an impression yet.";
  if (trust >= 6 && heat >= 3) return 'A close ally you also push against — volatile and real.';
  if (trust >= 6) return 'A trusted ally who has your back.';
  if (heat >= 9) return 'A career-defining nemesis.';
  if (heat >= 6) return 'A blood feud. This one is personal.';
  if (heat >= 3) return 'An active rivalry simmering toward something.';
  if (trust >= 3) return 'A budding alliance.';
  if (heat >= 1) return 'Some friction between you.';
  if (trust >= 1) return 'A cordial acquaintance.';
  return 'Neutral.';
}

export default function RosterView() {
  const game = useGame((s) => s.game);
  const setRosterOpen = useGame((s) => s.setRosterOpen);
  if (!game) return null;

  return (
    <div className={styles.overlay} onClick={() => setRosterOpen(false)}>
      <div className={styles.panel} onClick={(e) => e.stopPropagation()}>
        <div className={styles.panelHead}>
          <h2 className={styles.panelTitle}>The Roster</h2>
          <button className={styles.iconBtn} onClick={() => setRosterOpen(false)}>
            Close
          </button>
        </div>

        {ROSTER_ORDER.map((id) => {
          const char = content.characters[id];
          if (!char) return null;
          const rel = getRelationship(game, id);
          const tier = tierFromHeat(rel.heat);
          // Calloway is a non-combatant authority figure: show reputation framing.
          const isPromoter = !char.combatant;
          return (
            <div key={id} className={styles.charRow}>
              <div className={styles.charTop}>
                <span className={styles.charName}>{char.name}</span>
                {!isPromoter && <span className={styles.tierBadge}>{TIER_LABEL[tier]}</span>}
              </div>
              {!isPromoter ? (
                <>
                  <div className={styles.relBars}>
                    <div className={styles.relMeter}>
                      Heat {rel.heat}
                      <div className={styles.relTrack}>
                        <div className={styles.relFillHeat} style={{ width: `${Math.min(100, rel.heat * 10)}%` }} />
                      </div>
                    </div>
                    <div className={styles.relMeter}>
                      Trust {rel.trust}
                      <div className={styles.relTrack}>
                        <div className={styles.relFillTrust} style={{ width: `${Math.min(100, rel.trust * 10)}%` }} />
                      </div>
                    </div>
                  </div>
                  <div className={styles.charBio}>{statusLine(rel.heat, rel.trust)}</div>
                </>
              ) : (
                <div className={styles.charBio}>
                  Your drawing power: {game.player.faceRep + game.player.heelRep}. {char.bio}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
