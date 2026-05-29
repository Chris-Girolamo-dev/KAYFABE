import type { Choice } from '../engine/types';
import styles from './ui.module.css';

interface Props {
  choice: Choice;
  onChoose: (choice: Choice) => void;
  delay?: number;
}

/** Renders a choice. A leading "[Label]" marker is highlighted as a gate cue. */
export default function ChoiceButton({ choice, onChoose, delay = 0 }: Props) {
  const gateMatch = choice.label.match(/^\[([^\]]+)\]\s*(.*)$/);
  const gated = Boolean(gateMatch);

  return (
    <button
      className={`${styles.btn} ${gated ? styles.gated : ''} ${styles.choiceEnter}`}
      style={{ animationDelay: `${delay}ms` }}
      onClick={() => onChoose(choice)}
    >
      {gated ? (
        <>
          <span className={styles.gateLabel}>[{gateMatch![1]}] </span>
          {gateMatch![2]}
        </>
      ) : (
        choice.label
      )}
    </button>
  );
}
