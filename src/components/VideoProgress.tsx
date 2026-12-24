import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { formatTime } from '../utils/eventDisplay';

export interface VideoPosition {
  time: number;
  duration: number;
}

interface VideoProgressProps {
  isActive: boolean; // film już ruszył, więc można go przewijać
  getPosition: () => VideoPosition | null;
  onSeek: (seconds: number) => void;
}

const REFRESH_MS = 250;

// Pasek postępu. Sam sprawdza czas filmu, żeby co chwilę nie odświeżać całej
// aplikacji. Podczas przeciągania pokazuje wybrane miejsce, a film przewija raz,
// po puszczeniu przycisku myszy.
function VideoProgress({ isActive, getPosition, onSeek }: VideoProgressProps) {
  const [position, setPosition] = useState<VideoPosition | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const isDragging = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const refresh = useEffectEvent(() => setPosition(getPosition()));
  const seek = useEffectEvent(onSeek);

  useEffect(() => {
    if (!isActive) {
      return;
    }
    const timer = setInterval(() => refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [isActive]);

  // Przycisk myszy można puścić także poza paskiem.
  useEffect(() => {
    function finish(e: PointerEvent) {
      if (!isDragging.current) {
        return;
      }
      isDragging.current = false;
      if (e.type === 'pointerup' && inputRef.current) {
        seek(Number(inputRef.current.value));
        refresh();
      }
      setDragged(null);
    }

    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    return () => {
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
  }, []);

  const shown = isActive ? position : null;
  const time = dragged ?? shown?.time ?? 0;

  return (
    <div className="video-progress">
      <input
        ref={inputRef}
        type="range"
        min={0}
        max={Math.floor(shown?.duration ?? 0)}
        step={1}
        value={Math.floor(time)}
        disabled={!shown}
        aria-label="Postęp filmu"
        aria-valuetext={formatTime(time)}
        onPointerDown={() => {
          isDragging.current = true;
        }}
        onChange={(e) => {
          const seconds = Number(e.target.value);
          if (isDragging.current) {
            setDragged(seconds);
          } else {
            onSeek(seconds); // zmiana klawiaturą, np. Home lub Page Up
            setPosition(getPosition());
          }
        }}
      />
      <span>
        {shown ? `${formatTime(time)} / ${formatTime(shown.duration)}` : '–:– / –:–'}
      </span>
    </div>
  );
}

export default VideoProgress;
