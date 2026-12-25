// @vitest-environment jsdom
// Szybsze rejestrowanie: domyślne wyniki, podpowiadany zawodnik, Enter i kolejność koszulek.
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actionTypes } from '../src/data/mockData';
import { replaySet } from '../src/domain/replay';
import { correctScore, finishSet } from '../src/domain/setOperations';
import { playerGroups, suggestedAction, suggestedPlayer, swapPlayers } from '../src/domain/suggestions';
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
  it('rodzaje akcji stoją w kolejności ustalonej przez autora', () => {
    expect(actionTypes.map(({ label }) => label)).toEqual(
      ['Zagrywka', 'Przyjęcie', 'Rozegranie', 'Atak', 'Obrona', 'Blok', 'Inne']
    );
  });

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
    // Rozgrywający spoza boiska nie przeszkadza, ale dwóch w szóstce to niewiadoma.
    const outside = { ...set, roles: { [P(8)]: 'setter' as const } };
    expect(suggestedPlayer('setting', outside, replaySet(outside))).toBe(P(4));
    const two = { ...set, roles: { [P(2)]: 'setter' as const } };
    expect(suggestedPlayer('setting', two, replaySet(two))).toBeNull();
  });
});

describe('następna akcja', () => {
  const next = (set: MatchSet) => suggestedAction(set.config, replaySet(set));

  it('na początku seta zależy od pierwszej zagrywki', () => {
    expect(next(newSet())).toBe('serve');
    expect(next(newSet({ firstServe: 'opponent' }))).toBe('reception');
    expect(next(correctScore(newSet({ firstServe: 'opponent' }), 'us', 1))).toBe('reception');
    expect(next({ ...newSet(), config: null })).toBeNull();
  });

  it('po punkcie zagrywa ten, kto go zdobył', () => {
    expect(next(serve(newSet(), 1, 'ace'))).toBe('serve');
    expect(next(serve(newSet(), 1, 'error'))).toBe('reception');
    expect(next(opponent(newSet(), 'opponent_error'))).toBe('serve');
    expect(next(opponent(newSet(), 'opponent_point'))).toBe('reception');
    // Korekta ręczna niczego nie zmienia.
    expect(next(correctScore(serve(newSet(), 1, 'ace'), 'opponent', 1))).toBe('serve');
  });

  it('w trakcie wymiany idzie za ostatnim zdarzeniem', () => {
    const start = receive(newSet(), 5);
    expect(next(start)).toBe('setting');
    expect(next(serve(newSet(), 1))).toBe('defense');
    expect(next(add(start, 1, 'setting', 'positive'))).toBe('attack');
    expect(next(add(start, 1, 'setting', 'situational'))).toBe('attack');
    expect(next(add(start, 4, 'attack', 'defended'))).toBe('defense');
    expect(next(add(start, 3, 'block', 'touch'))).toBe('defense');
    expect(next(add(start, 5, 'defense', 'freeball'))).toBe('setting');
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

  it('przyjęcie, rozegranie i atak to dwa kliknięcia i trzy razy Enter', () => {
    open(newSet({ ...FULL, firstServe: 'opponent' }));
    expect(isSelected('Przyjęcie')).toBe(true);
    click(/Michał P\./);
    enter();
    enter();
    click(/Kuba M\./);
    enter();
    expect(events()).toMatchObject([
      { playerId: P(5), actionId: 'reception', resultId: 'positive' },
      { playerId: P(1), actionId: 'setting', resultId: 'positive' },
      { playerId: P(4), actionId: 'attack', resultId: 'defended', attackTypeId: null },
    ]);
    expect(isSelected('Obrona')).toBe(true);
    enter(); // bez zawodnika nic się nie zapisuje
    expect(events()).toHaveLength(3);
  });

  it('podpowiedź można zmienić: sam wynik, zawodnika albo rodzaj akcji', () => {
    open();
    click('As'); // zagrywka i zagrywający zostają
    enter();
    expect(events()).toMatchObject([{ playerId: P(1), actionId: 'serve', resultId: 'ace' }]);
    expect(isSelected('Zagrywka')).toBe(true);
    click(/Tomek K\./);
    expect(isSelected('Zagrywka')).toBe(true);
    click('Blok');
    enter();
    expect(events()[1]).toMatchObject({ playerId: P(2), actionId: 'block', resultId: 'point' });
  });

  it('zgadza się po punkcie przeciwnika i po cofnięciu', () => {
    open();
    click('Punkt przeciwnika');
    expect(isSelected('Przyjęcie')).toBe(true);
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(isSelected('Zagrywka')).toBe(true);
    expect(isSelected(/Marek S\./)).toBe(true);
  });

  it('przy dodawaniu wcześniej podpowiada tylko dalszy ciąg nowej akcji', () => {
    open(serve(serve(newSet(FULL), 1, 'ace'), 1, 'ace'));
    click('Dodaj zdarzenie do akcji 1');
    expect(document.querySelector('.action-grid .selected')).toBeNull();
    cleanup();
    renderMatch();
    fireEvent.click(document.querySelector('.insertion-gap')!);
    expect(document.querySelector('.action-grid .selected')).toBeNull();
    click('Zagrywka');
    enter();
    expect(events()).toHaveLength(2); // na razie tylko szkic
    expect(isSelected('Obrona')).toBe(true);
    click(/Tomek K\./);
    click('Atak');
    click('Punkt');
    enter();
    expect(document.querySelector('.action-grid .selected')).toBeNull(); // akcja skończona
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
    // Kolejne nie naciskają jeszcze raz przycisku klikniętego myszą: drugi zapisuje
    // podpowiedziane rozegranie, a trzeci czeka na wybór atakującego.
    expect(enter(action)).toBe(false);
    expect(enter(action)).toBe(false);
    expect(events()).toMatchObject([{ actionId: 'reception' }, { actionId: 'setting', playerId: P(1) }]);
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
