import { useState } from 'react';
import type { Video } from '../video/useVideo';
import VideoPlaceholder from './VideoPlaceholder';
import YouTubePlayer from './YouTubePlayer';

const SEEK_STEP = 5;

// Klawiatura po kliknięciu w film należy do YouTube. Oddajemy ją aplikacji, gdy
// mysz opuszcza film, żeby działał np. Ctrl+Z.
function releaseKeyboard() {
  if (document.activeElement instanceof HTMLIFrameElement) {
    document.activeElement.blur();
  }
}

// Film aktywnego nagrania i przyciski sterowania pod nim. Zasady YouTube nie
// pozwalają niczego kłaść na odtwarzaczu.
function VideoPanel({ video }: { video: Video }) {
  const [attempt, setAttempt] = useState(0);
  const { activeRecording, state } = video;

  function seekBy(seconds: number) {
    video.control((controller) => {
      const time = controller.getTime();
      if (time !== null) {
        controller.seek(time + seconds);
      }
    });
  }

  return (
    <>
      <div ref={video.frameRef} onMouseLeave={releaseKeyboard}>
        {activeRecording?.source.kind === 'youtube' ? (
          <YouTubePlayer
            key={`${activeRecording.id}-${attempt}`}
            recordingId={activeRecording.id}
            videoId={activeRecording.source.videoId}
            onAttach={video.attach}
            onDetach={video.detach}
            onStateChange={video.setState}
          />
        ) : (
          <VideoPlaceholder />
        )}
      </div>

      {activeRecording && (
        <div className="video-controls">
          <button
            className="secondary-button"
            disabled={!state.hasTime}
            onClick={() => seekBy(-SEEK_STEP)}
            aria-label="Cofnij o 5 sekund"
          >
            −5 s
          </button>
          <button
            className="secondary-button video-play-button"
            disabled={!state.isReady || state.error !== null}
            onClick={() =>
              video.control((controller) =>
                state.isPlaying ? controller.pause() : controller.play()
              )
            }
          >
            {state.isPlaying ? 'Pauza' : 'Odtwórz'}
          </button>
          <button
            className="secondary-button"
            disabled={!state.hasTime}
            onClick={() => seekBy(SEEK_STEP)}
            aria-label="Przewiń o 5 sekund do przodu"
          >
            +5 s
          </button>
        </div>
      )}

      {activeRecording && state.error && (
        <p className="video-error" role="alert">
          {state.error} Zdarzenia zapisują się bez czasu.{' '}
          <button className="link-button" onClick={() => setAttempt(attempt + 1)}>
            Spróbuj ponownie
          </button>
        </p>
      )}
    </>
  );
}

export default VideoPanel;
