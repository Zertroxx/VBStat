// @vitest-environment jsdom
// Ekran „Rozgrywki”: lista, zmiany, podsumowanie i filtr na liście meczów.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Account, Accounts, AccountState } from '../src/account/accounts';
import App from '../src/app/App';
import { summarizeCompetition } from '../src/domain/competitionSummary';
import { addMembers, addTeam } from '../src/domain/teamEdits';
import { serializeMatch } from '../src/storage/matchFormat';
import type { Competition, Match, MatchSet, TeamData } from '../src/types';
import { newId } from '../src/utils/ids';
import { fakeRemoteCompetitions } from './fakeRemoteCompetitions';
import { fakeRemoteMatches } from './fakeRemoteMatches';
import { fakeRemoteSharing } from './fakeRemoteSharing';
import { fakeRemoteTeams } from './fakeRemoteTeams';
import { installFakeYouTube } from './fakeYouTube';
import { matchOf, newSet, serve } from './helpers';
import { createMemoryStores } from './memoryStores';

const TEAM = newId();
const PLAYERS = [{ playerId: newId(), name: 'Ala', number: 1 }];
const DATA: TeamData = addMembers(
  addTeam({ teams: [], players: [], memberships: [] }, TEAM, 'Testowa'),
  TEAM,
  PLAYERS,
  null
);
const competition = (name: string, isFinished = false): Competition => ({
  id: newId(), teamId: TEAM, name, isFinished,
});
const [LEAGUE, CUP, OLD] = [competition('Liga AAA'), competition('Puchar'), competition('Stary turniej', true)];

const finishedSet = (us: number, opponent: number): MatchSet => ({
  ...serve(newSet(), 1),
  status: 'finished',
  officialScore: { us, opponent },
});

function matchWith(
  opponent: string,
  league: Competition | null,
  scores: [number, number][],
  isFinished = true
): Match {
  const sets = scores.map(([us, them], index) => ({ ...finishedSet(us, them), number: index + 1 }));
  const match = matchOf(sets, [1, 2, 3, 4, 5, 6]);
  return {
    ...match,
    id: newId(),
    team: { id: TEAM, name: 'Testowa' },
    date: '2026-12-20',
    opponent,
    competition: league && { id: league.id, name: league.name },
    ...(isFinished ? { isFinished: true } : {}),
  };
}

const WON = matchWith('Orły', LEAGUE, [[25, 20], [25, 18], [25, 23]]);
const LOST = matchWith('Sokoły', LEAGUE, [[25, 20], [20, 25], [10, 25], [23, 25]]);
const OPEN = matchWith('Czaple', LEAGUE, [[25, 1]], false);
const FRIENDLY = matchWith('Kanie', null, [[25, 20]]);

const USER: Account = { id: 'a', email: 'a@przyklad.pl', role: { isAdmin: true, teams: [] } };
const STATE: AccountState = { account: USER, notice: null };
const accounts: Accounts = {
  getState: () => STATE,
  subscribe: () => () => {},
  signIn: async () => 'ok',
  signOut: () => {},
  dismissNotice: () => {},
};

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const settle = (time = 40) => act(async () => void (await new Promise((resolve) => setTimeout(resolve, time))));
const list = () => within(screen.getByRole('navigation', { name: 'Lista rozgrywek' }));
const summary = () => within(screen.getByRole('region', { name: 'Podsumowanie rozgrywek' }));
const tile = (label: string) => summary().getByText(label, { selector: 'dt' }).parentElement!.textContent;

async function open(all = [LEAGUE, CUP, OLD], played = [WON, LOST, OPEN, FRIENDLY]) {
  const matches = fakeRemoteMatches();
  played.forEach((match, index) =>
    matches.server.rows.set(match.id, {
      text: serializeMatch(match), revision: 1, editor: null,
      updatedAt: new Date(Date.UTC(2026, 11, 20, 10, index)).toISOString(),
    })
  );
  const competitions = fakeRemoteCompetitions(all);
  render(
    <App
      stores={createMemoryStores().stores}
      accounts={accounts}
      databaseTeams={fakeRemoteTeams(DATA).remote}
      databaseSharing={fakeRemoteSharing().remote}
      databaseCompetitions={competitions.remote}
      createSync={matches.createSync}
    />,
    { wrapper: StrictMode }
  );
  await settle();
  return competitions.server;
}

async function openCompetitions(...args: Parameters<typeof open>) {
  const server = await open(...args);
  click(/^Rozgrywki/);
  await settle(80);
  return server;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  installFakeYouTube();
});
afterEach(async () => {
  cleanup();
  await settle(0);
});

describe('bilans', () => {
  it('liczy tylko zakończone mecze, sety i małe punkty z wyników setów', () => {
    expect(summarizeCompetition([WON, LOST, OPEN])).toEqual({
      finished: 2,
      matches: { won: 1, lost: 1 },
      sets: { won: 4, lost: 3 },
      points: { us: 153, opponent: 156 },
    });
  });
});

