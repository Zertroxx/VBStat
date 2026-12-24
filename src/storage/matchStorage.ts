// Zapis meczu w przeglądarce (localStorage): skład, sety i ich historia.
import { isRotation, ROTATIONS } from '../domain/rotation';
import { findConfigProblem } from '../domain/lineup';
import { createSet, isValidScore } from '../domain/setOperations';
import { isYouTubeVideoId } from '../video/youtubeLink';
import type {
  Match,
  MatchSet,
  Recording,
  Score,
  SetConfig,
  TeamSide,
  TimelineEntry,
  UndoStep,
  VideoMark,
} from '../types';

export const STORAGE_KEY = 'vbstat:current-match';
export const BACKUP_KEY = 'vbstat:current-match:backup';
export const PREVIOUS_KEY = 'vbstat:previous-match';

// Kopia zapisu sprzed aktualizacji formatu, osobna dla każdej starej wersji.
export function upgradeBackupKey(version: number): string {
  return `vbstat:current-match:v${version}`;
}

// Wersja formatu zapisu. Podnosimy ją tylko wtedy, gdy zmienia się kształt danych
// (np. nowe wymagane pole), i dopisujemy wtedy krok do listy migrations.
// Nowy wynik lub rodzaj akcji w katalogu nie wymaga nowej wersji.
// Wersja 1: jedna lista zdarzeń. Wersja 2: sety z konfiguracją i historią.
// Wersja 3: nagrania w setach i moment w nagraniu zamiast samego czasu.
export const FORMAT_VERSION = 3;

export interface LoadResult {
  match: Match | null; // null: brak zapisu albo nie da się go odczytać
  canSave: boolean; // false: zapis zniszczyłby dane, których nie rozumiemy
  notice: string | null; // komunikat dla użytkownika
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// W wersji 2 czas był zawsze zerem, bo nie było odtwarzacza. Zastępuje go brak
// momentu w nagraniu. Innych wpisów niż zdarzenia nie zmieniamy.
function withoutTime(entry: unknown): unknown {
  if (!isObject(entry) || (entry.kind !== 'event' && entry.kind !== 'opponent')) {
    return entry;
  }
  const { timeSeconds: _timeSeconds, ...rest } = entry;
  return { ...rest, video: null };
}

function mapEntries(entries: unknown): unknown {
  return Array.isArray(entries) ? entries.map(withoutTime) : entries;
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
  // Kroki cofania przechowują kopie zdarzeń, więc zmieniamy je tak samo.
  2: (match) => ({
    ...match,
    sets: Array.isArray(match.sets)
      ? match.sets.map((set) =>
          isObject(set)
            ? {
                ...set,
                recordings: [],
                timeline: mapEntries(set.timeline),
                undo: Array.isArray(set.undo)
                  ? set.undo.map((step) =>
                      isObject(step) && isObject(step.timeline)
                        ? {
                            ...step,
                            timeline: {
                              ...step.timeline,
                              removed: mapEntries(step.timeline.removed),
                            },
                          }
                        : step
                    )
                  : set.undo,
              }
            : set
        )
      : match.sets,
  }),
};

function isTeam(value: unknown): value is TeamSide {
  return value === 'us' || value === 'opponent';
}

function isNumberOrNull(value: unknown): value is number | null {
  return value === null || typeof value === 'number';
}

function isRecording(value: unknown): value is Recording {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.isRemoved === 'boolean' &&
    isObject(value.source) &&
    (value.source.kind === 'local' ||
      (value.source.kind === 'youtube' && isYouTubeVideoId(value.source.videoId)))
  );
}

