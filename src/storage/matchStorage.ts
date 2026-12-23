// Zapis meczu w przeglądarce (localStorage): skład, sety i ich historia.
import { isRotation, ROTATIONS } from '../domain/rotation';
import { findConfigProblem } from '../domain/lineup';
import { createSet, isValidScore } from '../domain/setOperations';
import type {
  Match,
  MatchSet,
  Score,
  SetConfig,
  TeamSide,
  TimelineEntry,
  UndoStep,
} from '../types';

export const STORAGE_KEY = 'vbstat:current-match';
export const BACKUP_KEY = 'vbstat:current-match:backup';

// Wersja formatu zapisu. Podnosimy ją tylko wtedy, gdy zmienia się kształt danych
// (np. nowe wymagane pole), i dopisujemy wtedy krok do listy migrations.
// Nowy wynik lub rodzaj akcji w katalogu nie wymaga nowej wersji.
// Wersja 1: jedna lista zdarzeń. Wersja 2: sety z konfiguracją i historią.
export const FORMAT_VERSION = 2;

export interface LoadResult {
  match: Match | null; // null: brak zapisu albo nie da się go odczytać
  canSave: boolean; // false: zapis zniszczyłby dane, których nie rozumiemy
  notice: string | null; // komunikat dla użytkownika
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Kroki aktualizacji starszych zapisów. Klucz to wersja, z której przechodzimy.
const migrations: Record<number, (match: JsonObject) => JsonObject> = {
  // Wszystkie dotychczasowe zdarzenia trafiają do seta 1, od najstarszego.
  // Konfiguracji nie znamy, więc aplikacja poprosi o nią użytkownika.
  1: ({ activePlayers, events }) => ({
    activePlayers,
    sets: [
      {
        ...createSet(1, 1),
        timeline: Array.isArray(events)
          ? events
              .map((event) => (isObject(event) ? { kind: 'event', ...event } : event))
              .reverse()
          : events,
      },
    ],
    currentSetId: 1,
  }),
};

function isTeam(value: unknown): value is TeamSide {
  return value === 'us' || value === 'opponent';
}

function isNumberOrNull(value: unknown): value is number | null {
  return value === null || typeof value === 'number';
}

// Sprawdza kształt wpisu. Celowo nie sprawdza, czy ID są w katalogu:
// nieznane ID historia pokaże jako "Nieznany...", a dane nie przepadną.
function isEntry(value: unknown): value is TimelineEntry {
  if (!isObject(value) || typeof value.id !== 'number') {
    return false;
  }

  switch (value.kind) {
    case 'event':
      return (
        typeof value.timeSeconds === 'number' &&
        (typeof value.playerId === 'number' || value.playerId === 'team') &&
        typeof value.actionId === 'string' &&
        typeof value.resultId === 'string' &&
        (typeof value.attackTypeId === 'string' || value.attackTypeId === null) &&
        typeof value.isFavorite === 'boolean'
      );
    case 'opponent':
      return (
        typeof value.timeSeconds === 'number' &&
        (value.type === 'opponent_point' || value.type === 'opponent_error') &&
        typeof value.isFavorite === 'boolean'
      );
    case 'rotation':
      return (
        isRotation(value.rotation) &&
        isNumberOrNull(value.eventId) &&
        isNumberOrNull(value.lastServerId)
      );
    case 'score':
      return isTeam(value.team) && (value.delta === 1 || value.delta === -1);
    default:
      return false;
  }
}

function isConfig(value: unknown): value is SetConfig {
  if (!isObject(value) || !isRotation(value.startRotation) || !isTeam(value.firstServe)) {
    return false;
  }
  const { lineup, libero } = value;
  const lineupOk =
    lineup === null ||
    (isObject(lineup) && ROTATIONS.every((zone) => typeof lineup[zone] === 'number'));
  const liberoOk =
    libero === null ||
    (isObject(libero) &&
      typeof libero.playerId === 'number' &&
      Array.isArray(libero.replaces) &&
      libero.replaces.length === 2 &&
      libero.replaces.every((id) => typeof id === 'number'));

  return lineupOk && liberoOk && findConfigProblem(value as unknown as SetConfig) === null;
}

function isScore(value: unknown): value is Score {
  return isObject(value) && isValidScore(value as unknown as Score);
}

function isUndoStep(value: unknown): value is UndoStep {
  return (
    isObject(value) &&
    typeof value.label === 'string' &&
    (value.config === null || isConfig(value.config)) &&
    (value.status === 'in_progress' || value.status === 'finished') &&
    (value.officialScore === null || isScore(value.officialScore)) &&
    isObject(value.timeline) &&
    Number.isInteger(value.timeline.start) &&
    Number.isInteger(value.timeline.added) &&
    Array.isArray(value.timeline.removed) &&
    value.timeline.removed.every(isEntry)
  );
}

// Odczytuje set i zlicza elementy, które trzeba było pominąć.
// null: set jest nie do odczytania.
function readSet(value: unknown): { set: MatchSet; skipped: number } | null {
  if (
    !isObject(value) ||
    typeof value.id !== 'number' ||
    typeof value.number !== 'number' ||
    !Array.isArray(value.timeline)
  ) {
    return null;
  }

  const configOk = value.config === null || isConfig(value.config);
  const scoreOk = value.officialScore === null || isScore(value.officialScore);
  const statusOk = value.status === 'in_progress' || value.status === 'finished';
  const timeline = value.timeline.filter(isEntry);
  const skipped =
    value.timeline.length -
    timeline.length +
    [configOk, scoreOk, statusOk].filter((ok) => !ok).length;

  // Kroki cofania opierają się na pozycjach w historii, więc mają sens tylko
  // wtedy, gdy nic z seta nie wypadło.
  const undoOk =
    skipped === 0 && Array.isArray(value.undo) && value.undo.every(isUndoStep);

  return {
    set: {
      id: value.id,
      number: value.number,
      config: configOk ? (value.config as SetConfig | null) : null,
      // Set bez wyniku rzeczywistego nie może być zakończony.
      status: value.status === 'finished' && scoreOk && value.officialScore
        ? 'finished'
        : 'in_progress',
      officialScore: scoreOk ? (value.officialScore as Score | null) : null,
      timeline,
      undo: undoOk ? (value.undo as UndoStep[]) : [],
    },
    skipped,
  };
}

// Odkłada nieczytelny zapis pod osobny klucz, zanim zastąpi go nowy.
// Jeśli kopia się nie uda, nie pozwalamy nadpisać oryginału.
function recover(raw: string, match: Match | null, problem: string): LoadResult {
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

  const { activePlayers, sets, currentSetId } = match;
  if (!Array.isArray(activePlayers) || !Array.isArray(sets)) {
    return recover(raw, null, unreadable);
  }

  const results = sets.map(readSet);
  const readable = results.filter((result) => result !== null);
  if (readable.length === 0) {
    return recover(raw, null, unreadable);
  }

  const validSets = readable.map((result) => result.set);
  const validMatch: Match = {
    activePlayers: activePlayers.filter((id): id is number => typeof id === 'number'),
    sets: validSets,
    currentSetId: validSets.some((set) => set.id === currentSetId)
      ? (currentSetId as number)
      : validSets[validSets.length - 1].id,
  };
  const skipped =
    results.length -
    readable.length +
    readable.reduce((sum, result) => sum + result.skipped, 0);

  if (skipped > 0) {
    return recover(raw, validMatch, `Pominięto uszkodzone elementy zapisu: ${skipped}.`);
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
export function saveMatch(match: Match): boolean {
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
