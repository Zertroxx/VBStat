// @vitest-environment jsdom
// Role w secie (KONCEPCJA, punkt 9.10).
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actionTypes } from '../src/data/mockData';
import { playerRoles } from '../src/data/roles';
import { computeStats, countAction } from '../src/domain/matchStats';
import { automaticRoles, peopleInSet, possibleMiddles, rolesInSet, setRoles } from '../src/domain/roles';
import type { RoleChoices } from '../src/domain/roles';
import { configureSet, finishSet, undoLast } from '../src/domain/setOperations';
import { readMatch, serializeMatch } from '../src/storage/matchFormat';
import { loadMatch, saveMatch } from '../src/storage/matchStorage';
import type { MatchSet, SetConfig } from '../src/types';
import textV9 from './fixtures/match-v9.json?raw';
import currentText from './fixtures/match-v15.json?raw';
import { add, config, LIBERO, matchOf, newSet, P, receive, renderMatch, serve } from './helpers';

// Szóstka z helpers.ts stoi w strefach 1–6, więc rozgrywa 1, a atakuje 4.
const SIMPLIFIED: Partial<SetConfig> = {
  gameSystem: 'simplified_5_1',
  libero: { playerId: P(6), replaces: [P(3)] },
};
const FULL: Partial<SetConfig> = { libero: { playerId: LIBERO, replaces: [P(3), P(6)] } };

const byPlace = (roles: RoleChoices) =>
  Array.from({ length: 8 }, (_, index) => roles[P(index + 1)] ?? '-');

describe('role wyliczone', () => {
  it('wynikają z ustawienia i systemu gry', () => {
    expect(byPlace(automaticRoles(config(SIMPLIFIED)))).toEqual(
      ['setter', 'receiver', 'middle', 'opposite', 'receiver', 'libero', '-', '-']
    );
    expect(byPlace(automaticRoles(config(FULL)))).toEqual(
      ['setter', 'receiver', 'middle', 'opposite', 'receiver', 'middle', 'libero', '-']
    );
    // Inna rotacja początkowa: rozgrywa osoba w strefie 5.
    const moved = config({ startRotation: 5, libero: { playerId: LIBERO, replaces: [P(1), P(4)] } });
    expect(byPlace(automaticRoles(moved))).toEqual(
      ['middle', 'opposite', 'receiver', 'middle', 'setter', 'receiver', 'libero', '-']
    );
  });

  it('bez libero pyta o środkowych, a bez ustawienia niczego nie zgaduje', () => {
    expect(byPlace(automaticRoles(config()))).toEqual(['setter', '-', '-', 'opposite', '-', '-', '-', '-']);
    expect(possibleMiddles(config())).toEqual([[P(2), P(5)], [P(3), P(6)]]);
    expect(possibleMiddles(config(FULL))).toEqual([]);
    expect(possibleMiddles(config(SIMPLIFIED))).toEqual([]);
    expect(automaticRoles(config({ lineup: null }))).toEqual({});
    expect(automaticRoles(null)).toEqual({});
    // Libero zmienia rozgrywającego i atakującego: środkowych nadal nie znamy.
    const odd = config({ libero: { playerId: LIBERO, replaces: [P(1), P(4)] } });
    expect(byPlace(automaticRoles(odd))).toEqual(['setter', '-', '-', 'opposite', '-', '-', 'libero', '-']);
    expect(possibleMiddles(odd)).toHaveLength(2);
  });

  it('na liście są szóstka, libero i osoby ze zdarzeniami spoza nich', () => {
    const set = receive(receive(receive(serve(newSet(FULL), 1), 8), 8), 7);
    const people = peopleInSet(add(set, 'team', 'other', 'rotation_fault'));
    expect(people.zones.map(({ id }) => id)).toEqual([1, 2, 3, 4, 5, 6].map(P));
    expect(people.liberoId).toBe(LIBERO);
    expect(people.others).toEqual([{ id: P(8), eventCount: 2 }]);
    expect(peopleInSet(newSet(SIMPLIFIED)).liberoId).toBeNull(); // jest w szóstce
  });
});

