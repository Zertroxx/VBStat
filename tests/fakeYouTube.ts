// Zastępuje bibliotekę YouTube w testach. Naśladuje jej udokumentowane
// zachowanie: skok wznawia film, który nie był zatrzymany, a przed
// uruchomieniem filmu widać tylko okładkę.
import { act } from '@testing-library/react';
import type { YouTubeApi, YouTubePlayer } from '../src/video/youtubeApi';

type Options = ConstructorParameters<YouTubeApi['Player']>[1];

export class FakePlayer implements YouTubePlayer {
  static all: FakePlayer[] = [];

  time = 0;
  playerState = 5; // 5: okładka, 1: gra, 2: pauza, 0: koniec
  muted = false;
  rate = 1;
  isDestroyed = false;
  autoplayBlocked = false;
  options: Options;
  iframe = document.createElement('iframe');

  constructor(element: HTMLElement, options: Options) {
    this.options = options;
    element.replaceWith(this.iframe);
    FakePlayer.all.push(this);
  }

  private change(playerState: number) {
    if (this.playerState !== playerState) {
      this.playerState = playerState;
      this.options.events.onStateChange({ data: playerState });
    }
  }

  playVideo() {
    if (this.autoplayBlocked) {
      this.options.events.onAutoplayBlocked();
    } else {
      if (this.playerState === 5 && this.time === 0) {
        this.time = Number(this.options.playerVars.start ?? 0);
      }
      this.change(1);
    }
  }
  pauseVideo() {
    this.change(2);
  }
  seekTo(seconds: number) {
    this.time = seconds;
    if (this.playerState !== 2 && !this.autoplayBlocked) {
      this.change(1);
    }
  }
  getCurrentTime() {
    return this.time;
  }
  getDuration() {
    return 6000;
  }
  getPlaybackRate() {
    return this.rate;
  }
  setPlaybackRate(rate: number) {
    this.rate = rate;
    this.options.events.onPlaybackRateChange({ data: rate });
  }
  mute() {
    this.muted = true;
  }
  unMute() {
    this.muted = false;
  }
  isMuted() {
    return this.muted;
  }
  destroy() {
    this.isDestroyed = true;
    this.iframe.remove();
  }
}

export function installFakeYouTube() {
  FakePlayer.all = [];
  window.YT = { Player: FakePlayer };
}

// Ostatnio utworzony odtwarzacz, który jest na ekranie.
export function currentPlayer(): FakePlayer {
  const player = FakePlayer.all.findLast((item) => !item.isDestroyed);
  if (!player) {
    throw new Error('Brak odtwarzacza');
  }
  return player;
}

// Czeka na utworzenie odtwarzacza i zgłasza, że film jest gotowy.
export async function playerReady(): Promise<FakePlayer> {
  await act(async () => {});
  const player = currentPlayer();
  act(() => player.options.events.onReady());
  return player;
}
