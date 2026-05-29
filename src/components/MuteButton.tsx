import { useState } from 'react';
import { isMuted, toggleMuted, unlockAudio, play } from '../engine/audio';

interface Props {
  className?: string;
}

/** Small mute toggle. Local state mirrors the persisted audio pref. */
export default function MuteButton({ className }: Props) {
  const [muted, setMuted] = useState(isMuted());

  const onClick = () => {
    unlockAudio();
    const next = toggleMuted();
    setMuted(next);
    if (!next) play('click'); // confirm audio is back on
  };

  return (
    <button className={className} onClick={onClick} aria-pressed={muted} title="Toggle sound">
      {muted ? '🔇 Sound: Off' : '🔊 Sound: On'}
    </button>
  );
}
