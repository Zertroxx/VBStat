// @vitest-environment jsdom
// Drużyny z bazy na ekranach oraz pytania wysyłane do Supabase.
import { createClient } from '@supabase/supabase-js';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account, Accounts, AccountState } from '../src/account/accounts';
import App from '../src/app/App';
import { createRemoteTeams, TEAMS_COPY_KEY } from '../src/database/remoteTeams';
import { addMembers, addTeam } from '../src/domain/teamEdits';
import type { StoredTeamData } from '../src/domain/teamSync';
import type { TeamData } from '../src/types';
import { newId } from '../src/utils/ids';
import { fakeRemoteCompetitions } from './fakeRemoteCompetitions';
import { fakeRemoteMatches } from './fakeRemoteMatches';
import { fakeRemoteSharing } from './fakeRemoteSharing';
import { fakeRemoteTeams } from './fakeRemoteTeams';
import { createMemoryStores } from './memoryStores';

const [REDS, OLA] = [newId(), newId()];
const EMPTY: TeamData = { teams: [], players: [], memberships: [] };
const DATA = addMembers(addTeam(EMPTY, REDS, 'Czerwoni'), REDS, [{ playerId: OLA, name: 'Ola', number: 4 }], '2026-12-01');

const account = (isAdmin: boolean, id = 'a'): Account => ({
  id,
  email: `${id}@przyklad.pl`,
  role: { isAdmin, teams: isAdmin ? [] : ['Czerwoni'] },
});

