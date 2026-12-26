// @vitest-environment jsdom
// Rozkład wystaw: liczenie, zgodność z „Atakiem” i przejście do filmu (KONCEPCJA, 11.1).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/app/App';
import { computeAdvancedStats } from '../src/domain/advancedStats';
import type { AdvancedLine } from '../src/domain/advancedStats';
import { filmSets, findEvents } from '../src/domain/filmFilter';
import { settingTargets } from '../src/domain/settingSpread';
import type { SettingFilter, SettingSituation } from '../src/domain/settingSpread';
import { allAttacks, attackKill, countAttacks } from '../src/domain/statFormulas';
import { ROTATIONS } from '../src/domain/rotation';
import { saveMatch } from '../src/storage/matchStorage';
import type { GameEvent, Match, MatchSet } from '../src/types';
import type { Id } from '../src/utils/ids';
import { choiceFilter } from '../src/utils/statView';
import { installFakeYouTube, playerReady } from './fakeYouTube';
import { add, matchOf, newSet, P, receive, serve } from './helpers';

const ANY: SettingFilter = { playerId: null, situation: null, rotation: 'any' };
const tally = (line: AdvancedLine, changes: Partial<SettingFilter> = {}) =>
  countAttacks(settingTargets(line, { ...ANY, ...changes }));

// Zaczynamy zagrywką w P1.
function countedSet(): MatchSet {
  let set = add(serve(newSet(), 1), 5, 'defense', 'after_attack');
  set = add(add(set, 1, 'setting', 'positive'), 4, 'attack', 'point'); // kontratak do 4
  set = add(serve(set, 1), 4, 'attack', 'point'); // bez wystawy
  set = serve(set, 1, 'error');
  set = add(add(receive(set, 5, 'perfect'), 1, 'setting', 'positive'), 3, 'attack', 'blocked'); // dobre do 3
  set = add(add(receive(set, 5, 'negative'), 1, 'setting', 'situational'), 4, 'attack', 'defended'); // złe i sytuacyjna do 4
  set = add(add(set, 5, 'setting', 'negative'), 2, 'attack', 'point'); // wystawia 5, kontratak do 2; przejście
  set = add(serve(set, 2), 1, 'setting', 'error'); // błąd rozegrania w P6
  set = add(receive(set, 5, 'positive'), 1, 'setting', 'positive'); // bez zapisanego ataku
  return set;
}

describe('liczenie', () => {
  const { team, players } = computeAdvancedStats([{ sets: [countedSet()] }]);

  it('wystawa należy do osoby, która zaatakowała zaraz po niej', () => {
    expect(tally(team)).toEqual({ attempts: 4, points: 2, lost: 1 });
    expect(tally(team, { playerId: P(4) })).toEqual({ attempts: 2, points: 1, lost: 0 });
    expect(tally(players.get(P(1))!).attempts).toBe(3);
    expect(tally(players.get(P(5))!, { playerId: P(2) }).attempts).toBe(1);
  });

  it('wystawa sytuacyjna liczy się osobno i w swojej sytuacji', () => {
    const sizes = (['good_reception', 'bad_reception', 'counter', 'unknown', 'situational'] as SettingSituation[])
      .map((situation) => tally(team, { situation }).attempts);
    expect(sizes).toEqual([1, 1, 2, 0, 1]);
  });

  it('wystawy bez ataku i błędy są poza rozkładem', () => {
    const outside = team.settingList.filter(({ target }) => target === null);
    expect(outside.map(({ isError }) => isError)).toEqual([true, false]);
  });

  it('ma rotację ataku, a rotacje razem dają całość', () => {
    expect(tally(team, { rotation: 1 }).attempts).toBe(4);
    const all = [...ROTATIONS, null].reduce((sum, rotation) => sum + tally(team, { rotation }).attempts, 0);
    expect(all).toBe(tally(team).attempts);
  });

  it('ataki po wystawie razem z tymi bez wystawy dają skuteczność z „Ataku”', () => {
    const loose = { attempts: 1, points: 1 }; // jedyny atak bez wystawy
    const after = tally(team);
    expect(attackKill(allAttacks(team))).toEqual({
      count: after.points + loose.points,
      attempts: after.attempts + loose.attempts,
    });
    // Punkty z rozkładu to dokładnie asysty.
    expect(after.points).toBe(team.assists);
    for (const line of players.values()) {
      expect(tally(line).points).toBe(line.assists);
    }
  });

  it('sytuacje mają ten sam podział co ataki', () => {
    // Bez jedynego ataku bez wystawy, który jest kontratakiem.
    expect(tally(team, { situation: 'good_reception' })).toEqual(team.attacks.good_reception);
    expect(tally(team, { situation: 'bad_reception' })).toEqual(team.attacks.bad_reception);
    expect(tally(team, { situation: 'counter' }).attempts).toBe(team.attacks.counter.attempts - 1);
  });
});

const makeMatch = (set: MatchSet): Match => ({
  ...matchOf([set], [1, 2, 3, 4, 5, 6]), id: 'm1' as Id, opponent: 'AZS', date: '2026-12-20',
});
const withFilm = (set: MatchSet): MatchSet => ({
  ...set,
  recordings: [{ id: 'f1', name: 'f1', source: { kind: 'youtube', videoId: 'aaaaaaaaaaa' }, isRemoved: false }],
  timeline: set.timeline.map((entry, index) => ({
    ...(entry as GameEvent), video: { recordingId: 'f1', seconds: 60 + index * 10 },
  })),
});