describe('role wybrane ręcznie', () => {
  it('zapisujemy tylko różnice, a reszta idzie za poprawionym ustawieniem', () => {
    let set = setRoles(newSet(SIMPLIFIED), { [P(1)]: 'setter', [P(8)]: 'receiver', [P(5)]: null });
    expect(set.roles).toEqual({ [P(8)]: 'receiver', [P(5)]: null });
    expect(byPlace(rolesInSet(set))).toEqual(
      ['setter', 'receiver', 'middle', 'opposite', '-', 'libero', '-', 'receiver']
    );
    set = configureSet(set, config({ ...SIMPLIFIED, libero: { playerId: P(5), replaces: [P(2)] } }));
    expect(byPlace(rolesInSet(set))).toEqual(
      ['setter', 'middle', 'receiver', 'opposite', '-', 'receiver', '-', 'receiver']
    );
    // Powrót do wyliczonej roli kasuje ręczny wybór.
    expect(setRoles(set, { [P(5)]: 'libero' }).roles).toEqual({ [P(8)]: 'receiver' });
  });

  it('działają w zakończonym secie i nie zmieniają historii ani cofania', () => {
    const finished = finishSet(serve(newSet(SIMPLIFIED), 1), { us: 25, opponent: 20 });
    const set = setRoles(finished, { [P(8)]: 'middle' });
    expect({ ...set, roles: {} }).toEqual(finished);
    expect(undoLast(set).roles).toEqual({ [P(8)]: 'middle' });
  });
});

