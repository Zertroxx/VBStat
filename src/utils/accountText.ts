import type { AccountState } from '../account/accounts';

// Komunikat w menu. null: nie ma o czym mówić.
export function accountNotice({ account, notice }: AccountState): string | null {
  if (notice === 'expired') {
    return 'Logowanie wygasło. Zaloguj się ponownie. Twoje mecze i drużyny są nadal w tej przeglądarce.';
  }
  if (notice === 'signedOut') {
    return 'Wylogowano. Mecze i drużyny zostały w tej przeglądarce.';
  }
  const role = account?.role;
  return role && !role.isAdmin && role.teams.length === 0
    ? 'To konto nie ma jeszcze przypisanej drużyny. Przypisuje ją admin.'
    : null;
}
