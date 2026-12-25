// Kto jest zalogowany. Ekrany znają tylko ten opis, a nie bibliotekę Supabase.
// Logowanie jest dodatkiem: rejestrowanie meczu nigdy na nie nie czeka.

export interface AccountRole {
  isAdmin: boolean;
  teams: string[]; // nazwy drużyn przypisanych statystykowi
}

export interface Account {
  id: string;
  email: string;
  role: AccountRole | null; // null: jeszcze nie udało się go sprawdzić
}

export interface AccountState {
  account: Account | null;
  // Dlaczego nikt nie jest zalogowany. null: nie ma o czym mówić.
  notice: 'signedOut' | 'expired' | null;
}

export type SignInResult = 'ok' | 'wrong' | 'offline' | 'failed';

export interface Accounts {
  getState(): AccountState; // ten sam obiekt, dopóki nic się nie zmieni
  subscribe(onChange: () => void): () => void;
  signIn(email: string, password: string): Promise<SignInResult>;
  signOut(): void; // działa od razu, także bez internetu
  dismissNotice(): void;
}
