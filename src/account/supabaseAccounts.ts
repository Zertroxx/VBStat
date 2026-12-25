// Logowanie przez Supabase. Biblioteka sama pamięta logowanie w przeglądarce
// i je przedłuża. Ostatnio znane konto zapisujemy osobno, bo bez internetu nie
// da się go sprawdzić, a brak internetu to nie wylogowanie.
import { createClient, isAuthRetryableFetchError } from '@supabase/supabase-js';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { Account, AccountRole, Accounts, AccountState } from './accounts';
import { SUPABASE_KEY, SUPABASE_URL } from './supabaseProject';

export const ACCOUNT_KEY = 'vbstat:account';
export const SESSION_KEY = 'vbstat:session'; // zapisuje je biblioteka

function readKnownAccount(): Account | null {
  try {
    const saved = JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? 'null') as Account | null;
    return typeof saved?.id === 'string' && typeof saved.email === 'string' ? saved : null;
  } catch {
    return null;
  }
}

function saveKnownAccount(account: Account | null) {
  try {
    if (account) {
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
    } else {
      localStorage.removeItem(ACCOUNT_KEY);
    }
  } catch {
    // Bez pamięci przeglądarki logowanie działa do zamknięcia karty.
  }
}

// null: nie udało się sprawdzić, np. przez brak internetu.
async function loadRole(client: SupabaseClient, userId: string): Promise<AccountRole | null> {
  const [account, teams] = await Promise.all([
    client.from('accounts').select('is_admin').eq('user_id', userId).maybeSingle(),
    client.from('team_statisticians').select('teams(name)').eq('user_id', userId),
  ]);
  if (account.error || teams.error) {
    return null;
  }
  const rows = teams.data as unknown as { teams: { name: string } | null }[];
  return {
    isAdmin: account.data?.is_admin === true,
    teams: rows
      .flatMap((row) => (row.teams ? [row.teams.name] : []))
      .toSorted((a, b) => a.localeCompare(b, 'pl')),
  };
}

export function createSupabaseAccounts(
  connect = () =>
    createClient(SUPABASE_URL, SUPABASE_KEY, {
      // W adresie aplikacja trzyma nazwę ekranu, a nie dane logowania.
      auth: { detectSessionInUrl: false, storageKey: SESSION_KEY },
    })
): Accounts {
  const listeners = new Set<() => void>();
  let state: AccountState = { account: readKnownAccount(), notice: null };
  let client: SupabaseClient | null = null;
  let checkedId: string | null = null; // czyją rolę sprawdzono od uruchomienia
  // Od kliknięcia „Wyloguj się” do potwierdzenia. Spóźnione zgłoszenia biblioteki
  // nie mogą w tym czasie zalogować z powrotem.
  let isSigningOut = false;

  function change(next: AccountState) {
    state = next;
    listeners.forEach((onChange) => onChange());
  }

  function setAccount(account: Account) {
    saveKnownAccount(account);
    change({ account, notice: null });
  }

  function forget(notice: AccountState['notice']) {
    checkedId = null;
    saveKnownAccount(null);
    change({ account: null, notice });
  }

  async function showSession({ user }: Session, isRefresh: boolean) {
    const known = state.account?.id === user.id ? state.account : null;
    if (!known) {
      setAccount({ id: user.id, email: user.email ?? '', role: null });
    }
    // Biblioteka zgłasza logowanie także po każdym powrocie do karty.
    if (checkedId === user.id && !isRefresh) {
      return;
    }
    checkedId = user.id;
    const role = await loadRole(client!, user.id);
    if (state.account?.id !== user.id) {
      return; // w międzyczasie wylogowano albo zmieniono konto
    }
    if (role) {
      setAccount({ ...state.account, email: user.email ?? '', role });
    } else {
      checkedId = null;
    }
  }

  // Na starcie nie ma ważnego logowania: wygasło albo nie ma internetu.
  async function checkMissingSession() {
    const { data, error } = await client!.auth.getSession();
    if (state.account && !data.session && !isAuthRetryableFetchError(error)) {
      forget('expired');
    }
  }

  function start(): SupabaseClient {
    if (client) {
      return client;
    }
    client = connect();
    client.auth.onAuthStateChange((event, session) => {
      // Z wnętrza tego zgłoszenia nie wolno pytać bazy, więc robimy to po nim.
      setTimeout(() => {
        if (session && !isSigningOut) {
          void showSession(session, event === 'TOKEN_REFRESHED');
        } else if (event === 'INITIAL_SESSION') {
          void checkMissingSession();
        } else if (event === 'SIGNED_OUT') {
          isSigningOut = false;
          if (state.account) {
            // Świadome wylogowanie, także w innej karcie, najpierw usuwa znane konto.
            forget(readKnownAccount() ? 'expired' : 'signedOut');
          }
        }
      });
    });
    return client;
  }

  return {
    getState: () => state,

    subscribe(onChange) {
      listeners.add(onChange);
      start();
      return () => listeners.delete(onChange);
    },

    async signIn(email, password) {
      isSigningOut = false;
      const { data, error } = await start().auth.signInWithPassword({ email, password });
      if (error) {
        if (isAuthRetryableFetchError(error)) {
          return 'offline';
        }
        return error.code === 'invalid_credentials' ? 'wrong' : 'failed';
      }
      void showSession(data.session, false);
      return 'ok';
    },

    signOut() {
      isSigningOut = true;
      forget('signedOut');
      // Tylko to urządzenie. Bez internetu biblioteka zwleka z usunięciem logowania,
      // więc usuwamy je od razu: ktoś mógłby zaraz zamknąć kartę.
      void start().auth.signOut({ scope: 'local' });
      setTimeout(() => {
        try {
          localStorage.removeItem(SESSION_KEY);
        } catch {
          // Przeglądarka nie pozwala na zapis, więc nic w niej nie zostało.
        }
      });
    },

    dismissNotice() {
      if (state.notice) {
        change({ ...state, notice: null });
      }
    },
  };
}

export const supabaseAccounts = createSupabaseAccounts();
