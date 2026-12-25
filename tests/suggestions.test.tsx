// @vitest-environment jsdom
// Szybsze rejestrowanie: domyślne wyniki, podpowiadany zawodnik, Enter i kolejność koszulek.
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actionTypes } from '../src/data/mockData';
import { replaySet } from '../src/domain/replay';
import { finishSet } from '../src/domain/setOperations';
import { playerGroups, suggestedPlayer, swapPlayers } from '../src/domain/suggestions';
import { PLAYER_ORDER_KEY } from '../src/storage/playerOrder';
import { loadMatch, saveMatch } from '../src/storage/matchStorage';
import type { MatchSet, SetConfig } from '../src/types';
import { add, config, LIBERO, matchOf, newSet, opponent, P, receive, renderMatch, serve } from './helpers';

const FULL: Partial<SetConfig> = { libero: { playerId: LIBERO, replaces: [P(3), P(6)] } };
const SIMPLIFIED: Partial<SetConfig> = {
  gameSystem: 'simplified_5_1',
  libero: { playerId: P(6), replaces: [P(3)] },
};

const server = (set: MatchSet) => suggestedPlayer('serve', set, replaySet(set));
const regain = (set: MatchSet) => add(receive(set, 5), 4, 'attack', 'point');

describe('domyślne wyniki', () => {
  it('są takie, jak ustalił autor', () => {
    const labels = Object.fromEntries(
      actionTypes.map(({ label, results, defaultResult }) => [
        label,
        results.find(({ id }) => id === defaultResult)?.label,
      ])
    );
    expect(labels).toEqual({
      Atak: 'Nieskończony',
      Zagrywka: 'Udana',
      Przyjęcie: 'Pozytywne',
      Blok: 'Punkt',
      Obrona: 'Obrona po ataku',
      Rozegranie: 'Pozytywne',
      Inne: undefined,
    });
  });
});

describe('podpowiadany zawodnik', () => {
  it.each([
    ['5-1 Pełny', FULL, [1, 2, 3, 4, 5, 6]],
    ['5-1 Uproszczony', SIMPLIFIED, [1, 2, 6, 4, 5, 6]],
  ])('%s: kolejny zagrywający przez dwa obroty', (_, changes, servers) => {
    for (const firstServe of ['us', 'opponent'] as const) {
      let set = newSet({ ...changes, firstServe });
      // Po przyjęciu na początku zagrywa już następna rotacja.
      const order = firstServe === 'us' ? servers : [...servers.slice(1), servers[0]];
      if (firstServe === 'opponent') {
        expect(server(set)).toBeNull();
        set = regain(set);
      }
      for (const place of [...order, ...order]) {
        expect(server(set)).toBe(P(place));
        set = serve(set, place, 'ace');
        expect(server(set)).toBe(P(place)); // wygrana akcja: zagrywa ten sam
        set = serve(set, place, 'error');
        expect(server(set)).toBeNull(); // zagrywa przeciwnik
        set = regain(set);
      }
      expect([...replaySet(set).contexts.values()].every(({ issue }) => issue === null)).toBe(true);
    }
  });

  it('zmiennik zagrywa dalej w swojej serii, a bez ustawienia nie ma podpowiedzi', () => {
    expect(server(serve(newSet(FULL), 8, 'ace'))).toBe(P(8));
    expect(server(newSet({ lineup: null }))).toBeNull();
    expect(server(opponent(newSet(FULL), 'opponent_error'))).toBe(P(1));
  });

  it('rozgrywa osoba z tą rolą, a przy innych akcjach nie ma podpowiedzi', () => {
    const set = newSet({ ...FULL, startRotation: 4 });
    expect(suggestedPlayer('setting', set, replaySet(set))).toBe(P(4));
    for (const { id } of actionTypes.filter((item) => !['serve', 'setting'].includes(item.id))) {
      expect(suggestedPlayer(id, set, replaySet(set))).toBeNull();
    }
    const two = { ...set, roles: { [P(8)]: 'setter' as const } };
    expect(suggestedPlayer('setting', two, replaySet(two))).toBeNull();
  });
});

describe('kolejność koszulek', () => {
  const { players } = matchOf([newSet()], [1, 2, 3, 4, 5, 6, 7, 8]);
  const numbers = (groups: ReturnType<typeof playerGroups>) =>
    groups.map((group) => group.map(({ number }) => number));
  const ascending = (list: number[]) => list.toSorted((a, b) => a - b);

  it('domyślnie pierwszy skład z libero i reszta, po numerach', () => {
    const groups = playerGroups(players, config(FULL), []);
    expect(groups.map((group) => group.length)).toEqual([7, 1]);
    expect(numbers(groups)).toEqual(numbers(groups).map(ascending));
    expect(playerGroups(players, config(SIMPLIFIED), []).map((group) => group.length)).toEqual([6, 2]);
    const single = playerGroups(players, null, []);
    expect(single).toHaveLength(1);
    expect(numbers(single)).toEqual(numbers(single).map(ascending));
  });

  it('własna jest jedną grupą, a nowe osoby są na końcu', () => {
    const [group, ...rest] = playerGroups(players, config(FULL), [P(4), P(2), P(8)]);
    expect(rest).toEqual([]);
    expect(group.slice(0, 3).map(({ id }) => id)).toEqual([P(4), P(2), P(8)]);
    expect(group).toHaveLength(8);
    expect(swapPlayers([P(1), P(2), P(3)], P(1), P(3))).toEqual([P(3), P(2), P(1)]);
  });
});