function isVideoMarkOrNull(value: unknown): value is VideoMark | null {
  return (
    value === null ||
    (isObject(value) &&
      typeof value.recordingId === 'string' &&
      typeof value.seconds === 'number' &&
      value.seconds >= 0)
  );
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
        isVideoMarkOrNull(value.video) &&
        (typeof value.playerId === 'number' || value.playerId === 'team') &&
        typeof value.actionId === 'string' &&
        typeof value.resultId === 'string' &&
        (typeof value.attackTypeId === 'string' || value.attackTypeId === null) &&
        typeof value.isFavorite === 'boolean'
      );
    case 'opponent':
      return (
        isVideoMarkOrNull(value.video) &&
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
    !Array.isArray(value.timeline) ||
    !Array.isArray(value.recordings)
  ) {
    return null;
  }

  const configOk = value.config === null || isConfig(value.config);
  const scoreOk = value.officialScore === null || isScore(value.officialScore);
  const statusOk = value.status === 'in_progress' || value.status === 'finished';
  const timeline = value.timeline.filter(isEntry);
  const recordings = value.recordings.filter(isRecording);
  const skipped =
    value.timeline.length -
    timeline.length +
    value.recordings.length -
    recordings.length +
    [configOk, scoreOk, statusOk].filter((ok) => !ok).length;

  // Kroki cofania opierają się na pozycjach w historii, więc mają sens tylko
  // wtedy, gdy nic z seta nie wypadło.
  const undoOk =
    skipped === 0 && Array.isArray(value.undo) && value.undo.every(isUndoStep);

  return {
    set: {
      id: value.id,
      number: value.number,
      recordings,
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

// Wynik odczytu zapisu: mecz, zapis z nowszej wersji aplikacji albo coś, czego
// nie da się odczytać.
export type ReadResult =
  | { kind: 'match'; match: Match; skipped: number; version: number }
  | { kind: 'newer' }
  | { kind: 'unreadable' };

// Zamienia zapisany tekst na dane meczu i w razie potrzeby aktualizuje format.
// Niczego nie zapisuje, więc służy też do odczytu pliku.
export function readMatch(raw: string): ReadResult {
  let saved: unknown;

  try {
    saved = JSON.parse(raw);
  } catch {
    return { kind: 'unreadable' };
  }

  if (!isObject(saved) || !Number.isInteger(saved.formatVersion) || !isObject(saved.match)) {
    return { kind: 'unreadable' };
  }

  const savedVersion = saved.formatVersion as number;
  let match = saved.match;

  if (savedVersion > FORMAT_VERSION) {
    return { kind: 'newer' };
  }

  for (let version = savedVersion; version < FORMAT_VERSION; version += 1) {
    const migrate = migrations[version];
    if (!migrate) {
      return { kind: 'unreadable' };
    }
    match = migrate(match);
  }

  const { activePlayers, sets, currentSetId } = match;
  if (!Array.isArray(activePlayers) || !Array.isArray(sets)) {
    return { kind: 'unreadable' };
  }

  const results = sets.map(readSet);
  const readable = results.filter((result) => result !== null);
  if (readable.length === 0) {
    return { kind: 'unreadable' };
  }

  const validSets = readable.map((result) => result.set);
  return {
    kind: 'match',
    version: savedVersion,
    match: {
      activePlayers: activePlayers.filter((id): id is number => typeof id === 'number'),
      sets: validSets,
      currentSetId: validSets.some((set) => set.id === currentSetId)
        ? (currentSetId as number)
        : validSets[validSets.length - 1].id,
    },
    skipped:
      results.length -
      readable.length +
      readable.reduce((sum, result) => sum + result.skipped, 0),
  };
}

// Odczytuje zapis z przeglądarki i pilnuje, żeby nie stracić danych, których
// nie udało się odczytać.
export function parseMatch(raw: string): LoadResult {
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

// Zapisany mecz z numerem wersji formatu. Tak samo wygląda w pliku.
export function serializeMatch(match: Match, details: { exportedAt?: string } = {}): string {
  return JSON.stringify({ formatVersion: FORMAT_VERSION, ...details, match });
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

// Mecz zastąpiony przez wczytany plik. Przechowujemy jeden, ostatni.
export function savePreviousMatch(match: Match): boolean {
  return store(PREVIOUS_KEY, match);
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
