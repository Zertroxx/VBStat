// @vitest-environment jsdom
// Od liczby w statystykach podstawowych do akcji na filmie.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/app/App';
import Viewer from '../src/viewer/Viewer';
import { saveMatch } from '../src/storage/matchStorage';
import type { GameEvent, Match, MatchSet } from '../src/types';
import type { Id } from '../src/utils/ids';
import type { SharedReader } from '../src/viewer/sharedReader';
import { FakePlayer, installFakeYouTube, playerReady } from './fakeYouTube';
import { add, matchOf, newSet, opponent, receive, serve } from './helpers';

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string | RegExp) => fireEvent.click(button(name));
const events = () => document.querySelectorAll('.film-event');
// Nagłówki kolumn mają te same nazwy co zakładki.
const tab = (name: string) =>
  within(screen.getByRole('group', { name: 'Element' })).getByRole('button', { name });
const openTab = (name: string) => fireEvent.click(tab(name));

// Każdy rodzaj akcji, błędy drużyny i zdarzenia przeciwnika.
function richSet(): MatchSet {
  let set = serve(newSet(), 1, 'ace');
  set = serve(set, 1, 'error');
  for (const [quality, result] of [['perfect', 'point'], ['positive', 'blocked'], ['negative', 'error'], ['positive', 'defended']]) {
    set = add(add(receive(set, 5, quality), 2, 'setting', 'positive'), 4, 'attack', result);
  }
  set = add(set, 3, 'block', 'point');
  set = add(receive(set, 5, 'error'), 2, 'defense', 'cover');
  set = add(serve(set, 2), 'team', 'other', 'rotation_fault');
  set = add(serve(set, 2), 2, 'setting', 'error');
  return opponent(opponent(set, 'opponent_error'), 'opponent_point');
}

let films = 0;
function withFilm(set: MatchSet, videoId = 'aaaaaaaaaaa'): MatchSet {
  films += 1;
  const id = `film-${films}`;
  return {
    ...set,
    recordings: [{ id, name: id, source: { kind: 'youtube', videoId }, isRemoved: false }],
    timeline: set.timeline.map((entry, index) => ({
      ...(entry as GameEvent),
      video: { recordingId: id, seconds: 60 + index * 10 },
    })),
  };
}
const makeMatch = (id: string, name: string, date: string, ...sets: MatchSet[]): Match => ({
  ...matchOf(sets.map((set, index) => ({ ...set, number: index + 1 })), [1, 2, 3, 4, 5, 6]),
  id: id as Id, opponent: name, date,
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  installFakeYouTube();
});
afterEach(cleanup);

const picks = () => screen.queryAllByRole('button', { name: /^Zaznacz/ }) as HTMLButtonElement[];
const pick = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const bar = () => screen.queryByRole('region', { name: 'Zaznaczona liczba' });
const ELEMENTS = ['Podsumowanie', 'Zagrywka', 'Przyjęcie', 'Rozegranie', 'Atak', 'Obrona', 'Blok', 'Inne'];

describe('w aplikacji', () => {
  function open(set: MatchSet) {
    saveMatch(makeMatch('m1', 'AZS', '2026-12-20', set));
    render(<App allowsLocalWork />);
    click(/Statystyki podstawowe/);
  }

  it('lista akcji ma tyle pozycji, ile wynosi każda liczba w tabeli', async () => {
    open(withFilm(richSet()));
    let checked = 0;
    for (const element of ELEMENTS) {
      openTab(element);
      const names = picks().map((item) => item.getAttribute('aria-label')!);
      for (const name of names) {
        fireEvent.click(screen.getByRole('button', { name }));
        click('Zobacz akcje');
        expect(events(), `${element}: ${name}`).toHaveLength(Number(name.split(', ').at(-1)));
        click('‹ Wróć do statystyk');
        await waitFor(() => expect(bar()).toBeTruthy());
        click('Odznacz');
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(60);
  }, 30000);

  it('kliknięcie tylko zaznacza, a powrót z filmu zachowuje zakładkę i zaznaczenie', async () => {
    open(withFilm(richSet()));
    expect(screen.queryByRole('button', { name: /^Zaznacz: Ratio/ })).toBeNull();
    openTab('Atak');
    pick(/^Zaznacz: Atak, cała drużyna, 4$/);
    expect(FakePlayer.all).toHaveLength(0);
    expect(bar()!.textContent).toContain('4 akcje');

    click('Zobacz akcje');
    await playerReady();
    expect(screen.queryByRole('button', { name: 'Film i akcje' })).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();

    click('‹ Wróć do statystyk');
    await waitFor(() => expect(button('Zobacz akcje')).toBeTruthy());
    expect(tab('Atak').getAttribute('aria-pressed')).toBe('true');
    expect(window.location.hash).toBe('#statystyki');
    openTab('Blok');
    expect(bar()).toBeNull();
  });

  it('rodzaj ataku jest w filmie filtrem, który można zdjąć', () => {
    open(withFilm(richSet()));
    openTab('Atak');
    pick(/^Zaznacz: Atak, Po wystawie, cała drużyna/);
    click('Zobacz akcje');
    const filtered = events().length;
    click('Usuń filtr: Atak po wystawie');
    expect(events().length).toBeGreaterThanOrEqual(filtered);
  });

  it('w widoku ról i bez filmu liczb nie da się zaznaczyć', () => {
    open(withFilm(richSet()));
    click('Role');
    expect(picks()).toHaveLength(0);
    cleanup();
    localStorage.clear();
    window.history.replaceState(null, '', '/');
    open(richSet());
    expect(picks()).toHaveLength(0);
  });

  it('po wyjściu do menu film nie zostaje otwarty', async () => {
    open(withFilm(richSet()));
    openTab('Zagrywka');
    fireEvent.click(picks()[0]);
    click('Zobacz akcje');
    click('Menu');
    click(/Statystyki podstawowe/);
    expect(screen.queryByRole('button', { name: '‹ Wróć do statystyk' })).toBeNull();
    expect(screen.getByRole('table')).toBeTruthy();
  });
});

describe('na stronie dla oglądających', () => {
  const match = makeMatch('m1', 'Zieloni', '2026-12-13', withFilm(richSet()));
  const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 10))));

  async function open(showsRecordings: boolean) {
    const reader: SharedReader = {
      readTeam: async () => ({
        kind: 'ok',
        value: {
          name: 'Czerwoni',
          showsRecordings,
          matches: [{ id: match.id, date: match.date, opponent: match.opponent, version: 'v1', sets: [] }],
        },
      }),
      readMatch: async () => ({ kind: 'ok', value: { match, hiddenPlayers: [] } }),
    };
    window.matchMedia = (() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as never;
    window.scrollTo = () => {};
    window.history.replaceState(null, '', `/ogladaj#${'a'.repeat(32)}`);
    render(<Viewer reader={reader} />);
    await settle();
    await settle();
  }

  it('otwiera film z liczby i wraca do tej samej zakładki', async () => {
    await open(true);
    openTab('Zagrywka');
    fireEvent.click(picks()[0]);
    click('Zobacz akcje');
    await playerReady();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Film i akcje' })).toBeNull();

    click('‹ Wróć do statystyk');
    await waitFor(() => expect(button('Zobacz akcje')).toBeTruthy());
    expect(tab('Zagrywka').getAttribute('aria-pressed')).toBe('true');
    expect(button('Film i akcje')).toBeTruthy();
  });

  it('bez zgody na nagrania liczby są zwykłym tekstem', async () => {
    await open(false);
    expect(screen.getAllByRole('table').length).toBeGreaterThan(0);
    expect(picks()).toHaveLength(0);
  });
});
