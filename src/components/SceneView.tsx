import { useState, useEffect, useRef, useCallback } from 'react';
import { useGame } from '../engine/store';
import { content } from '../content';
import ChoiceButton from './ChoiceButton';
import styles from './ui.module.css';

const TYPE_SPEED = 18; // ms per character

export default function SceneView() {
  const game = useGame((s) => s.game);
  const scene = useGame((s) => s.currentScene());
  const visibleChoices = useGame((s) => s.visibleChoices());
  const choose = useGame((s) => s.choose);

  const fullText = game && scene ? (typeof scene.body === 'function' ? scene.body(game) : scene.body) : '';
  const [displayed, setDisplayed] = useState('');
  const [done, setDone] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const sceneIdRef = useRef<string>('');

  // Reset typewriter on scene change
  useEffect(() => {
    const id = scene?.id ?? '';
    if (id !== sceneIdRef.current) {
      sceneIdRef.current = id;
      setDisplayed('');
      setDone(false);
    }
  }, [scene?.id]);

  // Typewriter tick
  useEffect(() => {
    if (done || !fullText) return;
    if (displayed.length >= fullText.length) {
      setDone(true);
      return;
    }
    timerRef.current = setTimeout(() => {
      setDisplayed(fullText.slice(0, displayed.length + 1));
    }, TYPE_SPEED);
    return () => clearTimeout(timerRef.current);
  }, [displayed, fullText, done]);

  // Skip typewriter on tap/click
  const skipTypewriter = useCallback(() => {
    if (!done && fullText) {
      setDisplayed(fullText);
      setDone(true);
      clearTimeout(timerRef.current);
    }
  }, [done, fullText]);

  if (!game || !scene) return null;

  const chapter = content.chapters.find((c) => c.number === scene.chapter);

  return (
    <div className={styles.scene}>
      <div className={styles.chapterTag}>
        Chapter {scene.chapter}
        {chapter ? ` — ${chapter.title}` : ''}
      </div>
      <h2 className={styles.sceneTitle}>{scene.title}</h2>
      <p
        className={`${styles.body} ${!done ? styles.bodyTyping : ''}`}
        onClick={skipTypewriter}
      >
        {displayed}
      </p>
      {done && (
        <div className={styles.choices}>
          {visibleChoices.map((choice, i) => (
            <ChoiceButton key={choice.id} choice={choice} onChoose={choose} delay={i * 80} />
          ))}
        </div>
      )}
    </div>
  );
}
