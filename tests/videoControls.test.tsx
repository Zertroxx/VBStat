// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { replaySet } from '../src/domain/replay';
import { loadMatch } from '../src/storage/matchStorage';
import { currentPlayer, installFakeYouTube, playerReady } from './fakeYouTube';
import { events, P } from './helpers';

const LINK_1 = 'https://youtu.be/WH3BUlqTc-4';
const LINK_2 = 'https://youtu.be/abcdefghijk';

beforeEach(() => {
  localStorage.clear();
  installFakeYouTube();
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const saved = () => loadMatch().match!;
const marks = (set = 0) => events(saved().sets[set]).map((event) => event.video?.seconds ?? null);
const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Postęp filmu' });
const refresh = () => act(() => vi.advanceTimersByTime(300));
// false: aplikacja przejęła klawisz, więc przeglądarka nic z nim nie zrobi.
const press = (key: string, target: Element | Window = document.body, more = {}) =>
  fireEvent.keyDown(target, { key, ...more });

function configure() {
  click('P1');
  click('Nasza zagrywka');
  click('Zapisz konfigurację');
}

function register(player: RegExp, action: string, result: string) {
  click(player);
  click(action);
  click(result);
  click('Zarejestruj akcję');
}

function openRecordings() {
  const toggle = button(/Nagrania seta/);
  if (toggle.getAttribute('aria-expanded') === 'false') {
    fireEvent.click(toggle);
  }
}

function addRecording(link: string, name = '') {
  openRecordings();
  if (!screen.queryByLabelText('Link do nagrania z YouTube')) {
    click('Dodaj nagranie');
  }
  fireEvent.change(screen.getByLabelText('Link do nagrania z YouTube'), {
    target: { value: link },
  });
  fireEvent.change(screen.getByLabelText('Nazwa nagrania'), { target: { value: name } });
  click('Dodaj');
}

function finish() {
  click('Zakończ set');
  fireEvent.change(screen.getByLabelText('My'), { target: { value: '25' } });
  fireEvent.change(screen.getByLabelText('Przeciwnik'), { target: { value: '20' } });
  click('Zapisz wynik i zakończ');
}

async function playAt(seconds: number) {
  const player = await playerReady();
  click('Odtwórz');
  player.time = seconds;
  return player;
}

async function start(seconds: number) {
  render(<App />);
  configure();
  addRecording(LINK_1, 'Mecz');
  return playAt(seconds);
}

describe('panel sterowania', () => {
  it('przed włączeniem filmu nie pozwala przewijać', async () => {
    render(<App />);
    addRecording(LINK_1);
    await playerReady();
    expect(slider().disabled).toBe(true);
    expect(button('Cofnij 5 s i zatrzymaj').disabled).toBe(true);
    expect(button('Odtwórz').disabled).toBe(false);
  });

  it('„Cofnij 5 s i zatrzymaj” cofa i zatrzymuje, także na początku filmu', async () => {
    const player = await start(100);
    click('Cofnij 5 s i zatrzymaj');
    expect([player.time, player.playerState]).toEqual([95, 2]);
    player.time = 2;
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5000);
    click('Cofnij 5 s i zatrzymaj');
    expect([player.time, player.playerState]).toEqual([0, 2]);
  });

  it('−5 s i +5 s nie zatrzymują filmu', async () => {
    const player = await start(100);
    click('Cofnij o 5 sekund');
    expect([player.time, player.playerState]).toEqual([95, 1]);
    click('Przewiń o 5 sekund do przodu');
    expect([player.time, player.playerState]).toEqual([100, 1]);
  });

  it('−1 s i +1 s przewijają, nie zmieniając odtwarzania ani pauzy', async () => {
    const player = await start(100);
    click('Cofnij o 1 sekundę');
    expect([player.time, player.playerState]).toEqual([99, 1]);
    click('Pauza');
    click('Przewiń o 1 sekundę do przodu');
    click('Przewiń o 1 sekundę do przodu');
    expect([player.time, player.playerState]).toEqual([101, 2]);
  });

  it('pasek pokazuje czas, a przeciąganie przewija raz, po puszczeniu', async () => {
    const player = await start(66);
    refresh();
    expect(slider().value).toBe('66');
    expect(screen.getByText('01:06 / 1:40:00')).toBeTruthy();

    const seek = vi.spyOn(player, 'seekTo');
    fireEvent.pointerDown(slider());
    fireEvent.change(slider(), { target: { value: '200' } });
    fireEvent.change(slider(), { target: { value: '300' } });
    refresh();
    expect(slider().value).toBe('300');
    expect(seek).not.toHaveBeenCalled();
    fireEvent.pointerUp(window);
    expect(seek).toHaveBeenCalledOnce();
    expect(player.time).toBe(300);
    // Film gra dalej jeszcze sekundę.
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
    player.time = 301;
    refresh();
    expect(slider().value).toBe('301');
  });

  it('prędkość: wybór, zmiana w menu YouTube i zachowanie przy zmianie nagrania', async () => {
    const player = await start(10);
    const isPressed = (name: string) => button(name).getAttribute('aria-pressed');
    expect(isPressed('1×')).toBe('true');
    click('0,25×');
    expect([player.rate, isPressed('0,25×')]).toEqual([0.25, 'true']);
    click('2×');
    expect([player.rate, isPressed('2×')]).toEqual([2, 'true']);
    click('0,75×');
    expect(player.rate).toBe(0.75);
    expect(isPressed('0,75×')).toBe('true');
    act(() => player.setPlaybackRate(1.5));
    expect(['0,5×', '0,75×', '1×'].map(isPressed)).toEqual(['false', 'false', 'false']);

    click('0,5×');
    addRecording(LINK_2);
    openRecordings();
    click(/^2\./);
    const second = await playerReady();
    expect(second).not.toBe(player);
    expect(second.rate).toBe(0.5);
    // YouTube potrafi wrócić do zwykłej prędkości, zanim film ruszy.
    act(() => second.setPlaybackRate(1));
    click('Odtwórz');
    expect(second.rate).toBe(0.5);
    expect(isPressed('0,5×')).toBe('true');
  });
});

describe('skróty klawiszowe', () => {
  it('spacja i strzałki sterują filmem', async () => {
    const player = await start(100);
    expect(press(' ')).toBe(false);
    expect(player.playerState).toBe(2);
    press(' ');
    expect(player.playerState).toBe(1);
    expect(press('ArrowLeft')).toBe(false);
    expect(player.time).toBe(95);
    press('ArrowRight');
    press('ArrowRight');
    expect(player.time).toBe(105);
  });

  it('przecinek cofa o 1 s, a kropka przewija o 1 s', async () => {
    const player = await start(100);
    expect(press(',')).toBe(false);
    expect(player.time).toBe(99);
    expect(press('.')).toBe(false);
    press('.');
    expect([player.time, player.playerState]).toEqual([101, 1]);
    press('.', document.body, { repeat: true });
    press(',', document.body, { ctrlKey: true });
    press('<', document.body, { shiftKey: true });
    expect(player.time).toBe(101);
    player.time = 0.4;
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5000);
    press(',');
    expect(player.time).toBe(0);
  });

  it('nie działają z Shift, Ctrl i Alt ani wielokrotnie po przytrzymaniu', async () => {
    const player = await start(100);
    for (const modifier of ['shiftKey', 'ctrlKey', 'altKey', 'metaKey']) {
      expect(press('ArrowLeft', document.body, { [modifier]: true })).toBe(true);
    }
    press(' ', document.body, { repeat: true });
    press('ArrowLeft', document.body, { repeat: true });
    expect([player.time, player.playerState]).toEqual([100, 1]);
  });

  it('nie działają podczas pisania ani w liście wyboru', async () => {
    const player = await start(100);
    openRecordings();
    click('Zmień nazwę nagrania Mecz');
    click('Konfiguracja seta');
    const fields = [
      screen.getByLabelText('Nowa nazwa nagrania'),
      screen.getByLabelText('Zawodnik w strefie P1'),
    ];
    for (const field of fields) {
      for (const key of [' ', 'ArrowLeft', 'ArrowRight', ',', '.']) {
        expect(press(key, field)).toBe(true);
      }
    }
    expect([player.time, player.playerState]).toEqual([100, 1]);
  });

  it('po kliknięciu przycisku myszą spacja steruje filmem, a po Tab naciska przycisk', async () => {
    const player = await start(100);
    fireEvent.pointerDown(button('Atak'));
    click('Atak');
    expect(press(' ', button('Atak'))).toBe(false);
    expect(fireEvent.keyUp(button('Atak'), { key: ' ' })).toBe(false);
    expect(player.playerState).toBe(2);

    press('Tab');
    expect(press(' ', button('Atak'))).toBe(true);
    expect(player.playerState).toBe(2);
    press('ArrowLeft', button('Atak'));
    expect(player.time).toBe(95);
  });

  it('po użyciu paska postępu działają skróty i Ctrl+Z', async () => {
    const player = await start(100);
    register(/Marek S\./, 'Zagrywka', 'As');
    refresh();
    press('ArrowRight', slider());
    expect(player.time).toBe(105);
    press('z', slider(), { ctrlKey: true });
    expect(marks()).toEqual([]);
  });

  it('bez nagrania klawisze zostają dla przeglądarki', () => {
    render(<App />);
    expect(press(' ')).toBe(true);
    expect(press('ArrowLeft')).toBe(true);
  });

  it('nie zmieniają formularza rejestracji', async () => {
    await start(100);
    click(/Marek S\./);
    click('Zagrywka');
    click('As');
    press(' ');
    press('ArrowLeft');
    press(',');
    click('Zarejestruj akcję');
    expect(marks()).toEqual([94]);
  });
});

