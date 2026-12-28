// @vitest-environment jsdom
// Od liczby w statystykach zaawansowanych do akcji na filmie.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/app/App';
import { computeAdvancedStats } from '../src/domain/advancedStats';
import { filmSets, findEvents } from '../src/domain/filmFilter';
import { saveMatch } from '../src/storage/matchStorage';
import type { GameEvent, Match, MatchSet } from '../src/types';
import type { Id } from '../src/utils/ids';
import { compareColumns, filmCount, sections, summaryCards } from '../src/utils/statSections';
import { choiceFilter } from '../src/utils/statView';
import type { SharedReader } from '../src/viewer/sharedReader';
import TeamStats from '../src/viewer/TeamStats';
import { useState } from 'react';
import { FIRST_VIEW } from '../src/utils/statView';
import { FakePlayer, installFakeYouTube, playerReady } from './fakeYouTube';
import { add, matchOf, newSet, opponent, P, receive, serve } from './helpers';

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string | RegExp) => fireEvent.click(button(name));
const events = () => document.querySelectorAll('.film-event');
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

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

it('lista akcji ma tyle pozycji, ile wynosi każda liczba, którą można zaznaczyć', () => {
  const matches = [
    makeMatch('m1', 'A', '2026-12-13', richSet(), richSet()),
    makeMatch('m2', 'B', '2026-12-20', richSet()),
  ];
  const sets = filmSets(matches);
  let checked = 0;
  for (const [matchId, chosen] of [[null, matches], ['m1' as Id, [matches[0]]]] as const) {
    const stats = computeAdvancedStats([...chosen]);
    for (const [playerId, line] of [[null, stats.team] as const, ...stats.players]) {
      for (const section of sections) {
        const borrowed =
          section.id === 'summary' ? summaryCards.flatMap(({ main, rest }) => [main, ...rest]) : [];
        const shown = [...section.metrics, ...borrowed, ...compareColumns(section)];
        for (const metric of shown.filter(({ film }) => film)) {
          const filter = choiceFilter({ metricId: metric.id, playerId, scopeId: matchId }, section.id)!;
          expect(findEvents(sets, filter), `${section.id}.${metric.id}.${playerId}`).toHaveLength(
            filmCount(metric, line)
          );
          checked += filmCount(metric, line) > 0 ? 1 : 0;
        }
      }
    }
  }
  const { team } = computeAdvancedStats(matches);
  expect([team.breakPoints, team.servesWon, team.assists].every((count) => count > 0)).toBe(true);
  expect(checked).toBeGreaterThan(30);
});

describe('w aplikacji', () => {
  function open(set: MatchSet) {
    saveMatch(makeMatch('m1', 'AZS', '2026-12-20', set));
    render(<App allowsLocalWork />);
    click(/Statystyki zaawansowane/);
  }

  it('kliknięcie liczby tylko ją zaznacza, a film otwiera osobny przycisk', async () => {
    open(withFilm(richSet()));
    click('Zawodnik');
    click('Atak');
    choose('Zawodnik', P(4));
    expect(screen.queryByRole('button', { name: 'Zobacz akcje' })).toBeNull();
    const [tile] = screen.getAllByRole('button', { name: /^Zaznacz: Skuteczność/ });
    fireEvent.click(tile);
    expect(FakePlayer.all).toHaveLength(0);
    expect(tile.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('region', { name: 'Zaznaczona liczba' }).textContent).toContain('1 akcja · AZS');

    click('Zobacz akcje');
    const player = await playerReady();
    expect(player.playerState).not.toBe(1); // nic nie gra bez kliknięcia
    expect(events()).toHaveLength(1);
    expect((screen.getByLabelText('Rodzaj akcji') as HTMLSelectElement).value).toBe('attack');
    expect((screen.getByLabelText('Wynik akcji') as HTMLSelectElement).value).toBe('point');

    click('‹ Wróć do statystyk');
    await waitFor(() => expect(button('Zobacz akcje')).toBeTruthy());
    expect(player.isDestroyed).toBe(true);
    expect(window.location.hash).toBe('#statystyki-zaawansowane');
    click('Odznacz');
    expect(screen.queryByRole('button', { name: 'Zobacz akcje' })).toBeNull();
  });

  it('ponowne kliknięcie i zmiana sekcji usuwają zaznaczenie', () => {
    open(withFilm(richSet()));
    click('Drużyna');
    const pick = () => screen.getAllByRole('button', { name: /^Zaznacz: Zdobyte/ })[0];
    fireEvent.click(pick());
    fireEvent.click(pick());
    expect(screen.queryByRole('button', { name: 'Zobacz akcje' })).toBeNull();
    fireEvent.click(pick());
    click('Zagrywka');
    expect(screen.queryByRole('button', { name: 'Zobacz akcje' })).toBeNull();
  });

  it('różnic nie da się zaznaczyć, a breakpointy tak', () => {
    open(withFilm(richSet()));
    click('Drużyna');
    expect(screen.queryByRole('button', { name: /^Zaznacz: Ratio/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Zaznacz: Breakpoint/ }).length).toBeGreaterThan(0);
    click('Atak');
    expect(screen.queryByRole('button', { name: /^Zaznacz: Efektywność/ })).toBeNull();
  });

  it('kilka wyników naraz zostaje jedną pozycją filtra', () => {
    open(withFilm(richSet()));
    click('Drużyna');
    click('Przyjęcie');
    fireEvent.click(screen.getAllByRole('button', { name: /^Zaznacz: Pozytywne/ })[0]);
    click('Zobacz akcje');
    expect(events()).toHaveLength(3);
    const select = screen.getByLabelText('Wynik akcji') as HTMLSelectElement;
    expect(select.selectedOptions[0].text).toBe('Perfekcyjne + Pozytywne');
  });

  it('bez filmu liczb nie da się zaznaczyć', () => {
    open(richSet());
    expect(screen.queryByRole('button', { name: /^Zaznacz/ })).toBeNull();
  });
});

