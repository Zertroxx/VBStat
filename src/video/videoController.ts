// Wspólny sposób sterowania filmem. Reszta aplikacji nie wie, skąd pochodzi
// nagranie, więc kolejne źródło (np. plik MP4) wymaga tylko nowej implementacji.
export interface VideoController {
  getTime(): number | null; // null: film niegotowy, nieuruchomiony lub niedostępny
  getDuration(): number | null; // null: długość nieznana, np. transmisja na żywo
  play(): void;
  pause(): void;
  seek(seconds: number): void; // film gra dalej albo dalej stoi
  showAt(seconds: number): void; // skok do momentu i zatrzymanie filmu
  playFrom(seconds: number): void; // skok do momentu i odtwarzanie od niego
  startAt(seconds: number): void; // pierwsze włączenie filmu zacznie się od tego momentu
  setRate(rate: number): void; // 1 to zwykła prędkość
}

// Stan potrzebny do wyświetlenia przycisków i komunikatów. Bieżący czas celowo
// tu nie trafia: zmienia się ciągle i odświeżałby całą aplikację.
export interface VideoState {
  isReady: boolean;
  isPlaying: boolean;
  hasTime: boolean; // czy zdarzenie dostanie teraz timestamp
  rate: number; // prędkość, także zmieniona w menu samego odtwarzacza
  error: string | null;
}

export const initialVideoState: VideoState = {
  isReady: false,
  isPlaying: false,
  hasTime: false,
  rate: 1,
  error: null,
};
