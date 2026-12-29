// @vitest-environment jsdom
// Statystyki bieżącego meczu (docs/ZADANIA.md, etap 8C).
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actionTypes } from '../src/data/mockData';
import { computeStats, countAction } from '../src/domain/matchStats';
import { replaySet } from '../src/domain/replay';
import { addEvent, correctRotation, correctScore, finishSet } from '../src/domain/setOperations';
import { readMatch } from '../src/storage/matchFormat';
import { loadMatch, saveMatch, STORAGE_KEY } from '../src/storage/matchStorage';
import type { MatchSet } from '../src/types';
import matchText from './fixtures/match-v8.json?raw';
import { add, matchOf, newSet, opponent, P, receive, renderMatch, serve } from './helpers';

// Set policzony ręcznie. Zaczynamy zagrywką w P1, wynik z historii 4:4.
function countedSet(): MatchSet {
  let set = newSet();
  set = serve(set, 1, 'ace'); // 1:0, P1
  set = opponent(serve(set, 1), 'opponent_point'); // 1:1, P1
  set = add(receive(set), 2, 'setting', 'situational');
  set = addEvent(set, {
    kind: 'event',
    video: null,
    playerId: P(4),
    actionId: 'attack',
    resultId: 'point',
    attackTypeId: null, // automatycznie sytuacyjny
  }); // 2:1, P1
  set = serve(set, 2, 'error'); // 2:2, zagrywa kolejny zawodnik, więc P6
  set = add(receive(set, 5, 'perfect'), 4, 'attack', 'blocked'); // 2:3
  set = add(set, 'team', 'other', 'rotation_fault'); // 2:4
  set = opponent(set, 'opponent_error'); // 3:4
  return correctScore(set, 'us', 1); // 4:4, korekta ręczna
}

