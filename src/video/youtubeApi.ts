// Wczytuje bibliotekę YouTube (IFrame Player API). Opisujemy tylko te jej
// części, których używamy.
export interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlaybackRate(): number;
  setPlaybackRate(rate: number): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  destroy(): void;
}

interface PlayerOptions {
  videoId: string;
  width: string;
  height: string;
  playerVars: Record<string, string | number>;
  events: {
    onReady: () => void;
    onStateChange: (event: { data: number }) => void;
    onPlaybackRateChange: (event: { data: number }) => void;
    onError: (event: { data: number }) => void;
    onAutoplayBlocked: () => void;
  };
}

export interface YouTubeApi {
  Player: new (element: HTMLElement, options: PlayerOptions) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: Partial<YouTubeApi>;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const SCRIPT_URL = 'https://www.youtube.com/iframe_api';
const TIMEOUT_MS = 15_000;

let loading: Promise<YouTubeApi> | null = null;

function loadedApi(): YouTubeApi | null {
  return window.YT?.Player ? (window.YT as YouTubeApi) : null;
}

// Po nieudanej próbie można spróbować ponownie, np. gdy wróci internet.
export function loadYouTubeApi(): Promise<YouTubeApi> {
  const api = loadedApi();
  if (api) {
    return Promise.resolve(api);
  }

  loading ??= new Promise<YouTubeApi>((resolve, reject) => {
    const script = document.createElement('script');

    function fail() {
      loading = null;
      script.remove();
      reject(new Error('YouTube IFrame API'));
    }

    const timeout = setTimeout(fail, TIMEOUT_MS);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout);
      const ready = loadedApi();
      if (ready) {
        resolve(ready);
      } else {
        fail();
      }
    };
    script.src = SCRIPT_URL;
    script.onerror = () => {
      clearTimeout(timeout);
      fail();
    };
    document.head.append(script);
  });

  return loading;
}