function fakeAccounts(initial: Account | null) {
  let state: AccountState = { account: initial, notice: null };
  const listeners = new Set<() => void>();
  const accounts: Accounts = {
    getState: () => state,
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    signIn: async () => 'ok',
    signOut: () => set(null, 'signedOut'),
    dismissNotice() {},
  };
  function set(next: Account | null, notice: AccountState['notice'] = null) {
    state = { account: next, notice };
    listeners.forEach((onChange) => onChange());
  }
  return { accounts, set };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ekrany', () => {
  const button = (name: string | RegExp) =>
    screen.getByRole('button', { name }) as HTMLButtonElement;
  const click = (name: string | RegExp) => fireEvent.click(button(name));
  const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 5))));

  async function open(initial: TeamData | undefined, user: Account | null, prepare?: (server: ReturnType<typeof fakeRemoteTeams>['server']) => void) {
    const fake = fakeRemoteTeams(initial);
    prepare?.(fake.server);
    const users = fakeAccounts(user);
    const memory = createMemoryStores();
    render(<App stores={memory.stores} accounts={users.accounts} databaseTeams={fake.remote} databaseSharing={fakeRemoteSharing().remote} databaseCompetitions={fakeRemoteCompetitions().remote} createSync={fakeRemoteMatches().createSync} />, { wrapper: StrictMode });
    await settle();
    return { ...fake, ...users, memory };
  }

  async function openTeams() {
    click(/Drużyny i zawodnicy/);
    await settle();
  }

  it('pusta baza prowadzi admina do pierwszej drużyny, a dane z przeglądarki zostają', async () => {
    const { server, memory } = await open(undefined, account(true));
    const local = memory.saved.teams;
    expect(screen.getByText('Dodaj pierwszą drużynę')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('w tym 1 drużyna. Zostają tu bez zmian');
    await openTeams();
    fireEvent.change(screen.getByLabelText('Nazwa nowej drużyny'), { target: { value: ' TEST ' } });
    click('Utwórz');
    await settle();
    expect(screen.getByRole('heading', { name: 'TEST' })).toBeTruthy();
    expect(server.data.teams).toMatchObject([{ name: 'TEST', isArchived: false }]);
    expect(memory.saved.teams).toBe(local);

    click('Menu');
    click('Wyloguj się');
    await settle();
    click(/Drużyny i zawodnicy/);
    expect(screen.getByRole('heading', { name: 'Moja drużyna' })).toBeTruthy();
    expect(screen.queryByText('TEST')).toBeNull();
  });

  it('zmiana zawodnika trafia do bazy, a ekran pokazuje to, co w niej jest', async () => {
    const { server } = await open(DATA, account(true));
    await openTeams();
    click('Edytuj: Ola');
    fireEvent.change(screen.getByLabelText(/^Nazwa, wspólna/), { target: { value: 'Ola K.' } });
    click('Zapisz zmiany');
    expect(button('Zapisz zmiany').disabled).toBe(true); // do odpowiedzi bazy
    await settle();
    expect(screen.getByRole('status').textContent).toContain('Zapisano „Ola K.”');
    expect(server.data.players).toMatchObject([{ id: OLA, name: 'Ola K.' }]);
    expect(server.saves).toBe(1);
  });

  it('odmowa bazy zostawia otwarty formularz z wpisanymi danymi', async () => {
    const { server } = await open(DATA, account(true));
    await openTeams();
    server.problem = { kind: 'failed', text: 'Nie masz uprawnień.' };
    click('Edytuj: Ola');
    const field = () => screen.getByLabelText(/^Nazwa, wspólna/) as HTMLInputElement;
    fireEvent.change(field(), { target: { value: 'X' } });
    click('Zapisz zmiany');
    await settle();
    expect(screen.getByRole('alert').textContent).toBe('Nie masz uprawnień.');
    expect(field().value).toBe('X');
    server.problem = null;
    click('Zapisz zmiany');
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(server.data.players).toMatchObject([{ name: 'X' }]);
  });

  it('bez internetu drużyny widać, ale nie da się ich zmienić, dopóki nie wróci', async () => {
    const { server } = await open(DATA, account(true));
    await openTeams();
    server.isOffline = true;
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(screen.getByRole('alert').textContent).toContain('Brak internetu');
    for (const name of ['＋ Nowa drużyna', 'Zmień nazwę', 'Archiwizuj', 'Usuń', '＋ Dodaj zawodników', 'Edytuj: Ola']) {
      expect(button(name).disabled, name).toBe(true);
    }
    expect(button('Obecni (1)').disabled).toBe(false);
    server.isOffline = false;
    act(() => void window.dispatchEvent(new Event('online')));
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button('Edytuj: Ola').disabled).toBe(false);
  });

  it('uruchomienie bez internetu pokazuje ostatnio pobrane drużyny', async () => {
    const copy: StoredTeamData = { ...DATA, memberships: DATA.memberships.map((m) => ({ ...m, id: newId() })) };
    await open(DATA, account(true), (server) => {
      server.isOffline = true;
      server.copies.set('a', copy);
    });
    expect(screen.getByText('1 drużyna')).toBeTruthy();
    await openTeams();
    expect(screen.getByRole('rowheader', { name: 'Ola' })).toBeTruthy();
    expect(button('Edytuj: Ola').disabled).toBe(true);
  });

  it('bez internetu i bez kopii proponuje ponowną próbę', async () => {
    const { server } = await open(DATA, account(true), (server) => {
      server.isOffline = true;
    });
    expect(screen.getAllByText('Brak połączenia z bazą').length).toBeGreaterThan(0);
    await openTeams();
    server.isOffline = false;
    click('Spróbuj ponownie');
    await settle();
    expect(screen.getByRole('heading', { name: 'Czerwoni' })).toBeTruthy();
  });

  it('statystyk edytuje zawodników, ale nie widzi zarządzania drużynami i usuwania', async () => {
    await open(DATA, account(false));
    await openTeams();
    for (const name of ['＋ Nowa drużyna', 'Zmień nazwę', 'Archiwizuj', 'Usuń']) {
      expect(screen.queryByRole('button', { name }), name).toBeNull();
    }
    expect(button('＋ Dodaj zawodników').disabled).toBe(false);
    click('Edytuj: Ola');
    expect(screen.queryByRole('button', { name: /^Usuń (na stałe|z tej drużyny)$/ })).toBeNull();
    expect(button('Zapisz zmiany')).toBeTruthy();
  });

  it('wylogowanie usuwa kopię, a następna osoba nie widzi cudzych drużyn', async () => {
    const { server, set } = await open(DATA, account(true));
    expect(server.copies.size).toBe(1);
    act(() => set(null, 'signedOut'));
    await settle();
    expect(server.copies.size).toBe(0);
    server.isOffline = true;
    act(() => set(account(false, 'b')));
    await settle();
    expect(screen.getAllByText('Brak połączenia z bazą').length).toBeGreaterThan(0);
  });

});

