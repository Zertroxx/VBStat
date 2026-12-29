// Steruje jednym filmem YouTube przez wspólny interfejs VideoController.
import { initialVideoState } from './videoController';
import type { VideoController, VideoState } from './videoController';
import { loadYouTubeApi } from './youtubeApi';
import type { YouTubePlayer } from './youtubeApi';

// Stany odtwarzacza zgłaszane przez YouTube.
const PLAYING = 1;
const BUFFERING = 3;

// Tyle czasu YouTube może po skoku podawać jeszcze poprzednią pozycję.
const SEEK_SETTLE_MS = 1000;
// Dopuszczalna niedokładność skoku w sekundach.
const SEEK_TOLERANCE = 0.3;

const LOAD_ERROR =
  'Nie udało się wczytać odtwarzacza YouTube. Sprawdź internet i blokadę reklam.';

function describeError(code: number): string {
  switch (code) {
    case 2:
      return 'Link do filmu jest nieprawidłowy.';
    case 5:
      return 'Przeglądarka nie może odtworzyć tego filmu.';
    case 100:
      return 'Film nie istnieje albo jest prywatny.';
    case 101:
    case 150:
      return 'Właściciel filmu nie pozwala odtwarzać go poza YouTube.';
    case 153:
      return 'YouTube nie rozpoznał adresu tej strony i zablokował film (błąd 153).';
    default:
      return `YouTube zgłosił błąd (${code}).`;
  }
}

export interface YouTubeController extends VideoController {
  destroy(): void;
}