it('lista na filmie ma tyle wystaw, ile wynosi każda liczba w obu tabelach', () => {
  const match = makeMatch(countedSet());
  const sets = filmSets([match]);
  const stats = computeAdvancedStats([match]);
  let checked = 0;
  for (const [setter, line] of [[null, stats.team] as const, ...stats.players]) {
    for (const playerId of [P(2), P(3), P(4)]) {
      for (const situation of [null, 'good_reception', 'bad_reception', 'counter', 'situational'] as const) {
        for (const rotation of ['any', ...ROTATIONS, null] as const) {
          const setting = { playerId, situation, rotation };
          const filter = choiceFilter({ metricId: 'all', playerId: setter, matchId: null, setting }, 'setting')!;
          const found = findEvents(sets, filter);
          expect(found).toHaveLength(tally(line, setting).attempts);
          expect(found.every(({ event }) => event.kind === 'event' && event.actionId === 'setting')).toBe(true);
          checked += found.length;
        }
      }
    }
  }
  expect(checked).toBeGreaterThan(20);
});

describe('na ekranie', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    installFakeYouTube();
  });
  afterEach(cleanup);

  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const spread = () => screen.getByRole('region', { name: 'Rozkład wystaw' });
  const rowsOf = (table: string) =>
    within(screen.getByRole('table', { name: table })).getAllByRole('row').slice(1);
  function open(set: MatchSet) {
    saveMatch(makeMatch(set));
    render(<App allowsLocalWork />);
    click(/Statystyki zaawansowane/);
    click('Rozegranie');
  }

  it('zawodnicy są w wierszach, a wybór sytuacji zmienia obie tabele', () => {
    open(countedSet());
    expect(rowsOf('Do kogo idą piłki')).toHaveLength(4); // trzy osoby i razem
    expect(rowsOf('Rozkład w rotacjach')).toHaveLength(4);
    const heads = within(screen.getByRole('table', { name: 'Rozkład w rotacjach' })).getAllByRole('columnheader');
    expect(heads.map((head) => head.textContent)).toEqual(['Zawodnik', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6']);
    expect(spread().textContent).toContain('Ataki bez zapisanej wystawy: 1, w tym punkty: 1.');
    expect(spread().textContent).toContain('60% (3/5), tyle co w zakładce „Atak”');
    expect(spread().textContent).toContain('błędy rozegrania: 1, wystawy bez zapisanego ataku: 1');
    // Bez nagrania nie ma czego zaznaczać.
    expect(within(spread()).queryByRole('button', { name: /^Zaznacz/ })).toBeNull();
    expect(within(spread()).queryByRole('button', { name: /Bez zapisanego przyjęcia/ })).toBeNull();

    click('Sytuacyjne (1)');
    expect(rowsOf('Do kogo idą piłki')).toHaveLength(2);
    expect(rowsOf('Rozkład w rotacjach')[0].textContent).toContain('100%');
    expect(spread().textContent).not.toContain('Ataki bez zapisanej wystawy');

    click('Atak');
    const kill = screen.getByText('Skuteczność', { selector: '.adv-tiles dt' }).parentElement!;
    expect(kill.textContent).toContain('60%3/5');
  });

  it('w „Zawodniku” są tylko jego wystawy, a bez wystaw nie ma rozkładu', () => {
    open(countedSet());
    click('Zawodnik');
    const pick = (id: Id) =>
      fireEvent.change(screen.getByLabelText('Zawodnik'), { target: { value: id } });
    pick(P(5));
    expect(rowsOf('Do kogo idą piłki')).toHaveLength(2);
    pick(P(3));
    expect(screen.queryByRole('region', { name: 'Rozkład wystaw' })).toBeNull();
  });

  it('zaznaczona liczba otwiera na filmie same te wystawy, a filtr można zdjąć', async () => {
    open(withFilm(countedSet()));
    click('Po złym przyjęciu (1)');
    const [first] = within(spread()).getAllByRole('button', { name: /^Zaznacz: wystawy do/ });
    fireEvent.click(first);
    expect(first.getAttribute('aria-pressed')).toBe('true');
    const bar = screen.getByRole('region', { name: 'Zaznaczona liczba' });
    expect(bar.textContent).toMatch(/Rozegranie, Wystawy: do #\d+ .+, po złym przyjęciu/);
    expect(bar.textContent).toContain('1 akcja');

    click('Zobacz akcje');
    await playerReady();
    const events = () => document.querySelectorAll('.film-event');
    expect(events()).toHaveLength(1);
    click(/^Usuń filtr: do #/);
    expect(events()).toHaveLength(6); // wszystkie wystawy
  });

  it('zmiana sytuacji usuwa zaznaczenie', () => {
    open(withFilm(countedSet()));
    fireEvent.click(within(spread()).getAllByRole('button', { name: /^Zaznacz/ })[0]);
    expect(screen.getByRole('button', { name: 'Zobacz akcje' })).toBeTruthy();
    click(/^Kontratak/);
    expect(screen.queryByRole('button', { name: 'Zobacz akcje' })).toBeNull();
  });
});
