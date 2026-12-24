import { useState } from 'react';
import type { Video } from '../video/useVideo';
import { useVideoShortcuts } from '../video/useVideoShortcuts';
import VideoControls, { FINE_STEP, SEEK_STEP } from './VideoControls';
import VideoPlaceholder from './VideoPlaceholder';
import YouTubePlayer from './YouTubePlayer';

// Klawiatura po kliknięciu w film należy do YouTube. Oddajemy ją aplikacji, gdy
// mysz opuszcza film, żeby działał np. Ctrl+Z.
function releaseKeyboard() {
  if (document.activeElement instanceof HTMLIFrameElement) {
    document.activeElement.blur();
  }
}

// Film aktywnego nagrania i przyciski sterowania pod nim. Zasady YouTube nie
// pozwalają niczego kłaść na odtwarzaczu.
// Na ukrytym ekranie skróty filmu nie działają.
function VideoPanel({ video, isVisible }: { video: Video; isVisible: boolean }) {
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

  function togglePlay() {
    if (state.isReady && state.error === null) {
      video.control((controller) =>
        state.isPlaying ? controller.pause() : controller.play()
      );
    }
  }

  useVideoShortcuts(isVisible && activeRecording !== null, {
    ' ': togglePlay,
    ArrowLeft: () => seekBy(-SEEK_STEP),
    ArrowRight: () => seekBy(SEEK_STEP),
    ',': () => seekBy(-FINE_STEP),
    '.': () => seekBy(FINE_STEP),
  });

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
        <VideoControls
          key={activeRecording.id}
          state={state}
          getPosition={video.getPosition}
          onTogglePlay={togglePlay}
          onSeekBy={seekBy}
          onSeek={(seconds) => video.control((controller) => controller.seek(seconds))}
          onBackAndPause={() =>
            video.control((controller) => {
              const time = controller.getTime();
              if (time !== null) {
                controller.showAt(Math.max(time - SEEK_STEP, 0));
              }
            })
          }
          onChangeRate={(rate) => video.control((controller) => controller.setRate(rate))}
        />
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
