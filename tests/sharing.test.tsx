// @vitest-environment jsdom
// Udostępnianie: link na ekranie drużyn, przełącznik na liście meczów, ukrywanie
// zawodnika oraz pytania wysyłane do Supabase.
import { createClient } from '@supabase/supabase-js';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account, Accounts, AccountState } from '../src/account/accounts';
import App from '../src/app/App';
import { PUBLIC_ADDRESS } from '../src/database/project';
import { createRemoteSharing } from '../src/database/remoteSharing';
import { addMembers, addTeam } from '../src/domain/teamEdits';
import { serializeMatch } from '../src/storage/matchFormat';
import type { Match, TeamData } from '../src/types';
import { newId } from '../src/utils/ids';
import { fakeRemoteCompetitions } from './fakeRemoteCompetitions';
import { fakeRemoteMatches } from './fakeRemoteMatches';
import { fakeRemoteSharing } from './fakeRemoteSharing';
import { fakeRemoteTeams } from './fakeRemoteTeams';
import { matchOf, newSet, serve } from './helpers';
import { createMemoryStores } from './memoryStores';

const [REDS, BLUES, OLA] = [newId(), newId(), newId()];
const DATA: TeamData = addMembers(
  addTeam(addTeam({ teams: [], players: [], memberships: [] }, REDS, 'Czerwoni'), BLUES, 'Niebiescy'),
  REDS, [{ playerId: OLA, name: 'Ola', number: 4 }], '2026-12-01'
);
const matchWith = (opponent: string, date: string | null): Match => ({
  ...matchOf([serve(newSet(), 1)], [1, 2, 3, 4, 5, 6]),
  id: newId(), team: { id: REDS, name: 'Czerwoni' }, date, opponent,
});
const [NEW, OLD, UNDATED] = [matchWith('Nowi', '2026-12-20'), matchWith('Dawni', '2026-05-24'), matchWith('Bezdatni', null)];

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string | RegExp) => fireEvent.click(button(name));
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
const press = async (name: string | RegExp) => {
  click(name);
  await settle();
};

function forget() {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
}
beforeEach(forget);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function open(isAdmin: boolean, screenName: RegExp, prepare?: (server: ReturnType<typeof fakeRemoteSharing>['server']) => void) {
  const user: Account = { id: 'a', email: 'a@przyklad.pl', role: { isAdmin, teams: isAdmin ? [] : ['Czerwoni'] } };
  const state: AccountState = { account: user, notice: null };
  const accounts: Accounts = {
    getState: () => state, subscribe: () => () => {}, signIn: async () => 'ok', signOut() {}, dismissNotice() {},
  };
  forget();
  const matches = fakeRemoteMatches();
  for (const match of [NEW, OLD, UNDATED]) {
    matches.server.rows.set(match.id, { text: serializeMatch(match), revision: 1, editor: null, updatedAt: '2026-12-21T10:00:00Z' });
  }
  const sharing = fakeRemoteSharing(matches.server);
  prepare?.(sharing.server);
  render(
    <App stores={createMemoryStores().stores} accounts={accounts} databaseTeams={fakeRemoteTeams(DATA).remote}
      databaseSharing={sharing.remote} databaseCompetitions={fakeRemoteCompetitions().remote} createSync={matches.createSync} />,
    { wrapper: StrictMode }
  );
  await settle();
  await press(screenName);
  return sharing.server;
}
const openTeams = (isAdmin = true, prepare?: Parameters<typeof open>[2]) => open(isAdmin, /Drużyny i zawodnicy/, prepare);
const openMatches = (isAdmin = true, prepare?: Parameters<typeof open>[2]) => open(isAdmin, /Przegląd meczów/, prepare);

const link = (changes = {}) => ({
  teamId: REDS, isActive: true, createdAt: '2026-12-28T10:00:00Z', from: null, to: null, showsRecordings: false, code: 'kod', ...changes,
});
const address = () => (screen.getByLabelText('Link do drużyny') as HTMLInputElement).value;
const panel = () => screen.getByRole('region', { name: 'Link dla oglądających' });

