// Zapis meczu w przeglądarce (localStorage): skład, sety i ich historia.
import { legacyPlayerIds } from '../data/legacyPlayerIds';
import { startingPlayers, startingTeam } from '../data/startingTeam';
import { isRotation, ROTATIONS } from '../domain/rotation';
import { findConfigProblem } from '../domain/lineup';
import { RULES_VERSION } from '../domain/scoring';
import { isValidScore } from '../domain/setOperations';
import { isPlayerUsed } from '../domain/teams';
import { isDate } from '../utils/dates';
import { isId, newId } from '../utils/ids';
import type { Id } from '../utils/ids';
import { isYouTubeVideoId } from '../video/youtubeLink';
import type {
  Match,
  MatchPlayer,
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
// Także nowy wynik lub rodzaj zdarzenia wymaga nowej wersji: starsza aplikacja
// nie zna jego punktacji, więc musi odmówić odczytu zamiast pokazać zły wynik.
// Wersja 1: jedna lista zdarzeń. Wersja 2: sety z konfiguracją i historią.
// Wersja 3: nagrania w setach i moment w nagraniu zamiast samego czasu.
// Wersja 4: stałe ID (UUID) meczu, setów, wpisów i zawodników oraz wersja reguł.
// Wersja 5: drużyna, data, przeciwnik oraz skład z nazwami i numerami.
// Wersja 6: nowe wyniki Rozegrania i automatyczny rodzaj ataku (attackTypeId: null).
// Wersja 7: robocza, z osobnym rodzajem obrony. Wersja 8: nowe wyniki Obrony.
export const FORMAT_VERSION = 8;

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

// Zmienia wszystkie wpisy setów. Kroki cofania przechowują kopie zdarzeń, więc
// zmieniamy je tak samo.
function mapEntries(sets: unknown, change: (entry: unknown) => unknown): unknown {
  const changeAll = (entries: unknown) =>
    Array.isArray(entries) ? entries.map(change) : entries;
  const changeStep = (step: unknown) =>
    isObject(step) && isObject(step.timeline)
      ? { ...step, timeline: { ...step.timeline, removed: changeAll(step.timeline.removed) } }
      : step;

  return Array.isArray(sets)
    ? sets.map((set) =>
        isObject(set)
          ? {
              ...set,
              timeline: changeAll(set.timeline),
              undo: Array.isArray(set.undo) ? set.undo.map(changeStep) : set.undo,
            }
          : set
      )
    : sets;
}

// Zamienia numer zawodnika ze starego zapisu na stałe ID. Numer spoza listy też
// dostaje zawsze to samo ID, żeby jego zdarzenia nie przepadły.
function playerIdFromNumber(value: unknown): unknown {
  if (typeof value !== 'number') {
    return value; // "team", null albo uszkodzone dane, które odrzuci odczyt
  }
  return (
    legacyPlayerIds[value] ??
    `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`
  );
}

// Zamienia numery na nowe ID. Ten sam numer dostaje zawsze to samo ID, więc
// powiązania, także w krokach cofania, zostają.
function idReplacer() {
  const ids = new Map<number, Id>();
  return (value: unknown): unknown => {
    if (typeof value !== 'number') {
      return value;
    }
    const id = ids.get(value) ?? newId();
    ids.set(value, id);
    return id;
  };
}

function configWithIds(config: unknown): unknown {
  if (!isObject(config)) {
    return config;
  }
  const { lineup, libero } = config;
  return {
    ...config,
    lineup: isObject(lineup)
      ? Object.fromEntries(
          Object.entries(lineup).map(([zone, player]) => [zone, playerIdFromNumber(player)])
        )
      : lineup,
    libero: isObject(libero)
      ? {
          ...libero,
          playerId: playerIdFromNumber(libero.playerId),
          replaces: Array.isArray(libero.replaces)
            ? libero.replaces.map(playerIdFromNumber)
            : libero.replaces,
        }
      : libero,
  };
}

function setWithIds(set: JsonObject): JsonObject {
  const entryId = idReplacer();

  function entries(list: unknown): unknown {
    return Array.isArray(list)
      ? list.map((entry) => {
          if (!isObject(entry)) {
            return entry;
          }
          const changed: JsonObject = { ...entry, id: entryId(entry.id) };
          if (entry.kind === 'event') {
            changed.playerId = playerIdFromNumber(entry.playerId);
          } else if (entry.kind === 'rotation') {
            changed.eventId = entryId(entry.eventId);
            changed.lastServerId = playerIdFromNumber(entry.lastServerId);
          }
          return changed;
        })
      : list;
  }

  return {
    ...set,
    config: configWithIds(set.config),
    timeline: entries(set.timeline),
    undo: Array.isArray(set.undo)
      ? set.undo.map((step) =>
          isObject(step) && isObject(step.timeline)
            ? {
                ...step,
                config: configWithIds(step.config),
                timeline: { ...step.timeline, removed: entries(step.timeline.removed) },
              }
            : step
        )
      : set.undo,
  };
}

// "Obrona" i "Obrona do kontry" oznaczały obronę po ataku przeciwnika. Rodzaj
// podany w wersji 7 staje się wynikiem, chyba że obrona skończyła się błędem.
function withDefenseResult(entry: unknown): unknown {
  if (!isObject(entry) || entry.kind !== 'event') {
    return entry;
  }
  const { defenseTypeId, ...event } = entry;
  const isOldResult = event.resultId === 'defended' || event.resultId === 'counterattack';
  return event.actionId === 'defense' && isOldResult
    ? { ...event, resultId: defenseTypeId ?? 'after_attack' }
    : event;
}

// Kroki aktualizacji starszych zapisów. Klucz to wersja, z której przechodzimy.
const migrations: Record<number, (match: JsonObject) => JsonObject> = {
  // Wszystkie dotychczasowe zdarzenia trafiają do seta 1, od najstarszego.
  // Konfiguracji nie znamy, więc aplikacja poprosi o nią użytkownika.
  1: ({ activePlayers, events }) => ({
    activePlayers,
    sets: [
      {
        id: 1,
        number: 1,
        config: null,
        status: 'in_progress',
        officialScore: null,
        undo: [],
        timeline: Array.isArray(events)
          ? events
              .map((event) => (isObject(event) ? { kind: 'event', ...event } : event))
              .reverse()
          : events,
      },
    ],
    currentSetId: 1,
  }),
  2: (match) => ({
    ...match,
    sets: mapEntries(
      Array.isArray(match.sets)
        ? match.sets.map((set) => (isObject(set) ? { ...set, recordings: [] } : set))
        : match.sets,
      withoutTime
    ),
  }),
  // Kolejność setów i wpisów się nie zmienia, zmieniają się tylko ID.
  3: (match) => {
    const setId = idReplacer();
    return {
      ...match,
      id: newId(),
      rulesVersion: 1,
      activePlayers: Array.isArray(match.activePlayers)
        ? match.activePlayers.map(playerIdFromNumber)
        : match.activePlayers,
      sets: Array.isArray(match.sets)
        ? match.sets.map((set) =>
            isObject(set) ? { ...setWithIds(set), id: setId(set.id) } : set
          )
        : match.sets,
      currentSetId: setId(match.currentSetId),
    };
  },
  // Dotąd był tylko jeden zespół, a nazwiska i numery były w kodzie. Kopiujemy
  // je do meczu, także dla zawodników spoza składu, którzy mają w nim zdarzenia.
  // Daty nie znamy, więc zostaje pusta.
  4: ({ activePlayers, ...match }) => ({
    ...match,
    team: startingTeam,
    date: null,
    opponent: null,
    players: Array.isArray(activePlayers)
      ? startingPlayers
          .map((player) => ({ ...player, isActive: activePlayers.includes(player.id) }))
          .filter(({ id, isActive }) => isActive || isPlayerUsed(match.sets, id))
      : activePlayers,
  }),
  // Dotychczasowe wyniki punktują tak samo, więc mecz przechodzi na reguły 2.
  // Rodzaje ataków zostają zapisane: nie wiemy, które były świadomym wyborem.
  5: (match) => ({
    ...match,
    rulesVersion: match.rulesVersion === 1 ? 2 : match.rulesVersion,
  }),
  // Wersji 7 używano tylko podczas testów. Zmiany są w następnym kroku.
  6: (match) => match,
  7: (match) => ({
    ...match,
    rulesVersion: match.rulesVersion === 2 ? 3 : match.rulesVersion,
    sets: mapEntries(match.sets, withDefenseResult),
  }),
};

function isTeam(value: unknown): value is TeamSide {
  return value === 'us' || value === 'opponent';
}

function isIdOrNull(value: unknown): value is Id | null {
  return value === null || isId(value);
}

function isMatchTeam(value: unknown): value is Match['team'] {
  return isObject(value) && isId(value.id) && typeof value.name === 'string';
}

function isMatchPlayer(value: unknown): value is MatchPlayer {
  return (
    isObject(value) &&
    isId(value.id) &&
    typeof value.name === 'string' &&
    Number.isInteger(value.number) &&
    typeof value.isActive === 'boolean'
  );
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
  if (!isObject(value) || !isId(value.id)) {
    return false;
  }

  switch (value.kind) {
    case 'event':
      return (
        isVideoMarkOrNull(value.video) &&
        (isId(value.playerId) || value.playerId === 'team') &&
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
        isIdOrNull(value.eventId) &&
        isIdOrNull(value.lastServerId)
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
    (isObject(lineup) && ROTATIONS.every((zone) => isId(lineup[zone])));
  const liberoOk =
    libero === null ||
    (isObject(libero) &&
      isId(libero.playerId) &&
      Array.isArray(libero.replaces) &&
      libero.replaces.length === 2 &&
      libero.replaces.every(isId));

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
    !isId(value.id) ||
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

  const { id, rulesVersion, team, date, opponent, players, sets, currentSetId } = match;
  if (!Array.isArray(players) || !Array.isArray(sets)) {
    return { kind: 'unreadable' };
  }

  // Mecz według nowszych reguł policzylibyśmy błędnie.
  const rulesOk = Number.isInteger(rulesVersion) && (rulesVersion as number) >= 1;
  if (rulesOk && (rulesVersion as number) > RULES_VERSION) {
    return { kind: 'newer' };
  }

  const results = sets.map(readSet);
  const readable = results.filter((result) => result !== null);
  if (readable.length === 0) {
    return { kind: 'unreadable' };
  }

  const validSets = readable.map((result) => result.set);
  const validPlayers = players.filter(isMatchPlayer);
  const teamOk = isMatchTeam(team);
  const dateOk = date === null || isDate(date);
  const opponentOk = opponent === null || typeof opponent === 'string';
  return {
    kind: 'match',
    version: savedVersion,
    match: {
      id: isId(id) ? id : newId(),
      rulesVersion: rulesOk ? (rulesVersion as number) : RULES_VERSION,
      team: teamOk ? team : startingTeam,
      date: dateOk ? date : null,
      opponent: opponentOk ? opponent : null,
      players: validPlayers,
      sets: validSets,
      currentSetId: validSets.some((set) => set.id === currentSetId)
        ? (currentSetId as Id)
        : validSets[validSets.length - 1].id,
    },
    skipped:
      [isId(id), rulesOk, teamOk, dateOk, opponentOk].filter((ok) => !ok).length +
      players.length -
      validPlayers.length +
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