export function createYouTubeController(
  container: HTMLElement,
  videoId: string,
  onChange: (state: VideoState) => void
): YouTubeController {
  let player: YouTubePlayer | null = null; // ustawiany, gdy film jest gotowy
  let created: YouTubePlayer | null = null;
  let isDestroyed = false;
  let state = initialVideoState;

  // Skok zlecony, zanim film był gotowy.
  let requestedMoment: number | null = null;
  // Nieuruchomiony film pokazuje tylko okładkę. Żeby zobaczyć wybrany moment,
  // włączamy go bez dźwięku i zatrzymujemy, gdy tylko ruszy.
  let preview: { seconds: number; wasMuted: boolean } | null = null;
  // Odtwarzanie od momentu: zlecone, zanim film był gotowy, i takie, które czeka na
  // start: telefon może wymagać najpierw kliknięcia w film, a startAt samo go nie włącza.
  let requestedStart: number | null = null;
  let pendingStart: number | null = null;
  let lastSeek: { seconds: number; at: number } | null = null;

  function update(changes: Partial<VideoState>) {
    state = { ...state, ...changes };
    if (!isDestroyed) {
      onChange(state);
    }
  }

  function seekTo(seconds: number) {
    player?.seekTo(seconds, true);
    lastSeek = { seconds, at: Date.now() };
  }

  function endPreview() {
    if (preview && !preview.wasMuted) {
      player?.unMute();
    }
    preview = null;
  }

  function playFrom(seconds: number) {
    if (!player) {
      requestedStart = seconds;
      return;
    }
    endPreview();
    pendingStart = state.hasTime ? null : seconds;
    seekTo(seconds);
    player.playVideo();
  }

  function showAt(seconds: number) {
    requestedStart = null;
    pendingStart = null;
    if (!player) {
      requestedMoment = seconds;
      return;
    }
    if (state.hasTime) {
      // Pauza na końcu, bo sam skok może wznowić odtwarzanie.
      seekTo(seconds);
      player.pauseVideo();
      return;
    }
    preview = { seconds, wasMuted: preview?.wasMuted ?? player.isMuted() };
    player.mute();
    seekTo(seconds); // zwykle samo włącza film
    if (preview) {
      player.playVideo();
    }
  }

  // Prędkość wybrana przed startem filmu mogła się nie przyjąć.
  function applyRate() {
    if (player && player.getPlaybackRate() !== state.rate) {
      player.setPlaybackRate(state.rate);
    }
  }

  function handleReady() {
    if (isDestroyed) {
      return;
    }
    player = created;
    update({ isReady: true });
    applyRate();
    if (requestedMoment !== null) {
      showAt(requestedMoment);
      requestedMoment = null;
    }
    if (requestedStart !== null) {
      playFrom(requestedStart);
      requestedStart = null;
    }
  }

  function handleStateChange(playerState: number) {
    if (playerState === PLAYING && !state.hasTime) {
      applyRate();
    }
    if (playerState === PLAYING && preview) {
      seekTo(preview.seconds);
      player?.pauseVideo();
      endPreview();
      update({ hasTime: true, isPlaying: false, error: null });
      return;
    }
    if (playerState === PLAYING && pendingStart !== null) {
      const start = pendingStart;
      pendingStart = null;
      if (Math.abs((player?.getCurrentTime() ?? start) - start) > SEEK_TOLERANCE) {
        seekTo(start);
      }
    }
    if (playerState === PLAYING) {
      update({ hasTime: true, isPlaying: true, error: null });
    } else if (playerState !== BUFFERING) {
      // Buforowanie nie zmienia stanu: film zaraz ruszy albo stoi dalej.
      update({ isPlaying: false });
    }
  }

  const host = document.createElement('div');
  container.append(host);

  loadYouTubeApi().then(
    (api) => {
      if (isDestroyed) {
        return;
      }
      created = new api.Player(host, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: {
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
          ...(pendingStart !== null && { start: pendingStart }),
        },
        events: {
          onReady: handleReady,
          onStateChange: (event) => handleStateChange(event.data),
          // Przed startem filmu obowiązuje prędkość wybrana w aplikacji.
          onPlaybackRateChange: (event) => {
            if (state.hasTime) {
              update({ rate: event.data });
            }
          },
          onError: (event) => {
            endPreview();
            update({ isPlaying: false, hasTime: false, error: describeError(event.data) });
          },
          // Przeglądarka nie pozwoliła włączyć filmu bez kliknięcia w niego.
          onAutoplayBlocked: endPreview,
        },
      });
    },
    () => update({ error: LOAD_ERROR })
  );

  return {
    getTime() {
      if (!player || !state.hasTime) {
        return null;
      }
      const reported = player.getCurrentTime();
      const elapsed = lastSeek ? Date.now() - lastSeek.at : Infinity;
      if (!lastSeek || elapsed >= SEEK_SETTLE_MS) {
        return reported;
      }
      // Tuż po skoku film może być tylko przy jego celu albo tyle dalej, ile
      // zdążył zagrać. Inna wartość to jeszcze stara pozycja. Bez tego szybkie
      // kroki po 1 sekundzie liczyłyby się od tego samego miejsca.
      const played = state.isPlaying ? (elapsed / 1000) * state.rate : 0;
      const isAtTarget =
        reported >= lastSeek.seconds - SEEK_TOLERANCE &&
        reported <= lastSeek.seconds + played + SEEK_TOLERANCE;
      return isAtTarget ? reported : lastSeek.seconds;
    },
    getDuration() {
      return player?.getDuration() || null;
    },
    play() {
      endPreview();
      player?.playVideo();
    },
    pause() {
      player?.pauseVideo();
    },
    seek(seconds) {
      if (!player || !state.hasTime) {
        return;
      }
      const duration = player.getDuration() || Infinity;
      seekTo(Math.min(Math.max(seconds, 0), duration));
    },
    showAt,
    playFrom,
    startAt(seconds) {
      if (!state.hasTime) {
        pendingStart = Math.floor(seconds); // YouTube przyjmuje pełne sekundy
      }
    },
    setRate(rate) {
      if (state.hasTime) {
        player?.setPlaybackRate(rate); // stan zmieni się po potwierdzeniu z YouTube
      } else {
        update({ rate });
        applyRate();
      }
    },
    destroy() {
      isDestroyed = true;
      created?.destroy();
      container.replaceChildren();
    },
  };
}
