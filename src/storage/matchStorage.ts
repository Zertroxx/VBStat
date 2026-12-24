// Mecz w przeglądarce (localStorage): bieżący, kopia poprzedniego i kopie
// zapisów, których nie udało się w całości odczytać.
import type { Match } from '../types';
import { FORMAT_VERSION, readMatch, serializeMatch } from './matchFormat';
import type { LoadedMatch, MatchStore } from './stores';

export const STORAGE_KEY = 'vbstat:current-match';
export const BACKUP_KEY = 'vbstat:current-match:backup';
export const PREVIOUS_KEY = 'vbstat:previous-match';

// Kopia zapisu sprzed aktualizacji formatu, osobna dla każdej starej wersji.
export function upgradeBackupKey(version: number): string {
  return `vbstat:current-match:v${version}`;
}

// Jeśli kopia się nie uda, nie pozwalamy nadpisać oryginału.
function recover(raw: string, match: Match | null, problem: string): LoadedMatch {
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

// Odczytuje zapis z przeglądarki i pilnuje, żeby nie stracić danych, których
// nie udało się odczytać.
export function parseMatch(raw: string): LoadedMatch {
  const result = readMatch(raw);

  if (result.kind === 'unreadable') {
    return recover(raw, null, 'Nie udało się odczytać zapisanego meczu.');
  }

  if (result.kind === 'newer') {
    return {
      match: null,
      canSave: false,
      notice:
        'Mecz zapisano w nowszej wersji aplikacji. Odśwież stronę. Do tego czasu zmiany nie są zapisywane.',
    };
  }

  if (result.version < FORMAT_VERSION) {
    try {
      localStorage.setItem(upgradeBackupKey(result.version), raw);
    } catch {
      // Brak miejsca na kopię nie może zablokować dostępu do meczu.
    }
  }

  if (result.skipped > 0) {
    return recover(raw, result.match, `Pominięto uszkodzone elementy zapisu: ${result.skipped}.`);
  }

  return { match: result.match, canSave: true, notice: null };
}

export function loadMatch(): LoadedMatch {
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

function store(key: string, match: Match): boolean {
  try {
    localStorage.setItem(key, serializeMatch(match));
    return true;
  } catch {
    return false;
  }
}

// Zwraca false, gdy zapis się nie udał, np. z braku miejsca.
export function saveMatch(match: Match): boolean {
  return store(STORAGE_KEY, match);
}

// Mecz zastąpiony przez nowy lub wczytany. Przechowujemy jeden, ostatni.
export function savePreviousMatch(match: Match): boolean {
  return store(PREVIOUS_KEY, match);
}

// Zapisuje nowy bieżący mecz, a poprzedni odkłada jako kopię. Gdy zabraknie
// miejsca, przywraca oba zapisy, więc nie znika ani mecz, ani starsza kopia.
export function replaceStoredMatch(current: Match | null, next: Match): boolean {
  try {
    const keys = [PREVIOUS_KEY, STORAGE_KEY];
    const before = keys.map((key) => localStorage.getItem(key));
    if ((current === null || savePreviousMatch(current)) && saveMatch(next)) {
      return true;
    }
    keys.forEach((key) => localStorage.removeItem(key));
    keys.forEach((key, index) => {
      if (before[index] !== null) {
        localStorage.setItem(key, before[index]);
      }
    });
  } catch {
    // Przeglądarka blokuje zapis.
  }
  return false;
}

export function loadPreviousMatch(): Match | null {
  try {
    const raw = localStorage.getItem(PREVIOUS_KEY);
    const result = raw === null ? null : readMatch(raw);
    return result?.kind === 'match' ? result.match : null;
  } catch {
    return null;
  }
}

export const browserMatchStore: MatchStore = {
  load: loadMatch,
  save: saveMatch,
  replace: replaceStoredMatch,
  loadPrevious: loadPreviousMatch,

  // Przeglądarka zgłasza zmiany tylko pozostałym kartom.
  subscribe(onChange) {
    function handleStorage(change: StorageEvent) {
      if (change.key === STORAGE_KEY && change.newValue !== null) {
        onChange(parseMatch(change.newValue));
      }
    }

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  },
};
