import { useState } from 'react';
import { useGame } from '../engine/store';
import { serialize, deserialize, MAX_SLOTS } from '../engine/save';
import styles from './ui.module.css';

export default function SaveMenu() {
  const game = useGame((s) => s.game);
  const save = useGame((s) => s.save);
  const load = useGame((s) => s.load);
  const reset = useGame((s) => s.reset);
  const setSaveMenuOpen = useGame((s) => s.setSaveMenuOpen);
  const setGameFromImport = useGame.setState;

  const [msg, setMsg] = useState('');
  const [exportText, setExportText] = useState('');
  const [importText, setImportText] = useState('');

  if (!game) return null;

  const flash = (m: string) => {
    setMsg(m);
    window.setTimeout(() => setMsg(''), 2500);
  };

  const doExport = () => setExportText(serialize(game));

  const doImport = () => {
    const parsed = deserialize(importText.trim());
    if (!parsed) {
      flash('⚠ Invalid save string.');
      return;
    }
    setGameFromImport({ game: parsed, screen: 'scene', match: null, matchSceneId: null, saveMenuOpen: false });
    flash('Save imported.');
  };

  return (
    <div className={styles.overlay} onClick={() => setSaveMenuOpen(false)}>
      <div className={styles.panel} onClick={(e) => e.stopPropagation()}>
        <div className={styles.panelHead}>
          <h2 className={styles.panelTitle}>Save / Load</h2>
          <button className={styles.iconBtn} onClick={() => setSaveMenuOpen(false)}>
            Close
          </button>
        </div>

        <div className={styles.saveMsg}>{msg}</div>

        <div>
          <div className={styles.label}>Manual slots</div>
          {Array.from({ length: MAX_SLOTS }, (_, i) => i + 1).map((slot) => (
            <div key={slot} className={styles.saveRow} style={{ marginTop: 8 }}>
              <button className={styles.btn} style={{ flex: 1 }} onClick={() => { save(slot); flash(`Saved to slot ${slot}.`); }}>
                Save → Slot {slot}
              </button>
              <button className={styles.btn} style={{ flex: 1 }} onClick={() => { load(slot) ? flash(`Loaded slot ${slot}.`) : flash(`Slot ${slot} is empty.`); }}>
                Load Slot {slot}
              </button>
            </div>
          ))}
        </div>

        <div>
          <div className={styles.label}>Export / Import (backup string)</div>
          <div className={styles.saveRow} style={{ marginTop: 8 }}>
            <button className={styles.btn} style={{ flex: 1 }} onClick={doExport}>Generate Export</button>
          </div>
          {exportText && (
            <textarea className={styles.exportArea} readOnly value={exportText} onFocus={(e) => e.target.select()} />
          )}
          <textarea
            className={styles.exportArea}
            placeholder="Paste a save string here to import…"
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />
          <div className={styles.saveRow}>
            <button className={styles.btn} style={{ flex: 1 }} onClick={doImport} disabled={!importText.trim()}>
              Import
            </button>
          </div>
        </div>

        <button
          className={`${styles.btn} ${styles.btnGhost}`}
          onClick={() => {
            if (window.confirm('Reset and delete your career? This cannot be undone.')) reset();
          }}
        >
          Reset Career
        </button>
      </div>
    </div>
  );
}