describe('zmiana czasu zdarzenia', () => {
  const time = () => screen.getByTestId('edited-time').textContent;
  const editFirst = () =>
    fireEvent.click(screen.getAllByRole('button', { name: 'Edytuj zdarzenie' }).at(-1)!);

  it('ustawia czas z chwili kliknięcia dopiero po zapisaniu, a Ctrl+Z go cofa', async () => {
    const player = await start(10);
    register(/Marek S\./, 'Zagrywka', 'As');
    const before = replaySet(saved().sets[0]);
    editFirst();
    expect(time()).toBe('00:10');
    player.time = 42.34;
    click('Ustaw czas z filmu');
    expect(time()).toBe('00:10 → 00:42');
    expect(marks()).toEqual([10]);
    player.time = 90;
    click('Zapisz zmiany');
    expect(marks()).toEqual([42.3]);
    expect(replaySet(saved().sets[0]).score).toEqual(before.score);

    press('z', document.body, { ctrlKey: true });
    expect(marks()).toEqual([10]);
  });

  it('czas i pozostałe zmiany to jeden krok cofania', async () => {
    const player = await start(10);
    register(/Marek S\./, 'Zagrywka', 'As');
    editFirst();
    player.time = 42;
    click('Ustaw czas z filmu');
    click(/Tomek K\./);
    click('Zapisz zmiany');
    expect(events(saved().sets[0])[0]).toMatchObject({ playerId: P(2), video: { seconds: 42 } });
    click(/^Cofnij: edycja/);
    expect(events(saved().sets[0])[0]).toMatchObject({ playerId: P(1), video: { seconds: 10 } });
  });

  it('usuwa czas, a „Anuluj” i rezygnacja ze zmiany niczego nie zapisują', async () => {
    await start(10);
    register(/Marek S\./, 'Zagrywka', 'As');
    editFirst();
    click('Usuń czas z filmu');
    expect(time()).toBe('00:10 → –');
    click('Anuluj');
    editFirst();
    expect(time()).toBe('00:10');
    click('Usuń czas z filmu');
    click('Zostaw dotychczasowy czas');
    click('Zapisz zmiany');
    expect(marks()).toEqual([10]);

    editFirst();
    click('Usuń czas z filmu');
    click('Zapisz zmiany');
    expect(marks()).toEqual([null]);
    click(/^Cofnij: edycja/);
    expect(marks()).toEqual([10]);
  });

  it('działa dla punktu przeciwnika: sam czas albo razem z rodzajem', async () => {
    const player = await start(10);
    click('Punkt przeciwnika');
    editFirst();
    expect(screen.queryByRole('button', { name: 'Zapisz zmiany' })).toBeNull();
    player.time = 20;
    click('Ustaw czas z filmu');
    click('Zapisz zmiany');
    expect(events(saved().sets[0])[0]).toMatchObject({
      type: 'opponent_point',
      video: { seconds: 20 },
    });
    editFirst();
    click('Usuń czas z filmu');
    click('Błąd przeciwnika');
    expect(events(saved().sets[0])[0]).toMatchObject({ type: 'opponent_error', video: null });
  });

  it('dodaje czas zdarzeniu zapisanemu bez filmu', async () => {
    render(<App />);
    configure();
    register(/Marek S\./, 'Zagrywka', 'As');
    editFirst();
    expect(button('Ustaw czas z filmu').disabled).toBe(true);
    expect(button('Usuń czas z filmu').disabled).toBe(true);
    addRecording(LINK_1);
    await playAt(33);
    click('Ustaw czas z filmu');
    click('Zapisz zmiany');
    expect(marks()).toEqual([33]);
  });

  it('nie zapisuje czasu z nagrania usuniętego w trakcie edycji', async () => {
    const player = await start(10);
    click('Punkt przeciwnika');
    click('Edytuj zdarzenie');
    click('Usuń czas z filmu');
    click('Zapisz zmiany');
    fireEvent.click(button(/^Cofnij: edycja/));
    register(/Marek S\./, 'Zagrywka', 'As');
    addRecording(LINK_2, 'Drugie');
    openRecordings();
    click('2. Drugie');
    await playAt(50);
    expect(player.isDestroyed).toBe(true);
    editFirst();
    click('Ustaw czas z filmu');
    click('Usuń nagranie Drugie');
    expect(time()).toBe('00:10');
    expect(saved().sets[0].recordings).toHaveLength(1);
  });
});

