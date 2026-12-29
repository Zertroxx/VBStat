// Surowy zapis bieżącego meczu dla ekranu awaryjnego: zalogowanej osoby albo,
// bez logowania, tej przeglądarki. Niczego nie sprawdza.
import { ACCOUNT_KEY } from '../account/supabaseAccounts';
import { readRawCurrentMatch } from '../database/matchCopies';
import { STORAGE_KEY } from './matchStorage';

export function readRawMatch(): string | null {
  try {
    const account = localStorage.getItem(ACCOUNT_KEY);
    if (account === null) {
      return localStorage.getItem(STORAGE_KEY);
    }
    const { id } = JSON.parse(account) as { id: string };
    return readRawCurrentMatch(localStorage, id);
  } catch {
    return null;
  }
}
