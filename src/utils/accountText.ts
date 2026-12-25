import type { AccountState } from '../account/accounts';
import { matchTitle } from '../storage/matchFile';
import type { Match, Team } from '../types';
import { countTeams } from './teamText';

// Napis na kafelku drużyn po zalogowaniu.
export function remoteTeamStatus(teams: Team[] | null, hasFailed: boolean, isAdmin: boolean) {
  if (!teams) {
    return hasFailed ? 'Brak połączenia z bazą' : 'Pobieranie z bazy…';
  }
  if (teams.length === 0) {
    return isAdmin ? 'Dodaj pierwszą drużynę' : 'Brak przypisanej drużyny';
  }
  return countTeams(teams.filter(({ isArchived }) => !isArchived).length);
}

// Pierwsze logowanie admina: uspokaja, że drużyny z przeglądarki nie zniknęły.
export function emptyDatabaseNotice(localTeams: number): string {
  return `W tej przeglądarce są też dane zapisane bez logowania, w tym ${countTeams(localTeams)}. Zostają tu bez zmian i zobaczysz je po wylogowaniu.`;
}

// Mecze poza bieżącym, które nie trafiły jeszcze do bazy.
export function waitingNotice(matches: Match[]): string | null {
  return matches.length > 0
    ? `Czekają na wysłanie do bazy: ${matches.map(matchTitle).join('; ')}. Są bezpieczne w tej przeglądarce.`
    : null;
}

// Dlaczego drużyn z bazy nie można teraz zmienić. null: można albo jeszcze nie wiadomo.
export function readOnlyNotice(connection: 'loading' | 'ready' | 'offline' | 'failed') {
  if (connection === 'offline') {
    return 'Brak internetu. Drużyny możesz oglądać, a zmienisz je po powrocie połączenia. Rejestrowanie meczu działa.';
  }
  return connection === 'failed'
    ? 'Nie udało się połączyć z bazą. Widać ostatnio pobrane drużyny, a zmienić je będzie można później. Rejestrowanie meczu działa.'
    : null;
}

// Komunikat w menu. null: nie ma o czym mówić.
export function accountNotice({ account, notice }: AccountState): string | null {
  if (notice === 'expired') {
    return 'Logowanie wygasło. Zaloguj się ponownie, żeby zmiany trafiały do bazy. Rejestrować możesz dalej, nic nie zginęło.';
  }
  if (notice === 'signedOut') {
    return 'Wylogowano. Widać teraz dane zapisane w tej przeglądarce bez logowania.';
  }
  const role = account?.role;
  return role && !role.isAdmin && role.teams.length === 0
    ? 'To konto nie ma jeszcze przypisanej drużyny. Przypisuje ją admin.'
    : null;
}
