import { useState } from 'react';
import { useGame } from '../engine/store';
import { content } from '../content';
import type { ArchetypeId } from '../engine/types';
import styles from './ui.module.css';

const ARCH_ORDER: ArchetypeId[] = ['powerhouse', 'highflyer', 'technician', 'brawler'];
const STAT_LABELS: Array<[keyof typeof content.archetypes.brawler.stats, string]> = [
  ['str', 'STR'],
  ['tec', 'TEC'],
  ['cha', 'CHA'],
  ['sta', 'STA'],
];

const STAT_COLORS: Record<string, string> = {
  str: '#e23b3b',
  tec: '#9b59b6',
  cha: '#f0a020',
  sta: '#3bd17a',
};

export default function CreatorView() {
  const createPlayer = useGame((s) => s.createPlayer);
  const goTitle = useGame((s) => s.goTitle);
  const [name, setName] = useState('');
  const [archetype, setArchetype] = useState<ArchetypeId>('brawler');

  const submit = () => createPlayer(name, archetype);

  return (
    <div className={styles.creator}>
      <h2 className={styles.sceneTitle}>Create Your Wrestler</h2>

      <div>
        <div className={styles.label}>Ring Name</div>
        <input
          className={styles.input}
          value={name}
          maxLength={28}
          placeholder="e.g. The Midnight Rider"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          autoFocus
        />
      </div>

      <div>
        <div className={styles.label}>Archetype</div>
        <div className={styles.archGrid}>
          {ARCH_ORDER.map((id) => {
            const arch = content.archetypes[id];
            const selected = id === archetype;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={selected}
                className={`${styles.archCard} ${selected ? styles.archCardSelected : ''}`}
                onClick={() => setArchetype(id)}
              >
                <p className={styles.archName}>{arch.name}</p>
                <p className={styles.archBlurb}>{arch.blurb}</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
                  {STAT_LABELS.map(([key, lbl]) => (
                    <div key={key} className={styles.statBarWrap}>
                      <span className={styles.statBarLabel}>{lbl}</span>
                      <div className={styles.statBarTrack}>
                        <div
                          className={styles.statBarFill}
                          style={{
                            width: `${(arch.stats[key] / 10) * 100}%`,
                            background: STAT_COLORS[key],
                          }}
                        />
                      </div>
                      <span className={styles.statBarValue}>{arch.stats[key]}</span>
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.btnRow} style={{ width: '100%' }}>
        <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={submit}>
          Step Through the Curtain →
        </button>
        <button className={`${styles.btn} ${styles.btnGhost}`} onClick={goTitle}>
          ← Back
        </button>
      </div>
    </div>
  );
}
