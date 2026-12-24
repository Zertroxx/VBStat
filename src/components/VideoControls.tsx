import type { VideoState } from '../video/videoController';
import VideoProgress from './VideoProgress';
import type { VideoPosition } from './VideoProgress';

export const SEEK_STEP = 5;
export const FINE_STEP = 1;

// YouTube nie zwalnia filmu bardziej niż do 0,25×: mniejszą wartość zaokrągla.
const RATES = [
  { value: 0.25, label: '0,25×' },
  { value: 0.5, label: '0,5×' },
  { value: 0.75, label: '0,75×' },
  { value: 1, label: '1×' },
  { value: 2, label: '2×' },
];

interface VideoControlsProps {
  state: VideoState;
  getPosition: () => VideoPosition | null;
  onTogglePlay: () => void;
  onSeekBy: (seconds: number) => void;
  onSeek: (seconds: number) => void;
  onBackAndPause: () => void;
  onChangeRate: (rate: number) => void;
}

function PauseIcon() {
  return (
    <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor" aria-hidden="true">
      <path d="M0 0h3.5v12H0zM6.5 0H10v12H6.5z" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor" aria-hidden="true">
      <path d="M0 0l10 6-10 6z" />
    </svg>
  );
}

// Niski panel pod filmem: przyciski, pasek postępu i prędkość w jednym wierszu.
function VideoControls({
  state,
  getPosition,
  onTogglePlay,
  onSeekBy,
  onSeek,
  onBackAndPause,
  onChangeRate,
}: VideoControlsProps) {
  const isUsable = state.isReady && state.error === null;

  return (
    <div className="video-controls">
      <div className="video-buttons">
        <button
          disabled={!state.hasTime}
          onClick={() => onSeekBy(-SEEK_STEP)}
          title="Cofnij o 5 sekund (strzałka w lewo)"
          aria-label="Cofnij o 5 sekund"
        >
          −5 s
        </button>
        <button
          disabled={!state.hasTime}
          onClick={() => onSeekBy(-FINE_STEP)}
          title="Cofnij o 1 sekundę (przecinek)"
          aria-label="Cofnij o 1 sekundę"
        >
          −1 s
        </button>
        <button
          disabled={!isUsable}
          onClick={onTogglePlay}
          title={state.isPlaying ? 'Pauza (spacja)' : 'Odtwórz (spacja)'}
          aria-label={state.isPlaying ? 'Pauza' : 'Odtwórz'}
        >
          {state.isPlaying ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button
          disabled={!state.hasTime}
          onClick={() => onSeekBy(FINE_STEP)}
          title="Przewiń o 1 sekundę do przodu (kropka)"
          aria-label="Przewiń o 1 sekundę do przodu"
        >
          +1 s
        </button>
        <button
          disabled={!state.hasTime}
          onClick={() => onSeekBy(SEEK_STEP)}
          title="Przewiń o 5 sekund do przodu (strzałka w prawo)"
          aria-label="Przewiń o 5 sekund do przodu"
        >
          +5 s
        </button>
        <button
          disabled={!state.hasTime}
          onClick={onBackAndPause}
          title="Cofnij 5 s i zatrzymaj"
          aria-label="Cofnij 5 s i zatrzymaj"
        >
          −5 s <PauseIcon />
        </button>
      </div>

      <VideoProgress isActive={state.hasTime} getPosition={getPosition} onSeek={onSeek} />

      <div className="video-buttons" role="group" aria-label="Prędkość filmu">
        {RATES.map(({ value, label }) => (
          <button
            key={value}
            className={state.rate === value ? 'selected' : ''}
            disabled={!isUsable}
            aria-pressed={state.rate === value}
            onClick={() => onChangeRate(value)}
            title={`Prędkość ${label}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default VideoControls;