describe('link do drużyny', () => {
  it('admin tworzy, kopiuje, wymienia i wyłącza link', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const server = await openTeams();
    await press('Utwórz link');
    expect(address()).toBe(`${PUBLIC_ADDRESS}/ogladaj#kod1`);
    const preview = screen.getByRole('link', { name: 'Zobacz jako oglądający' }) as HTMLAnchorElement;
    expect(preview.href).toBe(`${window.location.origin}/ogladaj#kod1`);
    expect(button(/^Czerwoni/).textContent).toContain('link aktywny');
    expect(button(/^Niebiescy/).textContent).not.toContain('link');

    await press('Kopiuj link');
    expect(writeText).toHaveBeenCalledWith(address());
    expect(screen.getByRole('status').textContent).toBe('Skopiowano link.');

    click('Wymień na nowy link');
    await press('Zostaw obecny');
    expect(address()).toContain('#kod1');
    click('Wymień na nowy link');
    expect(screen.getByRole('alertdialog').textContent).toContain('od razu przestanie działać');
    await press('Wymień link');
    expect(address()).toContain('#kod2');

    click('Wyłącz link');
    await press('Wyłącz link');
    expect(server.links.get(REDS)).toMatchObject({ isActive: false });
    expect(button('Utwórz link')).toBeTruthy();
  });

  it('gdy nie da się skopiować, link zostaje zaznaczony', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    await openTeams(true, (server) => server.links.set(REDS, link()));
    await press('Kopiuj link');
    expect(screen.getByRole('alert').textContent).toContain('Ctrl+C');
    const field = screen.getByLabelText('Link do drużyny') as HTMLInputElement;
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length]);
  });

  it('zakres dat zmienia liczbę widocznych meczów, a odwróconego nie da się zapisać', async () => {
    const server = await openTeams(true, (initial) => {
      initial.links.set(REDS, link());
      [NEW, OLD, UNDATED].forEach(({ id }) => initial.shared.add(id));
    });
    expect(panel().textContent).toContain('3 z 3');
    fireEvent.change(screen.getByLabelText('Mecze od'), { target: { value: '2026-09-01' } });
    fireEvent.change(screen.getByLabelText(/^Mecze do/), { target: { value: '2026-08-01' } });
    expect(button('Zapisz zakres').disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('kończy się przed początkiem');
    fireEvent.change(screen.getByLabelText(/^Mecze do/), { target: { value: '' } });
    await press('Zapisz zakres');
    expect(server.links.get(REDS)).toMatchObject({ from: '2026-09-01', to: null });
    expect(panel().textContent).toContain('1 z 3');
  });

  it('admin włącza i wyłącza nagrania, a wymiana linku tego nie zmienia', async () => {
    const server = await openTeams(true, (initial) => initial.links.set(REDS, link()));
    const box = () => screen.getByRole('checkbox', { name: /Pokazuj nagrania/ }) as HTMLInputElement;
    expect(box().checked).toBe(false);
    fireEvent.click(box());
    await settle();
    expect(box().checked).toBe(true);
    click('Wymień na nowy link');
    await press('Wymień link');
    expect(box().checked).toBe(true);
    fireEvent.click(box());
    await settle();
    expect(server.links.get(REDS)?.showsRecordings).toBe(false);
  });

  it('odmowa bazy pokazuje powód, a brak połączenia zastępuje link opisem', async () => {
    await openTeams(true, (server) => void (server.problem = 'Baza odmówiła.'));
    await press('Utwórz link');
    expect(within(panel()).getByRole('alert').textContent).toBe('Baza odmówiła.');
    cleanup();
    await openTeams(true, (server) => void (server.isOffline = true));
    expect(panel().textContent).toContain('Nie ma połączenia z bazą');
    expect(screen.queryByRole('button', { name: 'Utwórz link' })).toBeNull();
  });

  it('statystyk nie widzi linku', async () => {
    await openTeams(false, (server) => server.links.set(REDS, link()));
    expect(screen.getByRole('heading', { name: 'Czerwoni' })).toBeTruthy();
    expect(screen.queryByText('Link dla oglądających')).toBeNull();
    expect(document.body.textContent).not.toContain('kod');
  });
});

