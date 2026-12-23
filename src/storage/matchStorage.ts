// Zapis meczu w przeglądarce (localStorage): zdarzenia i skład meczowy.
import type { VolleyballEvent } from '../types';

export const STORAGE_KEY = 'vbstat:current-match';
export const BACKUP_KEY = 'vbstat:current-match:backup';

// Wersja formatu zapisu. Podnosimy ją tylko wtedy, gdy zmienia się kształt danych
// (np. nowe wymagane pole), i dopisujemy wtedy krok do listy migrations.
// Nowy wynik lub rodzaj akcji w katalogu nie wymaga nowej wersji.
export const FORMAT_VERSION = 1;

export interface StoredMatch {
  activePlayers: number[]; // ID zawodników w składzie meczowym
  events: VolleyballEvent[]; // od najnowszego do najstarszego
}

export interface LoadResult {
  match: StoredMatch | null; // null: brak zapisu albo nie da się go odczytać
  canSave: boolean; // false: zapis zniszczyłby dane, których nie rozumiemy
  notice: string | null; // komunikat dla użytkownika
}

type JsonObject = Record<string, unknown>;

// Kroki aktualizacji starszych zapisów. Klucz to wersja, z której przechodzimy,
// np. 1: (match) => ({ ...match, nowePole: ... }) zamienia wersję 1 na 2.
const migrations: Record<number, (match: JsonObject) => JsonObject> = {};

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Sprawdza kształt zdarzenia. Celowo nie sprawdza, czy ID są w katalogu:
// nieznane ID historia pokaże jako "Nieznany...", a dane nie przepadną.
function isEvent(value: unknown): value is VolleyballEvent {
  return (
    isObject(value) &&
    typeof value.id === 'number' &&
    typeof value.timeSeconds === 'number' &&
    (typeof value.playerId === 'number' || value.playerId === 'team') &&
    typeof value.actionId === 'string' &&
    typeof value.resultId === 'string' &&
    (typeof value.attackTypeId === 'string' || value.attackTypeId === null) &&
    typeof value.isFavorite === 'boolean'
  );
}

// Odkłada nieczytelny zapis pod osobny klucz, zanim zastąpi go nowy.
// Jeśli kopia się nie uda, nie pozwalamy nadpisać oryginału.
function recover(raw: string, match: StoredMatch | null, problem: string): LoadResult {
  try {
    localStorage.setItem(BACKUP_KEY, raw);
    return {
      match,
      canSave: true,
      notice: `${problem} Kopia oryginału została w przeglądarce (klucz „${BACKUP_KEY}”).`,
    };
  } catch {
    return {
      match,
      canSave: false,
      notice: `${problem} Nie udało się zrobić kopii, więc nowe zmiany nie są zapisywane.`,
    };
  }
}

// Zamienia zapisany tekst na dane meczu i w razie potrzeby aktualizuje format.
export function parseMatch(raw: string): LoadResult {
  const unreadable = 'Nie udało się odczytać zapisanego meczu.';
  let saved: unknown;

  try {
    saved = JSON.parse(raw);
  } catch {
    return recover(raw, null, unreadable);
  }

  if (!isObject(saved) || !Number.isInteger(saved.formatVersion) || !isObject(saved.match)) {
    return recover(raw, null, unreadable);
  }

  let version = saved.formatVersion as number;
  let match = saved.match;

  if (version > FORMAT_VERSION) {
    return {
      match: null,
      canSave: false,
      notice:
        'Mecz zapisano w nowszej wersji aplikacji. Odśwież stronę. Do tego czasu zmiany nie są zapisywane.',
    };
  }

  while (version < FORMAT_VERSION) {
    const migrate = migrations[version];
    if (!migrate) {
      return recover(raw, null, unreadable);
    }
    match = migrate(match);
    version += 1;
  }

  const { activePlayers, events } = match;
  if (!Array.isArray(activePlayers) || !Array.isArray(events)) {
    return recover(raw, null, unreadable);
  }

  const validMatch: StoredMatch = {
    activePlayers: activePlayers.filter((id): id is number => typeof id === 'number'),
    events: events.filter(isEvent),
  };
  const skipped = events.length - validMatch.events.length;

  if (skipped > 0) {
    return recover(raw, validMatch, `Pominięto uszkodzone zdarzenia: ${skipped}.`);
  }

  return { match: validMatch, canSave: true, notice: null };
}

export function loadMatch(): LoadResult {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === null
      ? { match: null, canSave: true, notice: null }
      : parseMatch(raw);
  } catch {
    return {
      match: null,
      canSave: false,
      notice: 'Przeglądarka blokuje zapis danych. Po zamknięciu strony zdarzenia przepadną.',
    };
  }
}

// Zwraca false, gdy zapis się nie udał, np. z braku miejsca.
export function saveMatch(match: StoredMatch): boolean {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ formatVersion: FORMAT_VERSION, match })
    );
    return true;
  } catch {
    return false;
  }
}
