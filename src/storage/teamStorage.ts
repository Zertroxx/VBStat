// Drużyny, zawodnicy i ich przynależność w przeglądarce (localStorage), osobno
// od meczu: jedna drużyna gra wiele meczów.
import { createStartingTeamData } from '../data/startingTeam';
import type { TeamData } from '../types';
import { isDate } from '../utils/dates';
import { isId } from '../utils/ids';
import type { LoadedTeams, TeamStore } from './stores';

export const TEAMS_KEY = 'vbstat:teams';
export const TEAMS_BACKUP_KEY = 'vbstat:teams:backup';
export const TEAMS_FORMAT_VERSION = 1;

type JsonObject = Record<string, unknown>;

function isListOf(value: unknown, isItem: (item: JsonObject) => boolean): boolean {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'object' && item !== null && isItem(item))
  );
}

function isNamed(item: JsonObject): boolean {
  return isId(item.id) && typeof item.name === 'string' && typeof item.isArchived === 'boolean';
}

function isTeamData(value: unknown): value is TeamData {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { teams, players, memberships } = value as JsonObject;
  return (
    Array.isArray(teams) &&
    teams.length > 0 &&
    isListOf(teams, isNamed) &&
    isListOf(players, isNamed) &&
    isListOf(
      memberships,
      (item) =>
        isId(item.playerId) &&
        isId(item.teamId) &&
        Number.isInteger(item.number) &&
        (item.from === null || isDate(item.from)) &&
        (item.to === null || isDate(item.to))
    )
  );
}

const NEWER_NOTICE =
  'Drużyny zapisała nowsza wersja aplikacji, więc nie można ich tu zmieniać. Odśwież stronę.';

// Drużyny zmienione w innej karcie. null: zapis nieczytelny, zostają obecne dane.
export function parseTeamData(raw: string): LoadedTeams | null {
  const saved = parse(raw);
  if (typeof saved?.formatVersion === 'number' && saved.formatVersion > TEAMS_FORMAT_VERSION) {
    return { data: createStartingTeamData(), canSave: false, notice: NEWER_NOTICE };
  }
  return saved?.formatVersion === TEAMS_FORMAT_VERSION && isTeamData(saved.data)
    ? { data: saved.data, canSave: true, notice: null }
    : null;
}

// Pierwsze uruchomienie zapisuje drużynę początkową. Nieczytelny zapis trafia
// najpierw do kopii, a zapisu z nowszej wersji aplikacji nie nadpisujemy.
export function loadTeamData(): LoadedTeams {
  const starting = createStartingTeamData();
  let notice: string | null = null;
  try {
    const raw = localStorage.getItem(TEAMS_KEY);
    if (raw !== null) {
      const loaded = parseTeamData(raw);
      if (loaded) {
        return loaded;
      }
      localStorage.setItem(TEAMS_BACKUP_KEY, raw);
      notice =
        'Nie udało się odczytać zapisanych drużyn, więc widać drużynę początkową. Kopia uszkodzonego zapisu została w przeglądarce.';
    }
  } catch {
    return {
      data: starting,
      canSave: false,
      notice: 'Przeglądarka nie pozwala zapisać drużyn, więc nie można ich teraz zmieniać.',
    };
  }
  saveTeamData(starting);
  return { data: starting, canSave: true, notice };
}

// Zwraca false, gdy przeglądarka odmówiła zapisu.
export function saveTeamData(data: TeamData): boolean {
  try {
    localStorage.setItem(
      TEAMS_KEY,
      JSON.stringify({ formatVersion: TEAMS_FORMAT_VERSION, data })
    );
    return true;
  } catch {
    return false;
  }
}

function parse(raw: string): JsonObject | null {
  try {
    return JSON.parse(raw) as JsonObject | null;
  } catch {
    return null;
  }
}

export const browserTeamStore: TeamStore = {
  load: loadTeamData,
  save: saveTeamData,

  subscribe(onChange) {
    function handleStorage(change: StorageEvent) {
      const loaded =
        change.key === TEAMS_KEY && change.newValue !== null
          ? parseTeamData(change.newValue)
          : null;
      if (loaded) {
        onChange(loaded);
      }
    }

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  },
};
