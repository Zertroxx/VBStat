// @vitest-environment jsdom
// Oddzielenie zapisu od aplikacji (docs/ZADANIA.md, etap 8B) i zgodność danych.
// match-v12.json to zapis z wersji 11 z nowym numerem: zmiana formatu niczego innego nie rusza.
// teams-v1.json zapisała wersja sprzed oddzielenia zapisu.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { replaySet } from '../src/domain/replay';
import { undoLast } from '../src/domain/setOperations';
import { readMatch, serializeMatch } from '../src/storage/matchFormat';
import { PREVIOUS_KEY, STORAGE_KEY } from '../src/storage/matchStorage';
import { TEAMS_KEY } from '../src/storage/teamStorage';
import type { Match } from '../src/types';
import { installFakeYouTube } from './fakeYouTube';
import matchText from './fixtures/match-v12.json?raw';
import teamsText from './fixtures/teams-v1.json?raw';
import { matchOf, newSet, renderMatch, serve } from './helpers';
import { createMemoryStores } from './memoryStores';

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

function read(text: string): Match {
  const result = readMatch(text);
  if (result.kind !== 'match') {
    throw new Error(result.kind);
  }
  expect(result.skipped).toBe(0);
  return result.match;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  installFakeYouTube();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('zgodność z danymi sprzed zmiany', () => {
  it('otwarcie nie zmienia ani znaku w meczu, kopii i drużynach', () => {
    const previousText = serializeMatch(matchOf([serve(newSet(), 1)], [1]));
    localStorage.setItem(STORAGE_KEY, matchText);
    localStorage.setItem(PREVIOUS_KEY, previousText);
    localStorage.setItem(TEAMS_KEY, teamsText);
    renderMatch({ wrapper: StrictMode });
    click('Dane meczu');
    click('Menu');
    click(/Drużyny i zawodnicy/);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(matchText);
    expect(localStorage.getItem(PREVIOUS_KEY)).toBe(previousText);
    expect(localStorage.getItem(TEAMS_KEY)).toBe(teamsText);
    expect(localStorage).toHaveLength(3);
  });

  it('eksport i ponowny import dają identyczny zapis', async () => {
    localStorage.setItem(STORAGE_KEY, matchText);
    let exported: Blob | null = null;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      exported = blob;
      return 'blob:mecz';
    }) as typeof URL.createObjectURL;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { unmount } = renderMatch();
    click('Dane meczu');
    click('Eksportuj mecz');
    const fileText = await exported!.text();
    // Plik różni się od zapisu tylko datą eksportu.
    const { exportedAt, ...content } = JSON.parse(fileText);
    expect(exportedAt).toEqual(expect.any(String));
    expect(JSON.stringify(content)).toBe(matchText);
    unmount();

    localStorage.clear();
    renderMatch();
    click('Dane meczu');
    fireEvent.change(screen.getByLabelText('Plik z meczem'), {
      target: { files: [new File([fileText], 'mecz.json')] },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Wczytaj mecz' }));
    await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toBe(matchText));
  });

  it('historia, ustawienia setów i cofanie działają jak przed zmianą', () => {
    const [first, second] = read(matchText).sets;
    expect(first.config).toMatchObject({ startRotation: 1, firstServe: 'us' });
    expect(first.config!.libero!.replaces).toHaveLength(2);
    expect(second.config).toMatchObject({ startRotation: 3, firstServe: 'opponent', lineup: null });
    expect([first.officialScore, first.timeline.length]).toEqual([{ us: 25, opponent: 23 }, 11]);
    expect(first.recordings.map(({ isRemoved }) => Boolean(isRemoved))).toEqual([false, true]);
    // Wartości policzone z historii przez wersję sprzed zmiany.
    expect([first, second].map((set) => replaySet(set).score)).toEqual([{ us: 2, opponent: 3 }, { us: 1, opponent: 0 }]);
    expect([first, second].map((set) => replaySet(set).rallies.length)).toEqual([2, 1]);
    // Cofnięcie wszystkiego wraca do pustego seta.
    const undone = first.undo.reduce(undoLast, first);
    expect([undone.timeline, undone.config, undone.status]).toEqual([[], null, 'in_progress']);
  });
});

describe('aplikacja na zapisie w pamięci', () => {
  function open(memory: ReturnType<typeof createMemoryStores>) {
    const read = vi.spyOn(Storage.prototype, 'getItem');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    const view = render(<App stores={memory.stores} />);
    // Poza znacznikiem karty (sessionStorage) nic nie dotyka przeglądarki.
    const usedKeys = () =>
      [...read.mock.calls, ...write.mock.calls].map(([key]) => key).filter((key) => key !== 'vbstat:open-tab');
    return { ...view, usedKeys };
  }

  it('rejestruje, zastępuje i przywraca mecz oraz zmienia drużyny bez przeglądarki', () => {
    const start = matchOf([serve(newSet({ lineup: null }), 1)], [1, 2]);
    const memory = createMemoryStores({ match: start });
    const { usedKeys, unmount } = open(memory);
    click(/Rejestrowanie meczu/);
    click('Punkt przeciwnika');
    const played = memory.saved.match!;
    expect(played.sets[0].timeline).toHaveLength(2);

    click('Dane meczu');
    click('Nowy mecz');
    fireEvent.change(document.querySelector('.new-match input[type=date]')!, {
      target: { value: '2026-12-20' },
    });
    click(/Rozpocznij mecz/);
    click('Rozpocznij nowy mecz');
    expect(memory.saved.match).toMatchObject({ date: '2026-12-20' });
    expect(memory.saved.previous).toEqual(played);
    click('Dane meczu');
    click('Przywróć poprzedni mecz');
    click('Przywróć mecz');
    expect(memory.saved.match).toEqual(played);

    click('Menu');
    click(/Drużyny i zawodnicy/);
    click('＋ Nowa drużyna');
    fireEvent.change(screen.getByLabelText('Nazwa nowej drużyny'), { target: { value: 'B' } });
    click('Utwórz');
    expect(memory.saved.teams.teams.map(({ name }) => name)).toEqual(['Moja drużyna', 'B']);

    expect(usedKeys()).toEqual([]);
    expect(localStorage).toHaveLength(0);
    unmount();
    expect(memory.listeners.size).toBe(0);
  });

  it('nieudany zapis pokazuje ostrzeżenie i niczego nie zastępuje', () => {
    const start = matchOf([serve(newSet({ lineup: null }), 1)], [1]);
    const memory = createMemoryStores({ match: start });
    open(memory);
    click(/Rejestrowanie meczu/);
    memory.settings.isFull = true;
    click('Punkt przeciwnika');
    expect(screen.getByRole('alert').textContent).toMatch(/Nie udało się zapisać/);
    expect(memory.saved.match).toEqual(start);
  });

  it('przejmuje mecz zmieniony gdzie indziej i jego blokadę zapisu', () => {
    const memory = createMemoryStores({ match: matchOf([newSet()], [1]) });
    open(memory);
    click(/Rejestrowanie meczu/);
    click('Atak');
    const other = matchOf([serve(newSet({ lineup: null }), 2)], [2]);
    act(() => memory.changeElsewhere({ match: other, canSave: true, notice: null }));
    expect(memory.saved.match).toEqual(other);
    expect(screen.getByRole('button', { name: 'Atak' }).className).not.toContain('selected');
    act(() => memory.changeElsewhere({ match: null, canSave: false, notice: 'Nowsza wersja' }));
    click('Punkt przeciwnika');
    expect(screen.getByText('Nowsza wersja')).toBeTruthy();
    expect(memory.saved.match).toEqual(other);
  });
});
