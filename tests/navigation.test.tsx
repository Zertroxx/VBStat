// @vitest-environment jsdom
// Menu główne i przechodzenie między ekranami.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { TAB_KEY } from '../src/app/useScreen';
import { addRecording, createRecording } from '../src/domain/recordings';
import { loadMatch, saveMatch } from '../src/storage/matchStorage';
import { FakePlayer, installFakeYouTube, playerReady } from './fakeYouTube';
import { matchOf, newSet, renderMatch, serve } from './helpers';

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const heading = () => screen.queryByRole('heading', { name: 'Co chcesz zrobić?' });
const isMatchOpen = () => screen.queryByRole('button', { name: 'Eksportuj mecz' }) !== null;
const eventCount = () => loadMatch().match!.sets[0].timeline.length;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  installFakeYouTube();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  const recording = createRecording('Mecz', { kind: 'youtube', videoId: 'abcdefghijk' });
  saveMatch(matchOf([addRecording(serve(newSet(), 1), recording)], [1, 2, 3, 4, 5, 6]));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('uruchamianie', () => {
  it('nowe uruchomienie otwiera menu, nawet z adresu ekranu meczu, i nie wczytuje filmu', async () => {
    window.history.replaceState(null, '', '/#mecz');
    render(<App />, { wrapper: StrictMode });
    await act(async () => {});
    expect(heading()).toBeTruthy();
    expect(window.location.hash).toBe('');
    expect(FakePlayer.all).toHaveLength(0);
    expect(screen.getByText('Bieżący mecz: Moja drużyna, set 1')).toBeTruthy();
    expect(screen.getByText('1 drużyna')).toBeTruthy();
  });

  it.each([
    ['#mecz', () => isMatchOpen()],
    ['#druzyny', () => screen.queryByRole('button', { name: '＋ Nowa drużyna' }) !== null],
    ['#nieznany', () => heading() !== null],
  ])('odświeżenie %s zostawia na miejscu', (hash, isOpen) => {
    sessionStorage.setItem(TAB_KEY, '1');
    window.history.replaceState(null, '', `/${hash}`);
    render(<App />);
    expect(isOpen()).toBe(true);
  });
});

describe('przechodzenie', () => {
  it('„Wstecz” i „Dalej” w przeglądarce zmieniają ekran', async () => {
    render(<App />);
    click(/Rejestrowanie meczu/);
    expect(window.location.hash).toBe('#mecz');
    act(() => window.history.back());
    await waitFor(() => expect(heading()).toBeTruthy());
    act(() => window.history.forward());
    await waitFor(() => expect(isMatchOpen()).toBe(true));
    click('Menu');
    act(() => window.history.back());
    await waitFor(() => expect(isMatchOpen()).toBe(true));
  });

  it('wyjście zatrzymuje film, a po powrocie stoi on w tym samym miejscu', async () => {
    renderMatch();
    const player = await playerReady();
    act(() => player.playVideo());
    player.time = 321;
    click('Menu');
    expect(player.playerState).toBe(2);
    click(/Rejestrowanie meczu/);
    await act(async () => {});
    expect(FakePlayer.all).toHaveLength(1);
    expect([player.playerState, player.time, player.isDestroyed]).toEqual([2, 321, false]);
  });

  it('film, który rusza dopiero po wyjściu, też się zatrzymuje', async () => {
    renderMatch();
    const player = await playerReady();
    click('Menu');
    act(() => player.playVideo());
    expect(player.playerState).toBe(2);
  });

  it('poza meczem skróty i Ctrl+Z nie działają, a w meczu znów tak', async () => {
    renderMatch();
    const player = await playerReady();
    act(() => player.playVideo());
    const before = eventCount();
    click('Menu');
    fireEvent.keyDown(document.body, { key: ' ' });
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    expect(player.playerState).toBe(2);
    expect(eventCount()).toBe(before);
    click(/Rejestrowanie meczu/);
    fireEvent.keyDown(document.body, { key: ' ' });
    expect(player.playerState).toBe(1);
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    expect(eventCount()).toBe(before - 1);
  });

  it('niedokończony wybór w panelu zostaje po powrocie', () => {
    renderMatch();
    click('Atak');
    click('Menu');
    click(/Rejestrowanie meczu/);
    expect(screen.getByRole('button', { name: 'Atak' }).className).toContain('selected');
  });
});