describe('ekran', () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const isSelected = (name: string | RegExp) =>
    screen.getByRole('button', { name }).className.includes('selected');
  const enter = (target: Element = document.body, init = {}) =>
    fireEvent.keyDown(target, { key: 'Enter', ...init });
  const events = () => loadMatch().match!.sets[0].timeline;
  const jerseys = () =>
    [...document.querySelectorAll('.action-panel .player-card .player-name')].map((item) => item.textContent);

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function open(set = newSet(FULL)) {
    saveMatch(matchOf([set], [1, 2, 3, 4, 5, 6, 7, 8]));
    renderMatch();
  }

  it('zagrywka: dwa kroki do zapisania', () => {
    open();
    click('Zagrywka');
    expect(isSelected(/Marek S\./)).toBe(true);
    expect(isSelected('Udana')).toBe(true);
    enter();
    expect(events()).toMatchObject([{ playerId: P(1), actionId: 'serve', resultId: 'in_play' }]);
    enter(); // pusty formularz: nic się nie dzieje
    expect(events()).toHaveLength(1);
  });

  it('podpowiedź znika przy innej akcji, a wybór użytkownika zostaje', () => {
    open();
    click('Rozegranie');
    expect(isSelected(/Marek S\./)).toBe(true);
    click('Atak');
    expect(isSelected(/Marek S\./)).toBe(false);
    expect(isSelected('Nieskończony')).toBe(true);
    // Kliknięcie podpowiedzianej osoby potwierdza ją, drugie odznacza.
    click('Rozegranie');
    click(/Marek S\./);
    expect(isSelected(/Marek S\./)).toBe(true);
    click('Atak');
    expect(isSelected(/Marek S\./)).toBe(true);
    click(/Marek S\./);
    expect(isSelected(/Marek S\./)).toBe(false);
    click(/Tomek K\./);
    click('Zagrywka');
    expect(isSelected(/Tomek K\./)).toBe(true);
    click('Inne');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Zarejestruj akcję' }).disabled).toBe(true);
  });

  it('Enter nie powtarza zapisu i nie działa w polach ani po przejściu Tabem', () => {
    open();
    click(/Tomek K\./);
    const action = screen.getByRole('button', { name: 'Przyjęcie' });
    fireEvent.pointerDown(action);
    fireEvent.click(action);
    enter(action, { repeat: true });
    enter(action, { ctrlKey: true });
    expect(events()).toHaveLength(0);
    fireEvent.keyDown(action, { key: 'Tab' });
    expect(enter(action)).toBe(true); // przycisk działa zwyczajnie
    expect(events()).toHaveLength(0);
    fireEvent.pointerDown(action);
    expect(enter(action)).toBe(false);
    expect(events()).toMatchObject([{ playerId: P(2), resultId: 'positive' }]);
    // Drugi Enter nie naciska jeszcze raz przycisku klikniętego myszą.
    expect(enter(action)).toBe(false);
    expect(events()).toHaveLength(1);
  });

  it('Enter nie działa poza ekranem meczu', () => {
    open();
    click('Zagrywka');
    click('Menu');
    enter();
    expect(events()).toHaveLength(0);
  });

  it('poprawianie zdarzenia niczego nie podpowiada', () => {
    open(receive(newSet(FULL), 5, 'perfect'));
    click(/^Edytuj/);
    expect(isSelected('Perfekcyjne')).toBe(true);
    click('Rozegranie');
    expect(isSelected('Pozytywne')).toBe(false);
    expect(isSelected(/Michał P\./)).toBe(true);
    enter();
    expect(events()).toMatchObject([{ actionId: 'reception', resultId: 'perfect' }]);
  });

  it('własna kolejność zostaje po odświeżeniu, a domyślna wraca jednym kliknięciem', () => {
    open();
    const start = jerseys();
    click('Ułóż koszulki');
    const cards = () => within(screen.getByRole('region', { name: 'Układanie koszulek' })).getAllByRole('button');
    fireEvent.click(cards()[0]);
    fireEvent.click(cards()[7]);
    expect(jerseys()).toEqual([start[7], ...start.slice(1, 7), start[0]]);
    // Przeciągnięcie działa tak samo.
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(cards()[1], { dataTransfer });
    fireEvent.drop(cards()[2], { dataTransfer });
    const custom = [start[7], start[2], start[1], ...start.slice(3, 7), start[0]];
    expect(jerseys()).toEqual(custom);
    click('Gotowe');
    expect(screen.getByRole('button', { name: 'Zarejestruj akcję' })).toBeTruthy();
    expect(events()).toHaveLength(0);

    cleanup();
    renderMatch();
    expect(jerseys()).toEqual(custom);
    click('Ułóż koszulki');
    click('Kolejność domyślna');
    click('Gotowe');
    expect(jerseys()).toEqual(start);
  });

  it('uszkodzone ustawienie kolejności nie psuje ekranu', () => {
    localStorage.setItem(PLAYER_ORDER_KEY, '{"zle":[1]');
    open();
    expect(jerseys()).toHaveLength(8);
  });

  it('w zakończonym secie nie ma układania', () => {
    open(finishSet(serve(newSet(FULL), 1), { us: 25, opponent: 20 }));
    expect(screen.queryByRole('button', { name: 'Ułóż koszulki' })).toBeNull();
  });
});
