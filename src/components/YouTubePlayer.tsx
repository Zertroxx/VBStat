import { useEffect, useEffectEvent, useRef } from 'react';
import type { VideoController, VideoState } from '../video/videoController';
import { createYouTubeController } from '../video/youtubeController';

interface YouTubePlayerProps {
  recordingId: string;
  videoId: string;
  onAttach: (recordingId: string, controller: VideoController) => void;
  onDetach: (recordingId: string, controller: VideoController) => void;
  onStateChange: (state: VideoState) => void;
}

// Osadzony film YouTube. Ramkę filmu tworzy biblioteka YouTube, a nie React,
// dlatego dzieje się to w efekcie, wewnątrz pustego elementu.
function YouTubePlayer({
  recordingId,
  videoId,
  onAttach,
  onDetach,
  onStateChange,
}: YouTubePlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const attach = useEffectEvent(onAttach);
  const detach = useEffectEvent(onDetach);
  const changeState = useEffectEvent(onStateChange);

  useEffect(() => {
    const controller = createYouTubeController(containerRef.current!, videoId, (state) =>
      changeState(state)
    );
    attach(recordingId, controller);

    return () => {
      detach(recordingId, controller);
      controller.destroy();
    };
  }, [recordingId, videoId]);

  return <div className="video-embed" ref={containerRef} />;
}

export default YouTubePlayer;