describe('ekran „Rozgrywki”', () => {
  it('pokazuje liczbę trwających w menu', async () => {
    await open();
    expect(screen.getByRole('button', { name: /^Rozgrywki/ }).textContent).toContain('Trwające: 2');
  });

  it('pokazuje bilans wybranych rozgrywek i mecze, a mecz w toku nie liczy się do bilansu', async () => {
    await openCompetitions();
    expect(list().getByRole('button', { pressed: true }).textContent).toBe('Liga AAA3 mecze');
    expect(tile('Mecze wygrane : przegrane')).toContain('1:1');
    expect(tile('Mecze wygrane : przegrane')).toContain('zakończone: 2');
    expect(tile('Sety')).toContain('4:3');
    expect(tile('Małe punkty')).toContain('153:156');
    expect(tile('Małe punkty')).toContain('różnica -3');
    expect(tile('Side-out')).toMatch(/\d+%|–/);
    const rows = summary().getAllByRole('row').slice(1).map((row) => row.textContent);
    expect(rows).toHaveLength(3);
    expect(rows.join()).toContain('3:0 wygrana');
    expect(rows.join()).toContain('1:3 porażka');
    expect(rows.join()).toContain('w toku');
    expect(screen.getByRole('region', { name: 'Gra drużyny' })).toBeTruthy();
  });

  it('pokazuje mecze bez rozgrywek i puste rozgrywki', async () => {
    await openCompetitions();
    fireEvent.click(list().getByRole('button', { name: /Bez rozgrywek/ }));
    await settle();
    expect(summary().getByText('Kanie')).toBeTruthy();
    expect(summary().queryByRole('button', { name: 'Zmień nazwę' })).toBeNull();
    fireEvent.click(list().getByRole('button', { name: /Puchar/ }));
    expect(summary().getByText(/Nie ma jeszcze meczów/)).toBeTruthy();
    expect(summary().getByRole('button', { name: /Statystyki zaawansowane/ })).toHaveProperty('disabled', true);
  });

  it('dodaje, zmienia nazwę, kończy i wznawia', async () => {
    const server = await openCompetitions();
    click('+ Dodaj rozgrywki');
    fireEvent.change(screen.getByLabelText('Nazwa nowych rozgrywek'), { target: { value: ' Turniej XYZ ' } });
    click('Dodaj');
    await settle();
    expect(server.data.map(({ name }) => name)).toContain('Turniej XYZ');
    expect(summary().getByRole('heading', { level: 2 }).textContent).toBe('Turniej XYZ');

    click('Zmień nazwę');
    fireEvent.change(screen.getByLabelText('Nowa nazwa rozgrywek'), { target: { value: 'puchar' } });
    expect(screen.getByRole('button', { name: 'Zapisz nazwę' })).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByLabelText('Nowa nazwa rozgrywek'), { target: { value: 'Turniej ABC' } });
    click('Zapisz nazwę');
    await settle();
    expect(server.data.map(({ name }) => name)).toContain('Turniej ABC');

    click('Zakończ rozgrywki');
    await settle();
    expect(server.data.find(({ name }) => name === 'Turniej ABC')?.isFinished).toBe(true);
    expect(list().getByRole('button', { name: /Turniej ABC/ }).textContent).toContain('zakończone');
    click('Wznów rozgrywki');
    await settle();
    expect(server.data.find(({ name }) => name === 'Turniej ABC')?.isFinished).toBe(false);
  });

  it('zakończone są schowane, dopóki się o nie nie poprosi', async () => {
    await openCompetitions();
    expect(list().queryByRole('button', { name: /Stary turniej/ })).toBeNull();
    click('Pokaż zakończone (1)');
    expect(list().getByRole('button', { name: /Stary turniej/ })).toBeTruthy();
  });

  it('błąd bazy pokazuje i niczego nie zmienia', async () => {
    const server = await openCompetitions();
    server.problem = { kind: 'failed', text: 'Baza nie przyjęła zmiany.' };
    click('Zakończ rozgrywki');
    await settle();
    expect(screen.getByRole('alert').textContent).toBe('Baza nie przyjęła zmiany.');
    expect(screen.getByRole('button', { name: 'Zakończ rozgrywki' })).toBeTruthy();
  });

  it('otwiera statystyki zaawansowane z meczów tych rozgrywek', async () => {
    await openCompetitions();
    click(/Statystyki zaawansowane z tych meczów/);
    await settle(80);
    expect(window.location.hash).toBe('#statystyki-zaawansowane');
    expect(screen.getByText(/mecze: 3, sety: 8/)).toBeTruthy();
  });
});

describe('„Przegląd meczów”', () => {
  it('ma kolumnę i filtr rozgrywek', async () => {
    await open();
    click(/^Przegląd meczów/);
    await settle(80);
    const rows = () => screen.getAllByRole('row').slice(1).map((row) => row.textContent);
    expect(screen.getByRole('columnheader', { name: 'Rozgrywki' })).toBeTruthy();
    expect(rows()).toHaveLength(4);
    const filter = () => within(screen.getByRole('group', { name: 'Rozgrywki' }));
    expect(filter().getAllByRole('button').map((item) => item.textContent)).toEqual([
      'Wszystkie rozgrywki', 'Liga AAA', 'Bez rozgrywek',
    ]);
    fireEvent.click(filter().getByRole('button', { name: 'Bez rozgrywek' }));
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toContain('Kanie');
  });

  it('bez meczów z rozgrywkami wygląda jak dawniej', async () => {
    await open([], [FRIENDLY]);
    click(/^Przegląd meczów/);
    await settle(80);
    expect(screen.queryByRole('columnheader', { name: 'Rozgrywki' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Rozgrywki' })).toBeNull();
  });
});