describe('statystyki', () => {
  it('suma ról zawsze zgadza się z sumą zawodników, a role są osobno w każdym secie', () => {
    let seed = 3;
    const random = (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    for (let round = 0; round < 40; round += 1) {
      const sets = [SIMPLIFIED, FULL, {}, { lineup: null }].map((changes) => {
        let set = newSet(changes);
        for (let i = 0; i < 25; i += 1) {
          const action = actionTypes[random(actionTypes.length)];
          set = add(set, random(8) + 1, action.id, action.results[random(action.results.length)].id);
        }
        return random(2) ? setRoles(set, { [P(8)]: playerRoles[random(5)].id }) : set;
      });
      const stats = computeStats(sets);
      const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
      const roles = [...stats.roles.values()];
      for (const side of ['us', 'opponent'] as const) {
        expect(sum(roles.map(({ line }) => line.points[side]))).toBe(stats.total.points[side]);
      }
      for (const { id } of actionTypes) {
        expect(sum(roles.map(({ line }) => countAction(line, id)))).toBe(countAction(stats.total, id));
        for (const { line, people } of roles) {
          expect(sum([...people.values()].map((item) => countAction(item, id)))).toBe(countAction(line, id));
        }
      }
    }
    // Ta sama osoba: w jednym secie libero, w drugim środkowy.
    const stats = computeStats([receive(newSet(SIMPLIFIED), 6), serve(newSet(FULL), 6)]);
    expect(countAction(stats.roles.get('libero')!.line, 'reception')).toBe(1);
    expect(countAction(stats.roles.get('middle')!.line, 'serve')).toBe(1);
    expect([...stats.roles.keys()].toSorted()).toEqual(['libero', 'middle']);
  });
});

describe('zapis', () => {
  it('mecz z wersji 9 dostaje pustą listę ról, a reszta zostaje bez zmian', () => {
    const result = readMatch(textV9);
    expect(result).toMatchObject({ kind: 'match', skipped: 0, version: 9 });
    expect(result.kind === 'match' && serializeMatch(result.match)).toBe(currentText.trim());
  });

  it('role przechodzą przez zapis, a nieznana jest pomijana bez utraty seta', () => {
    const set = setRoles(serve(newSet(SIMPLIFIED), 1), { [P(8)]: 'middle', [P(5)]: null });
    const text = serializeMatch(matchOf([set], [1, 2, 3, 4, 5, 6, 8]));
    expect(readMatch(text)).toMatchObject({ skipped: 0, match: { sets: [set] } });
    const broken = readMatch(text.replace('"middle"', '"inna"'));
    expect(broken).toMatchObject({ skipped: 1, match: { sets: [{ config: set.config, roles: { [P(5)]: null } }] } });
  });
});

describe('ekran', () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const saved = () => loadMatch().match!.sets[0];
  const select = (name: RegExp) => screen.getByRole<HTMLSelectElement>('combobox', { name });
  const group = (name: RegExp | string) => within(screen.getByRole('group', { name }));

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function open(set: MatchSet) {
    saveMatch(matchOf([set], [1, 2, 3, 4, 5, 6, 7, 8]));
    renderMatch();
  }

  function finish() {
    fireEvent.change(screen.getByLabelText('My'), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText('Przeciwnik'), { target: { value: '20' } });
    click('Zapisz wynik i zakończ');
  }

  it('przy zakończeniu podpowiada role, zapisuje poprawki i zmiennika', () => {
    open(receive(serve(newSet(SIMPLIFIED), 1), 8));
    click('Zakończ set');
    expect(select(/Rola: Igor T\./).value).toBe('setter');
    expect(select(/Rola: Kuba M\./).value).toBe('opposite');
    const [substitute] = screen.getAllByRole('group').filter((item) => item.textContent!.includes('zdarzenia: 1'));
    fireEvent.click(within(substitute).getByRole('button', { name: 'Środkowy' }));
    fireEvent.change(select(/Rola: Michał P\./), { target: { value: '' } });
    finish();
    expect(saved()).toMatchObject({ status: 'finished', officialScore: { us: 25, opponent: 20 } });
    expect(saved().roles).toEqual({ [P(8)]: 'middle', [P(5)]: null });
  });

  it('pominięcie ról niczego nie blokuje, a anulowanie ich nie zapisuje', () => {
    open(receive(newSet(SIMPLIFIED), 8));
    click('Zakończ set');
    fireEvent.change(select(/Rola: Igor T\./), { target: { value: 'libero' } });
    fireEvent.click(within(screen.getByRole('region', { name: 'Role w tym secie' })).queryByRole('button', { name: 'Libero' })!);
    click('Anuluj');
    expect(saved().roles).toEqual({});
    click('Zakończ set');
    finish();
    expect(saved()).toMatchObject({ status: 'finished', roles: {} });
  });

  it('w systemie pełnym bez libero jedno kliknięcie ustala cztery role', () => {
    open(newSet());
    click('Zakończ set');
    fireEvent.click(group('Kto grał na środku?').getAllByRole('button')[1]);
    finish();
    expect(byPlace(rolesInSet(saved()))).toEqual(
      ['setter', 'receiver', 'middle', 'opposite', 'receiver', 'middle', '-', '-']
    );
  });

  it('role zakończonego seta zmienia się bez otwierania go', () => {
    open(finishSet(receive(newSet(SIMPLIFIED), 8), { us: 25, opponent: 20 }));
    click('Role w secie');
    fireEvent.change(select(/Rola: Igor T\./), { target: { value: 'receiver' } });
    click('Zapisz role');
    expect(saved()).toMatchObject({ status: 'finished', roles: { [P(1)]: 'receiver' } });
    expect(screen.queryByRole('region', { name: 'Role w tym secie' })).toBeNull();
    // Otwarcie seta zamyka formularz ról.
    click('Role w secie');
    click('Otwórz ponownie');
    expect(screen.queryByRole('region', { name: 'Role w tym secie' })).toBeNull();
    expect(saved().roles).toEqual({ [P(1)]: 'receiver' });
  });

  it('bez ustawienia role wybiera się z listy', () => {
    open(receive(newSet({ lineup: null }), 8));
    click('Zakończ set');
    expect(screen.getAllByRole('combobox', { name: /^Rola:/ })).toHaveLength(1);
  });

  it('statystyki pokazują rolę pod nazwiskiem i tabelę według ról', () => {
    const set = add(receive(serve(newSet(SIMPLIFIED), 1, 'error'), 5), 5, 'attack', 'point');
    open(receive(add(set, 'team', 'other', 'rotation_fault'), 8));
    click('Menu');
    click(/Statystyki podstawowe/);
    const table = () => within(screen.getByRole('region', { name: 'Zawodnicy' }));
    const names = () => table().getAllByRole('rowheader').map((item) => item.textContent);
    expect(names()).toEqual(expect.arrayContaining(['#16Igor T.Rozgrywający', '#9Michał P.Przyjmujący', 'Drużyna', 'Razem']));
    click('Role');
    expect(names()).toEqual([
      'RozgrywającyIgor T.', 'PrzyjmującyMichał P.', expect.stringMatching(/^Bez roli/), 'Drużyna', 'Razem',
    ]);
    // „Atak” to też nagłówek kolumny, więc klikamy zakładkę.
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Element' })).getByRole('button', { name: 'Atak' })
    );
    expect(names()).toEqual(['PrzyjmującyMichał P.', 'Razem']);
  });
});
