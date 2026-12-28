// @vitest-environment jsdom
// Rozgrywki meczu: zapis, wybór w „Nowy mecz” i „Dane meczu”, dodawanie nowych.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account, Accounts, AccountState } from '../src/account/accounts';
import App from '../src/app/App';
import { createRemoteMatches } from '../src/database/remoteMatches';
import { addMembers, addTeam } from '../src/domain/teamEdits';
import { readMatch, serializeMatch } from '../src/storage/matchFormat';
import type { Competition, Match, TeamData } from '../src/types';
import { newId } from '../src/utils/ids';
import { fakeRemoteCompetitions } from './fakeRemoteCompetitions';
import { fakeRemoteMatches } from './fakeRemoteMatches';
import { fakeRemoteSharing } from './fakeRemoteSharing';
import { fakeRemoteTeams } from './fakeRemoteTeams';
import { installFakeYouTube } from './fakeYouTube';
import oldText from './fixtures/match-v14.json?raw';
import { matchOf, newSet, renderMatch, serve } from './helpers';
import { createMemoryStores } from './memoryStores';

const [TEAM, OTHER] = [newId(), newId()];
const PLAYERS = [{ playerId: newId(), name: 'Ala', number: 1 }];
const DATA: TeamData = addTeam(
  addMembers(addTeam({ teams: [], players: [], memberships: [] }, TEAM, 'Testowa'), TEAM, PLAYERS, null),
  OTHER,
  'Zapasowa'
);
const competition = (name: string, teamId = TEAM, isFinished = false): Competition => ({
  id: newId(), teamId, name, isFinished,
});
const LEAGUE = competition('Liga AAA');
const ALL = [LEAGUE, competition('Stary turniej', TEAM, true), competition('Cudza liga', OTHER)];
const MATCH: Match = {
  ...matchOf([serve(newSet(), 1)], [1, 2, 3, 4, 5, 6]),
  team: { id: TEAM, name: 'Testowa' },
  date: '2026-12-20',
};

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
const group = () => within(screen.getByRole('group', { name: 'Rozgrywki' }));
const choices = () => group().getAllByRole('button').map((item) => item.textContent);
const chosen = () => group().getByRole('button', { pressed: true }).textContent;
const name = () => screen.getByLabelText('Nazwa nowych rozgrywek');

async function open(prepare: (match: Match) => Match = (match) => match) {
  const matches = fakeRemoteMatches();
  const match = prepare(MATCH);
  matches.server.rows.set(match.id, {
    text: serializeMatch(match), revision: 1, editor: null, updatedAt: new Date().toISOString(),
  });
  const competitions = fakeRemoteCompetitions(ALL);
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
  const saved = (id = match.id) => {
    const result = readMatch(matches.server.rows.get(id)!.text);
    return result.kind === 'match' ? result.match : null;
  };
  return { matches: matches.server, competitions: competitions.server, saved };
}