describe('na stronie dla oglądających', () => {
  const matches = [
    makeMatch('m2', 'Niebiescy', '2026-12-20', withFilm(richSet(), 'bbbbbbbbbbb')),
    makeMatch('m1', 'Zieloni', '2026-12-13', withFilm(richSet()), withFilm(richSet()), richSet()),
  ];
  const items = matches.map(({ id, date, opponent: name }) => ({
    id, date, opponent: name, version: 'v1', sets: [],
  }));
  const reader: SharedReader = {
    readTeam: async () => ({ kind: 'invalid' }),
    readMatch: async (_, { id }) => ({
      kind: 'ok',
      value: { match: matches.find((match) => match.id === id)!, hiddenPlayers: [] },
    }),
  };
  function Page({ showsRecordings }: { showsRecordings: boolean }) {
    const [state, setState] = useState(FIRST_VIEW);
    return (
      <TeamStats
        reader={reader} code="kod" items={items} startMatchIds={null} state={state}
        onChange={setState} showsRecordings={showsRecordings} onReload={() => {}}
      />
    );
  }

  it('łączy akcje z kilku meczów, a ten sam film w dwóch setach wczytuje raz', async () => {
    render(<Page showsRecordings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Porównanie' }));
    click('Zagrywka');
    fireEvent.click(screen.getByRole('button', { name: /^Zaznacz: Asy, cała drużyna/ }));
    expect(screen.getByRole('region', { name: 'Zaznaczona liczba' }).textContent).toContain('4 akcje · z filmem: 3 · mecze: 2');
    click('Zobacz akcje');
    expect(events()).toHaveLength(4);
    expect(screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent)).toContain('13.12 Zieloni · set 21 akcja');

    click('Następna akcja');
    expect((await playerReady()).options.videoId).toBe('bbbbbbbbbbb');
    click('Następna akcja');
    const second = await playerReady();
    expect(second.options.videoId).toBe('aaaaaaaaaaa');
    expect(within(screen.getByRole('region', { name: 'Przebieg seta' })).getByText('13.12 Zieloni · set 1')).toBeTruthy();
    click('Następna akcja');
    expect(second.isDestroyed).toBe(false);
    expect(within(screen.getByRole('region', { name: 'Przebieg seta' })).getByText('13.12 Zieloni · set 2')).toBeTruthy();

    choose('Mecz i set', 'm2');
    expect(events()).toHaveLength(1);
  });

  it('bez zgody na nagrania liczby są zwykłym tekstem', async () => {
    render(<Page showsRecordings={false} />);
    await screen.findByRole('button', { name: 'Porównanie' });
    expect(screen.queryByRole('button', { name: /^Zaznacz/ })).toBeNull();
  });
});