describe('liczenie', () => {
  it('zgadza się z setem policzonym ręcznie', () => {
    const stats = computeStats([countedSet()]);
    const line = (id: Parameters<typeof stats.lines.get>[0]) => stats.lines.get(id)!;
    expect([...stats.lines.keys()].toSorted()).toEqual([P(1), P(2), P(4), P(5), 'team'].toSorted());
    expect(line(P(1)).results.serve).toEqual({ ace: 1, in_play: 1, error: 0 });
    expect(line(P(1)).points).toEqual({ us: 1, opponent: 0 });
    expect(line(P(2)).points).toEqual({ us: 0, opponent: 1 });
    expect(line(P(4)).results.attack).toEqual({ point: 1, defended: 0, blocked: 1, error: 0 });
    expect(line(P(4)).attackTypes).toEqual({ after_set: 1, situational: 1 });
    expect(line(P(5)).results.reception).toMatchObject({ perfect: 1, positive: 1 });
    expect(line('team').points).toEqual({ us: 0, opponent: 1 });
    expect(stats.total.points).toEqual({ us: 2, opponent: 3 });
    expect(stats.opponent).toEqual({ us: 1, opponent: 1 });
    expect(stats.corrections).toEqual({ us: 1, opponent: 0 });
    expect(stats.score).toEqual({ us: 4, opponent: 4 });
    const points = Object.fromEntries(stats.rotations.map((item) => [item.rotation, item.points]));
    expect(points[1]).toEqual({ us: 2, opponent: 1 });
    expect(points[6]).toEqual({ us: 1, opponent: 3 });
  });

  it('korekta w dół też jest osobno, a wynik się zgadza', () => {
    const stats = computeStats([correctScore(serve(newSet(), 1, 'ace'), 'us', -1)]);
    expect([stats.total.points.us, stats.corrections.us, stats.score.us]).toEqual([1, -1, 0]);
  });

  it('korekta rotacji przenosi punkt do poprawionej rotacji', () => {
    const set = correctRotation(serve(newSet(), 1, 'ace'), () => 4);
    const points = computeStats([set]).rotations.filter((item) => item.points.us > 0);
    expect(points.map(({ rotation }) => rotation)).toEqual([4]);
  });

  it('sumy zawsze zgadzają się z wynikiem i liczbą zdarzeń', () => {
    let seed = 1;
    const random = (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    for (let round = 0; round < 60; round += 1) {
      const sets = [0, 1].map((index) => {
        let set = index && round % 3 === 0 ? { ...newSet(), config: null } : newSet();
        for (let i = 0; i < 40; i += 1) {
          const kind = random(9);
          if (kind === 0) {
            set = opponent(set, random(2) ? 'opponent_point' : 'opponent_error');
          } else if (kind === 1 && set.config) {
            set = correctScore(set, random(2) ? 'us' : 'opponent', 1);
          } else {
            const action = actionTypes[random(actionTypes.length)];
            set = add(set, random(8) + 1, action.id, action.results[random(action.results.length)].id);
          }
        }
        return set;
      });
      const stats = computeStats(sets);
      const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
      const events = sets.flatMap(({ timeline }) => timeline).filter(({ kind }) => kind === 'event');
      const lines = [...stats.lines.values()];
      expect(sum(actionTypes.map(({ id }) => countAction(stats.total, id)))).toBe(events.length);
      for (const { id } of actionTypes) {
        expect(sum(lines.map((line) => countAction(line, id)))).toBe(countAction(stats.total, id));
      }
      expect(sum(Object.values(stats.total.attackTypes))).toBe(countAction(stats.total, 'attack'));
      for (const side of ['us', 'opponent'] as const) {
        const automatic = sum(sets.map((set) => replaySet(set).automaticScore[side]));
        expect(sum(lines.map((line) => line.points[side]))).toBe(stats.total.points[side]);
        expect(stats.total.points[side] + stats.opponent[side]).toBe(automatic);
        expect(sum(stats.rotations.map(({ points }) => points[side]))).toBe(automatic);
        expect(automatic + stats.corrections[side]).toBe(stats.score[side]);
      }
    }
  });

  it('cały mecz to suma setów, a brak zdarzeń daje zera', () => {
    const result = readMatch(matchText);
    const { sets } = result.kind === 'match' ? result.match : { sets: [] };
    const parts = sets.map((set) => computeStats([set]));
    const all = computeStats(sets);
    expect(all.total.points.us).toBe(parts[0].total.points.us + parts[1].total.points.us);
    expect(countAction(all.total, 'serve')).toBe(
      countAction(parts[0].total, 'serve') + countAction(parts[1].total, 'serve')
    );
    const empty = computeStats([newSet()]);
    expect([empty.lines.size, empty.score]).toEqual([0, { us: 0, opponent: 0 }]);
  });
});

describe('ekran', () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const region = (name: string) => within(screen.getByRole('region', { name }));
  // Przyciski zakładek mają te same napisy co część nagłówków tabeli.
  const tab = (name: string) =>
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Element' })).getByRole('button', { name })
    );
  const names = (area: string) =>
    region(area)
      .getAllByRole('rowheader')
      .map((cell) => cell.textContent);
  const sort = (area: string, name: string) =>
    fireEvent.click(region(area).getByRole('button', { name }));
  const row = (area: string, name: RegExp | string) =>
    [...region(area).getByRole('rowheader', { name }).closest('tr')!.querySelectorAll('td')].map(
      (cell) => cell.textContent
    );

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function openStats(sets: MatchSet[]) {
    saveMatch(matchOf(sets, [1, 2, 3, 4, 5, 6]));
    renderMatch();
    click('Menu');
    click(/Statystyki podstawowe/);
  }

  it('pokazuje podsumowanie, rotacje i pochodzenie wyniku, a meczu nie zmienia', () => {
    openStats([countedSet()]);
    const before = localStorage.getItem(STORAGE_KEY);
    expect(window.location.hash).toBe('#statystyki');
    // Zdobyte, stracone, ratio, zagrywka, przyjęcie, rozegranie, atak, ataki punktowe,
    // obrona, blok, inne.
    expect(row('Zawodnicy', /Kuba M\./)).toEqual(['1', '1', '0', '–', '–', '–', '2', '1', '–', '–', '–']);
    expect(row('Zawodnicy', 'Drużyna')).toEqual(['–', '1', '−1', '–', '–', '–', '–', '–', '–', '–', '1']);
    expect(row('Zawodnicy', 'Razem')).toEqual(['2', '3', '−1', '3', '2', '1', '2', '1', '–', '–', '1']);
    expect(row('Punkty w rotacjach', 'P1')).toEqual(['2', '1']);
    expect(row('Punkty w rotacjach', 'P6')).toEqual(['1', '3']);
    const source = screen.getByRole('region', { name: 'Skąd się wziął wynik' }).textContent;
    expect(source).toContain('4 zdobyte = 2 nasze akcje + 1 błędy przeciwnika + 1 korekty ręczne');
    expect(source).toContain('4 stracone = 3 nasze błędy i bloki + 1 punkty przeciwnika');
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
  });

  it('wybiera set i element, a wybór zostaje po powrocie', () => {
    const second = { ...serve(newSet(), 3, 'ace'), number: 2 };
    openStats([finishSet(countedSet(), { us: 25, opponent: 20 }), second]);
    // Wynik rzeczywisty różni się od historii, więc ekran o tym mówi.
    expect(screen.getByText(/Według wpisanych wyników setów: 26:20/)).toBeTruthy();
    click('Set 2 · 1:0');
    tab('Zagrywka');
    expect(region('Zawodnicy').getAllByRole('rowheader')).toHaveLength(2);
    expect(row('Zawodnicy', /Paweł W\./)).toEqual(['1', '1', '–', '–']);
    click('Menu');
    click(/Statystyki podstawowe/);
    expect(row('Zawodnicy', /Paweł W\./)).toEqual(['1', '1', '–', '–']);
    tab('Atak');
    expect(screen.getByText('Nie ma jeszcze takich zdarzeń.')).toBeTruthy();
  });

  it('sortuje po kolumnie: malejąco, rosnąco i z powrotem, a sumy zostają na dole', () => {
    openStats([countedSet()]);
    const usual = names('Zawodnicy');
    const lost = () => names('Zawodnicy').map((name) => Number(row('Zawodnicy', name!)[1]) || 0);
    const header = () => region('Zawodnicy').getByRole('columnheader', { name: 'Stracone' });

    sort('Zawodnicy', 'Stracone');
    expect(header().getAttribute('aria-sort')).toBe('descending');
    const players = () => lost().slice(0, -2); // bez „Drużyny” i „Razem”
    expect(players()).toEqual(players().toSorted((a, b) => b - a));
    expect(names('Zawodnicy').slice(-2)).toEqual(['Drużyna', 'Razem']);

    sort('Zawodnicy', 'Stracone');
    expect(header().getAttribute('aria-sort')).toBe('ascending');
    expect(players()).toEqual(players().toSorted((a, b) => a - b));
    expect(names('Zawodnicy').slice(-2)).toEqual(['Drużyna', 'Razem']);

    sort('Zawodnicy', 'Stracone');
    expect(header().getAttribute('aria-sort')).toBeNull();
    expect(names('Zawodnicy')).toEqual(usual);

    sort('Zawodnicy', 'Stracone');
    sort('Zawodnicy', 'Zawodnik');
    expect(names('Zawodnicy')).toEqual(usual);
  });

  it('sortuje w zakładkach elementów, a zmiana zakładki wraca do zwykłej kolejności', () => {
    let set = serve(newSet(), 1, 'ace');
    set = serve(serve(set, 2), 1); // #16 ma więcej zagrywek niż stojący przed nim #7
    openStats([set]);
    tab('Zagrywka');
    const usual = names('Zawodnicy');
    sort('Zawodnicy', 'Razem');
    expect(names('Zawodnicy')).toEqual([usual[1], usual[0], 'Razem']);
    tab('Podsumowanie');
    tab('Zagrywka');
    expect(names('Zawodnicy')).toEqual(usual);
  });

  it('sortuje tabelę rotacji', () => {
    openStats([countedSet()]);
    const usual = names('Punkty w rotacjach');
    sort('Punkty w rotacjach', 'Stracone');
    expect(names('Punkty w rotacjach').slice(0, 2)).toEqual(['P6', 'P1']);
    expect(names('Punkty w rotacjach').at(-1)).toBe('Razem');
    sort('Punkty w rotacjach', 'Rotacja');
    expect(names('Punkty w rotacjach')).toEqual(usual);
  });

  it('po dodaniu zdarzenia pokazuje nowe liczby', () => {
    openStats([newSet({ lineup: null })]);
    expect(screen.getByText('Nie ma jeszcze takich zdarzeń.')).toBeTruthy();
    click('Menu');
    click('Wróć do meczu');
    click(/Igor T\./);
    click('Zagrywka');
    click('As');
    click('Zarejestruj akcję');
    click('Menu');
    click(/Statystyki podstawowe/);
    expect(row('Zawodnicy', /Igor T\./).slice(0, 4)).toEqual(['1', '–', '+1', '1']);
    expect(loadMatch().match!.sets[0].timeline).toHaveLength(1);
  });
});