describe('ukrywanie zawodnika', () => {
  it('admin ukrywa i przywraca, bez zamykania formularza', async () => {
    const server = await openTeams();
    click('Edytuj: Ola');
    fireEvent.change(screen.getByLabelText(/^Nazwa, wspólna/), { target: { value: 'Ola K.' } });
    await press('Ukryj');
    expect([...server.hidden]).toEqual([OLA]);
    expect(screen.getByText('Ukryty przed oglądającymi')).toBeTruthy();
    expect(screen.getByText('ukryty przed oglądającymi')).toBeTruthy(); // na liście
    expect((screen.getByLabelText(/^Nazwa, wspólna/) as HTMLInputElement).value).toBe('Ola K.');
    await press('Pokaż');
    expect(server.hidden.size).toBe(0);
  });

  it('statystyk widzi stan, ale go nie zmienia', async () => {
    await openTeams(false, (server) => server.hidden.add(OLA));
    click('Edytuj: Ola');
    expect(screen.getByText(/Zmienia to admin/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pokaż' })).toBeNull();
  });
});

describe('udostępnianie meczów', () => {
  const box = (opponent: string) =>
    screen.getByRole('checkbox', { name: new RegExp(`^Udostępnij: .*${opponent}`) }) as HTMLInputElement;
  const row = (opponent: string) => box(opponent).closest('tr')!.textContent;

  it('statystyk udostępnia mecz i to cofa', async () => {
    const server = await openMatches(false, (initial) => initial.links.set(REDS, link()));
    expect(document.body.textContent).toContain('Mecze: 3, udostępnione: 0');
    fireEvent.click(box('Nowi'));
    await settle();
    expect([...server.shared]).toEqual([NEW.id]);
    expect(box('Nowi').checked).toBe(true);
    expect(row('Nowi')).toContain('Poprawki widoczne po odświeżeniu');
    expect(document.body.textContent).toContain('udostępnione: 1');
    fireEvent.click(box('Nowi'));
    await settle();
    expect(server.shared.size).toBe(0);
  });

  it('mówi, dlaczego udostępnionego meczu nie widać przez link', async () => {
    const share = (server: ReturnType<typeof fakeRemoteSharing>['server']) =>
      [NEW, OLD, UNDATED].forEach(({ id }) => server.shared.add(id));
    await openMatches(true, share);
    expect(row('Nowi')).toContain('drużyna nie ma linku');
    cleanup();
    await openMatches(true, (server) => {
      share(server);
      server.links.set(REDS, link({ from: '2026-09-01' }));
    });
    expect(row('Nowi')).not.toContain('Niewidoczny');
    expect(row('Dawni')).toContain('poza zakresem linku');
    expect(row('Bezdatni')).toContain('brak daty');
  });

  it('po odmowie zaznaczenie wraca do stanu z bazy', async () => {
    await openMatches(true, (server) => void (server.problem = 'Baza odmówiła.'));
    fireEvent.click(box('Nowi'));
    await settle();
    expect(screen.getByRole('alert').textContent).toContain('Baza odmówiła.');
    expect(box('Nowi').checked).toBe(false);
  });
});

describe('pytania do Supabase', () => {
  type Handler = (path: string) => Response;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  function connect(handler: Handler) {
    const requests: { method: string; path: string; body: unknown }[] = [];
    const remote = createRemoteSharing(() =>
      createClient('https://test.supabase.co', 'sb_publishable_test', {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: {
          fetch: async (input, init) => {
            const url = new URL(String(input));
            const path = url.pathname.replace('/rest/v1/', '') + decodeURIComponent(url.search);
            requests.push({ method: init?.method ?? 'GET', path, body: init?.body ? JSON.parse(String(init.body)) : null });
            return handler(path);
          },
        },
      })
    );
    return { remote, requests };
  }

  it('odczyt nie prosi o kod i zamienia wiersze na dane aplikacji', async () => {
    const { remote, requests } = connect((path) =>
      json(
        path.startsWith('team_links')
          ? [{ team_id: REDS, is_active: true, code_created_at: '2026-12-28T10:00:00Z', starts_on: '2026-09-01', ends_on: null, shows_recordings: true }]
          : path.startsWith('matches')
            ? [{ id: NEW.id, team_id: REDS, played_on: '2026-12-20', is_shared: true }]
            : [{ id: OLA }]
      )
    );
    expect(await remote.load()).toEqual({
      kind: 'ok',
      sharing: {
        links: [{ teamId: REDS, isActive: true, createdAt: '2026-12-28T10:00:00Z', from: '2026-09-01', to: null, showsRecordings: true }],
        matches: [{ id: NEW.id, teamId: REDS, date: '2026-12-20', isShared: true }],
        hiddenPlayers: [OLA],
      },
    });
    expect(requests.map(({ path }) => path).toSorted()).toEqual([
      'matches?select=id,team_id,played_on,is_shared',
      'players?select=id&is_hidden=eq.true',
      'team_links?select=team_id,is_active,code_created_at,starts_on,ends_on,shows_recordings',
    ]);
  });

  it('zmiany wysyłają tylko potrzebne kolumny', async () => {
    const { remote, requests } = connect(() => json([{ id: 'x' }]));
    await remote.setShared(NEW.id, true);
    await remote.setHidden(OLA, true);
    await remote.setRange(REDS, '2026-09-01', null);
    await remote.setRecordings(REDS, true);
    await remote.renewLink(REDS);
    await remote.disableLink(REDS);
    expect(requests).toEqual([
      { method: 'PATCH', path: `matches?id=eq.${NEW.id}&select=id`, body: { is_shared: true } },
      { method: 'PATCH', path: `players?id=eq.${OLA}&select=id`, body: { is_hidden: true } },
      { method: 'PATCH', path: `team_links?team_id=eq.${REDS}&select=team_id`, body: { starts_on: '2026-09-01', ends_on: null } },
      { method: 'PATCH', path: `team_links?team_id=eq.${REDS}&select=team_id`, body: { shows_recordings: true } },
      { method: 'POST', path: 'rpc/renew_team_link', body: { team_id: REDS } },
      { method: 'POST', path: 'rpc/disable_team_link', body: { team_id: REDS } },
    ]);
  });

  it.each<[string, Handler, RegExp]>([
    ['pominięty wiersz', () => json([]), /Nie masz uprawnień/],
    ['odmowa', () => json({ code: '42501', message: 'x' }, 403), /Nie masz uprawnień/],
    ['inny błąd', () => json({ code: 'XX000', message: 'x' }, 400), /nie przyjęła/],
    ['brak internetu', () => { throw new TypeError('Failed to fetch'); }, /Brak połączenia/],
  ])('powód niezapisania: %s', async (_, handler, text) => {
    expect(await connect(handler).remote.setShared(NEW.id, true)).toEqual({
      kind: 'problem', text: expect.stringMatching(text),
    });
  });
});