describe('nagranie z poprzedniego seta', () => {
  it('nowy set dostaje własne nagranie, a poprzedni się nie zmienia', async () => {
    await start(10);
    register(/Marek S\./, 'Zagrywka', 'As');
    finish();
    const first = saved().sets[0];

    click('Nowy set');
    click('Użyj nagrania z seta 1: Mecz');
    const [before, after] = saved().sets;
    expect(before).toEqual(first);
    expect(after.recordings).toHaveLength(1);
    expect(after.recordings[0]).toMatchObject({
      name: 'Mecz',
      source: { kind: 'youtube', videoId: 'WH3BUlqTc-4' },
    });
    expect(after.recordings[0].id).not.toBe(first.recordings[0].id);

    configure();
    await playAt(700);
    register(/Marek S\./, 'Zagrywka', 'As');
    expect([marks(0), marks(1)]).toEqual([[10], [700]]);
    expect(events(saved().sets[1])[0].video?.recordingId).toBe(after.recordings[0].id);

    // Usunięcie nagrania w nowym secie nie dotyka poprzedniego.
    openRecordings();
    click('Usuń nagranie Mecz');
    expect(saved().sets[0]).toEqual(first);
    expect(currentPlayer).toThrow();
  });

  it('proponuje tylko dostępne nagrania, których set jeszcze nie ma', async () => {
    render(<App />);
    configure();
    expect(screen.queryByRole('button', { name: /Użyj nagrania/ })).toBeNull();
    addRecording(LINK_1, 'Część 1');
    addRecording(LINK_2, 'Część 2');
    await playerReady();
    finish();
    click('Nowy set');
    expect(screen.getAllByRole('button', { name: /Użyj nagrania/ })).toHaveLength(2);
    click('Użyj nagrania z seta 1: Część 2');
    openRecordings();
    expect(screen.queryByRole('button', { name: /Użyj nagrania/ })).toBeNull();
    click('Dodaj nagranie');
    expect(screen.getAllByRole('button', { name: /Użyj nagrania/ })).toHaveLength(1);
    expect(button('Użyj nagrania z seta 1: Część 1')).toBeTruthy();
  });
});