async function openDetails(prepare?: (match: Match) => Match) {
  const opened = await open(prepare);
  click('Wróć do meczu');
  await settle();
  click('Dane meczu');
  await settle();
  return opened;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  installFakeYouTube();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(async () => {
  cleanup();
  await settle(0);
  vi.restoreAllMocks();
});

describe('zapis meczu', () => {
  it('starszy mecz dostaje puste rozgrywki, a reszta się nie zmienia', () => {
    const result = readMatch(oldText);
    expect(result).toMatchObject({ kind: 'match', skipped: 0, version: 14, match: { competition: null } });
    if (result.kind === 'match') {
      const { competition: added, ...rest } = result.match;
      expect(added).toBeNull();
      expect(rest).toEqual(JSON.parse(oldText).match);
    }
  });

  it('wybrane rozgrywki przechodzą przez zapis, a uszkodzone są pomijane', () => {
    const picked = { id: LEAGUE.id, name: LEAGUE.name };
    expect(readMatch(serializeMatch({ ...MATCH, competition: picked }))).toMatchObject({
      skipped: 0, match: { competition: picked },
    });
    const broken = { ...MATCH, competition: { id: 'x', name: 1 } as unknown as Match['competition'] };
    expect(readMatch(serializeMatch(broken))).toMatchObject({ skipped: 1, match: { competition: null } });
  });
});

describe('nowy mecz', () => {
  it('pokazuje trwające rozgrywki drużyny i zapisuje wybrane', async () => {
    const { matches, saved } = await open();
    click('Nowy mecz');
    await settle();
    expect(choices()).toEqual(['Bez rozgrywek', 'Liga AAA', '+ Nowe']);
    expect(chosen()).toBe('Bez rozgrywek');
    fireEvent.click(group().getByRole('button', { name: 'Liga AAA' }));
    fireEvent.change(screen.getByLabelText(/^Data/), { target: { value: '2027-01-08' } });
    fireEvent.submit(document.querySelector('form.new-match')!);
    await settle();
    await vi.waitFor(() => expect(matches.rows.size).toBe(2), { timeout: 3000 });
    const id = [...matches.rows.keys()].find((key) => key !== MATCH.id)!;
    expect(saved(id)?.competition).toEqual({ id: LEAGUE.id, name: 'Liga AAA' });
  });

  it('zmiana drużyny czyści wybór', async () => {
    await open();
    click('Nowy mecz');
    await settle();
    fireEvent.click(group().getByRole('button', { name: 'Liga AAA' }));
    click('Zapasowa');
    expect(choices()).toEqual(['Bez rozgrywek', 'Cudza liga', '+ Nowe']);
    expect(chosen()).toBe('Bez rozgrywek');
  });

  it('nowe rozgrywki dodaje Enterem, bez rozpoczynania meczu, i od razu wybiera', async () => {
    const { competitions, matches } = await open();
    click('Nowy mecz');
    await settle();
    fireEvent.change(screen.getByLabelText(/^Data/), { target: { value: '2027-01-08' } });
    click('+ Nowe');
    fireEvent.change(name(), { target: { value: '  Turniej XYZ ' } });
    fireEvent.keyDown(name(), { key: 'Enter' });
    await settle();
    expect(chosen()).toBe('Turniej XYZ');
    expect(competitions.data.at(-1)).toMatchObject({ teamId: TEAM, name: 'Turniej XYZ' });
    expect(matches.rows.size).toBe(1);
  });

  it('ta sama nazwa wybiera istniejące, zamiast dodawać drugie', async () => {
    const { competitions } = await open();
    click('Nowy mecz');
    await settle();
    click('+ Nowe');
    fireEvent.change(name(), { target: { value: 'liga aaa' } });
    click('Dodaj');
    await settle();
    expect(chosen()).toBe('Liga AAA');
    expect(competitions.data).toHaveLength(ALL.length);
  });

  it('pokazuje powód, gdy baza nie przyjmie nowych', async () => {
    const { competitions } = await open();
    competitions.problem = { kind: 'failed', text: 'Baza nie przyjęła rozgrywek.' };
    click('Nowy mecz');
    await settle();
    click('+ Nowe');
    fireEvent.change(name(), { target: { value: 'Nowa' } });
    click('Dodaj');
    await settle();
    expect(screen.getByRole('alert').textContent).toBe('Baza nie przyjęła rozgrywek.');
    expect(chosen()).toBe('Bez rozgrywek');
  });
});

describe('dane meczu', () => {
  it('pozwalają przypisać mecz i cofnąć przypisanie', async () => {
    const { saved } = await openDetails();
    fireEvent.click(group().getByRole('button', { name: 'Liga AAA' }));
    click('Zapisz dane');
    await vi.waitFor(() => expect(saved()?.competition?.id).toBe(LEAGUE.id), { timeout: 5000 });
    fireEvent.click(group().getByRole('button', { name: 'Bez rozgrywek' }));
    expect(chosen()).toBe('Bez rozgrywek');
    click('Zapisz dane');
    await vi.waitFor(() => expect(saved()?.competition).toBeNull(), { timeout: 5000 });
  }, 15_000);

  it('zakończone rozgrywki meczu zostają widoczne', async () => {
    const old = ALL[1];
    await openDetails((match) => ({ ...match, competition: { id: old.id, name: old.name } }));
    expect(choices()).toEqual(['Bez rozgrywek', 'Liga AAA', 'Stary turniej', '+ Nowe']);
    expect(chosen()).toBe('Stary turniej');
  });
});

describe('bez logowania', () => {
  it('nie ma wyboru rozgrywek', () => {
    renderMatch();
    click('Dane meczu');
    expect(screen.queryByRole('group', { name: 'Rozgrywki' })).toBeNull();
  });
});

describe('odmowa bazy', () => {
  it('nieznane rozgrywki mają własny opis, a nie ten o zawodnikach', async () => {
    const error = { code: '23503', message: 'violates foreign key constraint "matches_competition"' };
    const remote = createRemoteMatches(
      () => ({ rpc: async () => ({ data: null, error, status: 409 }) }) as never
    );
    expect(await remote.save(serializeMatch(MATCH), newId(), 1)).toMatchObject({
      kind: 'failed', text: expect.stringContaining('Rozgrywek tego meczu nie ma w bazie'),
    });
  });
});
