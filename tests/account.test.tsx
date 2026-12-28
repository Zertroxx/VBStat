// @vitest-environment jsdom
// Logowanie: ekrany na podstawionym koncie, a zapis i sprawdzanie logowania na
// prawdziwej bibliotece Supabase z podstawionym internetem.
import { createClient } from '@supabase/supabase-js';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account, Accounts, AccountState, SignInResult } from '../src/account/accounts';
import { ACCOUNT_KEY, createSupabaseAccounts } from '../src/account/supabaseAccounts';
import App from '../src/app/App';
import { TAB_KEY } from '../src/app/useScreen';
import { SESSION_KEY } from '../src/database/client';
import { fakeRemoteCompetitions } from './fakeRemoteCompetitions';
import { fakeRemoteMatches } from './fakeRemoteMatches';
import { fakeRemoteSharing } from './fakeRemoteSharing';
import { fakeRemoteTeams } from './fakeRemoteTeams';
import { createMemoryStores } from './memoryStores';

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const menu = () => screen.queryByRole('heading', { name: 'Co chcesz zrobić?' });

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Hasło'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Zaloguj się' }));
}

const ADMIN: Account = { id: 'a', email: 'admin@przyklad.pl', role: { isAdmin: true, teams: [] } };

function fakeAccounts(initial: Partial<AccountState> = {}, result: SignInResult = 'ok') {
  let state: AccountState = { account: null, notice: null, ...initial };
  const listeners = new Set<() => void>();
  const change = (next: AccountState) => {
    state = next;
    listeners.forEach((onChange) => onChange());
  };
  const signIn = vi.fn(async () => {
    if (result === 'ok') {
      change({ account: ADMIN, notice: null });
    }
    return result;
  });
  const accounts: Accounts = {
    getState: () => state,
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    signIn,
    signOut: () => change({ account: null, notice: 'signedOut' }),
    dismissNotice: () => change({ ...state, notice: null }),
  };
  return { accounts, signIn, change };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('publiczny adres', () => {
  const open = (accounts: Accounts) =>
    render(
      <App
        allowsLocalWork={false}
        stores={createMemoryStores().stores}
        accounts={accounts}
        databaseTeams={fakeRemoteTeams().remote}
        databaseSharing={fakeRemoteSharing().remote} databaseCompetitions={fakeRemoteCompetitions().remote}
        createSync={fakeRemoteMatches().createSync}
      />
    );

  it('bez logowania jest tylko ekran logowania, a po wylogowaniu wraca', async () => {
    window.history.replaceState(null, '', '/#mecz');
    const { accounts } = fakeAccounts();
    open(accounts);
    expect(screen.getByRole('heading', { name: 'Zaloguj się' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
    expect(document.body.textContent).not.toContain('rejestrować');

    fill('admin@przyklad.pl', 'haslo');
    await waitFor(() => expect(menu()).toBeTruthy());
    click('Wyloguj się');
    await waitFor(() => expect(menu()).toBeNull());
    expect(screen.getByRole('heading', { name: 'Zaloguj się' })).toBeTruthy();
  });

  it('wygaśnięcie logowania nie zabiera ekranu', async () => {
    const { accounts, change } = fakeAccounts({ account: ADMIN });
    open(accounts);
    act(() => change({ account: null, notice: 'expired' }));
    expect(menu()).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Logowanie wygasło');
  });

  it('bez internetu nie obiecuje pracy bez logowania', async () => {
    open(fakeAccounts({}, 'offline').accounts);
    fill('admin@przyklad.pl', 'haslo');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nie udało się połączyć z bazą. Sprawdź internet i spróbuj ponownie.'
    );
  });
});

describe('ekrany', () => {
  const open = (accounts: Accounts) =>
    render(
      <App
        stores={createMemoryStores().stores}
        accounts={accounts}
        databaseTeams={fakeRemoteTeams().remote}
        databaseSharing={fakeRemoteSharing().remote} databaseCompetitions={fakeRemoteCompetitions().remote}
        createSync={fakeRemoteMatches().createSync}
      />
    );

  it('logowanie prowadzi do menu z adresem i rolą, a wylogowanie zostawia mecz', async () => {
    const { accounts, signIn } = fakeAccounts();
    open(accounts);
    expect(screen.getByText('Dane są tylko w tej przeglądarce')).toBeTruthy();
    click('Zaloguj się');
    expect(window.location.hash).toBe('#logowanie');
    fill('  admin@przyklad.pl ', ' tajne ');
    await waitFor(() => expect(menu()).toBeTruthy());
    expect(signIn).toHaveBeenCalledWith('admin@przyklad.pl', ' tajne ');
    expect(screen.getByText('admin@przyklad.pl')).toBeTruthy();
    expect(screen.getByText('Admin')).toBeTruthy();
    expect(screen.getByText('Dane z bazy')).toBeTruthy();

    click('Wyloguj się');
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Wylogowano'));
    click('Wróć do meczu');
    click('Menu');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText(/Bieżący mecz: Moja drużyna, set 1/)).toBeTruthy();
  });

  it.each<[SignInResult, string]>([
    ['wrong', 'Nieprawidłowy e-mail lub hasło.'],
    ['offline', 'Nie udało się połączyć z bazą.'],
    ['failed', 'Nie udało się zalogować.'],
  ])('problem „%s” zostawia formularz z wpisanym adresem', async (result, text) => {
    open(fakeAccounts({}, result).accounts);
    click('Zaloguj się');
    fill('a@b.pl', 'x');
    expect((await screen.findByRole('alert')).textContent).toContain(text);
    expect((screen.getByLabelText('E-mail') as HTMLInputElement).value).toBe('a@b.pl');
  });

  it('puste pola nie wysyłają niczego', () => {
    const { accounts, signIn } = fakeAccounts();
    open(accounts);
    click('Zaloguj się');
    fill('', '');
    expect(screen.getByRole('alert').textContent).toBe('Podaj e-mail i hasło.');
    expect(signIn).not.toHaveBeenCalled();
  });

  it('hasło można pokazać i ukryć', () => {
    open(fakeAccounts().accounts);
    click('Zaloguj się');
    const field = screen.getByLabelText('Hasło') as HTMLInputElement;
    expect(field.type).toBe('password');
    click('Pokaż hasło');
    expect(field.type).toBe('text');
    click('Ukryj hasło');
    expect(field.type).toBe('password');
  });

  it.each<[string, Account['role'], string | null]>([
    ['Statystyk: Czerwoni, Niebiescy', { isAdmin: false, teams: ['Czerwoni', 'Niebiescy'] }, null],
    ['Bez drużyny', { isAdmin: false, teams: [] }, 'nie ma jeszcze przypisanej drużyny'],
  ])('rola: %s', (role, value, notice) => {
    open(fakeAccounts({ account: { ...ADMIN, role: value } }).accounts);
    expect(screen.getByText(role)).toBeTruthy();
    expect(screen.queryByRole('status')?.textContent ?? '').toContain(notice ?? '');
  });

  it('odświeżenie ekranu logowania po zalogowaniu pokazuje menu', () => {
    sessionStorage.setItem(TAB_KEY, '1');
    window.history.replaceState(null, '', '/#logowanie');
    open(fakeAccounts({ account: ADMIN }).accounts);
    expect(menu()).toBeTruthy();
  });
});

describe('Supabase', () => {
  // Biblioteka przekazuje logowanie między kartami. Tu „kartami” byłyby poprzednie
  // testy, więc poza ostatnim testem kanał jest wyłączony.
  beforeEach(() => vi.stubGlobal('BroadcastChannel', undefined));
  afterEach(() => vi.unstubAllGlobals());

  const USER = { id: '00000000-0000-4000-8000-000000000001', email: 'ola@przyklad.pl', aud: 'authenticated' };
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  // Token ma poprawny kształt, ale nie jest prawdziwy.
  function session(expiresIn = 3600) {
    const expires_at = Math.floor(Date.now() / 1000) + expiresIn;
    const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');
    const access_token = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: USER.id, exp: expires_at })}.AAAA`;
    return { access_token, refresh_token: 'r1', token_type: 'bearer', expires_in: expiresIn, expires_at, user: USER };
  }

  const server = {
    token: () => json(session()),
    accounts: () => json([{ is_admin: false }]),
    teams: () => json([{ teams: { name: 'Żubry' } }, { teams: { name: 'Czerwoni' } }]),
  };

  function start(answers: Partial<typeof server> = {}) {
    const api = { ...server, ...answers };
    const requests: string[] = [];
    const accounts = createSupabaseAccounts(() =>
      createClient('https://test.supabase.co', 'sb_publishable_test', {
        auth: { detectSessionInUrl: false, autoRefreshToken: false, storageKey: SESSION_KEY },
        global: {
          fetch: async (input) => {
            const { pathname } = new URL(String(input instanceof Request ? input.url : input));
            requests.push(pathname);
            if (pathname.endsWith('/token')) return api.token();
            if (pathname.endsWith('/accounts')) return api.accounts();
            if (pathname.endsWith('/team_statisticians')) return api.teams();
            return new Response(null, { status: 204 });
          },
        },
      })
    );
    accounts.subscribe(() => {});
    return { accounts, requests };
  }

  const noInternet = (): Response => {
    throw new TypeError('Failed to fetch');
  };
  const known = { id: USER.id, email: USER.email, role: { isAdmin: false, teams: ['Czerwoni'] } };

  function remember(expiresIn: number) {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(known));
    localStorage.setItem(SESSION_KEY, JSON.stringify(session(expiresIn)));
  }

  it('bez zapamiętanego logowania o nic nie pyta', async () => {
    const { accounts, requests } = start();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(requests).toEqual([]);
    expect(accounts.getState()).toEqual({ account: null, notice: null });
  });

  it('loguje i sprawdza rolę, a po ponownym uruchomieniu nadal pamięta', async () => {
    const { accounts } = start();
    expect(await accounts.signIn(USER.email, 'x')).toBe('ok');
    expect(accounts.getState().account?.email).toBe(USER.email);
    await waitFor(() =>
      expect(accounts.getState().account?.role).toEqual({ isAdmin: false, teams: ['Czerwoni', 'Żubry'] })
    );
    expect(localStorage.getItem(ACCOUNT_KEY)).not.toContain('x"');
    const again = start({ accounts: () => json([{ is_admin: true }]), teams: () => json([]) });
    expect(again.accounts.getState().account?.email).toBe(USER.email);
    await waitFor(() => expect(again.accounts.getState().account?.role?.isAdmin).toBe(true));
  });

  it('rozróżnia złe hasło, brak internetu i inne błędy', async () => {
    const wrong = start({ token: () => json({ code: 400, error_code: 'invalid_credentials', msg: 'x' }, 400) });
    expect(await wrong.accounts.signIn('a', 'b')).toBe('wrong');
    expect(await start({ token: noInternet }).accounts.signIn('a', 'b')).toBe('offline');
    const busy = start({ token: () => json({ code: 429, error_code: 'over_request_rate_limit', msg: 'x' }, 429) });
    expect(await busy.accounts.signIn('a', 'b')).toBe('failed');
  });

  it('błąd przy sprawdzaniu roli nie wylogowuje', async () => {
    const { accounts, requests } = start({ accounts: () => json({ message: 'x' }, 400) });
    await accounts.signIn(USER.email, 'x');
    await waitFor(() => expect(requests.some((path) => path.endsWith('/accounts'))).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(accounts.getState().account).toEqual({ id: USER.id, email: USER.email, role: null });
  });

  it('odrzucone przedłużenie to wygaśnięcie', async () => {
    remember(-60);
    const { accounts } = start({
      token: () => json({ code: 400, error_code: 'refresh_token_not_found', msg: 'x' }, 400),
    });
    await waitFor(() => expect(accounts.getState()).toEqual({ account: null, notice: 'expired' }));
    expect(localStorage.getItem(ACCOUNT_KEY)).toBeNull();
  });

  it('konto bez zapisanego logowania też wygasło', async () => {
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(known));
    const { accounts } = start();
    await waitFor(() => expect(accounts.getState().notice).toBe('expired'));
  });

  it('wylogowanie usuwa logowanie z przeglądarki i nie wraca samo', async () => {
    const { accounts } = start();
    await accounts.signIn(USER.email, 'x');
    accounts.signOut();
    expect(accounts.getState()).toEqual({ account: null, notice: 'signedOut' });
    await waitFor(() => expect(localStorage.getItem(SESSION_KEY)).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(accounts.getState()).toEqual({ account: null, notice: 'signedOut' });
    expect(await accounts.signIn(USER.email, 'x')).toBe('ok');
    expect(accounts.getState().account?.email).toBe(USER.email);
  });

  it('bez internetu zapamiętane konto zostaje, nawet gdy trzeba je przedłużyć', async () => {
    remember(-60);
    const { accounts, requests } = start({ token: noInternet });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(accounts.getState()).toEqual({ account: known, notice: null });
    accounts.signOut();
    expect(accounts.getState()).toEqual({ account: null, notice: 'signedOut' });
    await waitFor(() => expect(localStorage.getItem(SESSION_KEY)).toBeNull());
  });

  it('logowanie i wylogowanie w jednej karcie działa też w drugiej', async () => {
    vi.unstubAllGlobals();
    const [first, second] = [start().accounts, start().accounts];
    await first.signIn(USER.email, 'x');
    await waitFor(() => expect(second.getState().account?.email).toBe(USER.email));
    first.signOut();
    await waitFor(() =>
      expect(second.getState()).toEqual({ account: null, notice: 'signedOut' })
    );
  });
});