describe('pytania do Supabase', () => {
  type Handler = (method: string, path: string, body: unknown) => Response;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  function connect(handler: Handler) {
    const requests: { method: string; path: string; body: unknown }[] = [];
    const remote = createRemoteTeams(() =>
      createClient('https://test.supabase.co', 'sb_publishable_test', {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: {
          fetch: async (input, init) => {
            const url = new URL(String(input));
            const path = url.pathname.replace('/rest/v1/', '') + decodeURIComponent(url.search);
            const method = init?.method ?? 'GET';
            const body = init?.body ? JSON.parse(String(init.body)) : null;
            requests.push({ method, path, body });
            return handler(method, path, body);
          },
        },
      })
    );
    return { remote, requests };
  }

  const PERIOD = newId();
  const rows = {
    teams: [{ id: REDS, name: 'Czerwoni', is_archived: false }],
    players: [{ id: OLA, name: 'Ola', is_archived: false }],
    memberships: [
      { id: PERIOD, player_id: OLA, team_id: REDS, number: 4, starts_on: '2026-12-01', ends_on: null },
    ],
  };
  const stored: StoredTeamData = { ...DATA, memberships: [{ ...DATA.memberships[0], id: PERIOD }] };
  const answer: Handler = (_, path) => json(rows[path.split('?')[0] as keyof typeof rows] ?? [{ id: 'x' }]);

  it('odczyt zamienia wiersze bazy na dane aplikacji', async () => {
    expect(await connect(answer).remote.load()).toEqual({ kind: 'ok', data: stored });
  });

  it('odczyt rozróżnia brak internetu i odmowę', async () => {
    const offline = connect(() => {
      throw new TypeError('Failed to fetch');
    });
    expect(await offline.remote.load()).toEqual({ kind: 'offline' });
    expect(await connect(() => json({ code: '42501', message: 'x' }, 403)).remote.load()).toEqual({ kind: 'failed' });
  }, 30_000);

  it('nowa osoba i zmiana okresu wysyłają tylko różnice', async () => {
    const { remote, requests } = connect(answer);
    const IGA = newId();
    const next = addMembers(stored, REDS, [{ playerId: IGA, name: 'Iga', number: 9 }], null);
    const ended = { ...next, memberships: next.memberships.map((m) => (m.playerId === OLA ? { ...m, to: '2026-12-31' } : m)) };
    expect(await remote.save(stored, ended)).toEqual({ kind: 'ok' });
    expect(requests).toEqual([
      {
        method: 'PATCH',
        path: `memberships?id=eq.${PERIOD}&select=id`,
        body: { number: 4, starts_on: '2026-12-01', ends_on: '2026-12-31' },
      },
      {
        method: 'POST',
        path: 'rpc/add_player',
        body: { player_id: IGA, team_id: REDS, name: 'Iga', number: 9, starts_on: null },
      },
    ]);
    requests.length = 0;
    expect(await remote.save(stored, stored)).toEqual({ kind: 'ok' });
    expect(requests).toEqual([]);
  });

  it('nowa drużyna nie prosi o odczyt w tym samym pytaniu', async () => {
    const { remote, requests } = connect(() => new Response(null, { status: 201 }));
    const id = newId();
    expect(await remote.save(stored, addTeam(stored, id, 'TEST'))).toEqual({ kind: 'ok' });
    expect(requests).toEqual([
      { method: 'POST', path: 'teams', body: { id, name: 'TEST', is_archived: false } },
    ]);
  });

  it.each<[string, () => Response, RegExp]>([
    ['pominięty wiersz', () => json([]), /Nie masz uprawnień/],
    ['odmowa', () => json({ code: '42501', message: 'x' }, 403), /Nie masz uprawnień/],
    ['mecz w bazie', () => json({ code: '23503', message: 'x' }, 409), /w bazie jest mecz/],
    ['nakładające się okresy', () => json({ code: '23P01', message: 'x' }, 409), /by się nałożyły/],
    ['inny błąd', () => json({ code: 'XX000', message: 'x' }, 400), /nie przyjęła zmian/],
  ])('powód niezapisania: %s', async (_, response, text) => {
    const { remote } = connect(response);
    const renamed = { ...stored, teams: [{ ...stored.teams[0], name: 'X' }] };
    const result = await remote.save(stored, renamed);
    expect(result).toMatchObject({ kind: 'failed', text: expect.stringMatching(text) });
    expect(result).not.toMatchObject({ text: expect.stringContaining('Część zmian') });
  });

  it('przerwany zapis uprzedza, że część zmian już jest w bazie', async () => {
    let sent = 0;
    const { remote } = connect(() => {
      sent += 1;
      if (sent > 1) throw new TypeError('Failed to fetch');
      return json([{ id: 'x' }]);
    });
    const next = { ...stored, teams: [{ ...stored.teams[0], name: 'X' }], players: [{ ...stored.players[0], name: 'Y' }] };
    expect(await remote.save(stored, next)).toMatchObject({
      kind: 'offline',
      text: expect.stringContaining('Część zmian jest już zapisana'),
    });
  });

  it('kopia należy do jednej osoby, a uszkodzona jest pomijana', () => {
    const { remote } = connect(answer);
    remote.saveCopy('a', stored);
    expect(remote.readCopy('a')).toEqual(stored);
    expect(remote.readCopy('b')).toBeNull();
    localStorage.setItem(TEAMS_COPY_KEY, '{"userId":"a","data":{}}');
    expect(remote.readCopy('a')).toBeNull();
    remote.forgetCopy();
    expect(localStorage.getItem(TEAMS_COPY_KEY)).toBeNull();
  });
});

describe('aplikacja bez logowania', () => {
  it('nie pyta bazy o drużyny', async () => {
    const { remote } = fakeRemoteTeams(DATA);
    const load = vi.spyOn(remote, 'load');
    render(<App stores={createMemoryStores().stores} accounts={fakeAccounts(null).accounts} databaseTeams={remote} databaseCompetitions={fakeRemoteCompetitions().remote} />);
    fireEvent.click(screen.getByRole('button', { name: /Drużyny i zawodnicy/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Moja drużyna' })).toBeTruthy());
    expect(load).not.toHaveBeenCalled();
  });
});
