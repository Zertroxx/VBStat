// Drużyny, zawodnicy i ich przynależność w przeglądarce (localStorage), osobno
// od meczu: jedna drużyna gra wiele meczów. Na razie aplikacja je tylko czyta.
import { createStartingTeamData } from '../data/startingTeam';
import type { TeamData } from '../types';
import { isDate } from '../utils/dates';
import { isId } from '../utils/ids';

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

// Pierwsze uruchomienie zapisuje drużynę początkową. Nieczytelny zapis trafia
// najpierw do kopii, a zapisu z nowszej wersji aplikacji nie nadpisujemy.
export function loadTeamData(): TeamData {
  const starting = createStartingTeamData();
  try {
    const raw = localStorage.getItem(TEAMS_KEY);
    if (raw !== null) {
      const saved = parse(raw);
      if (saved?.formatVersion === TEAMS_FORMAT_VERSION && isTeamData(saved.data)) {
        return saved.data;
      }
      if (typeof saved?.formatVersion === 'number' && saved.formatVersion > TEAMS_FORMAT_VERSION) {
        return starting;
      }
      localStorage.setItem(TEAMS_BACKUP_KEY, raw);
    }
    localStorage.setItem(
      TEAMS_KEY,
      JSON.stringify({ formatVersion: TEAMS_FORMAT_VERSION, data: starting })
    );
  } catch {
    // Przeglądarka blokuje zapis: aplikacja działa na drużynie początkowej.
  }
  return starting;
}

function parse(raw: string): JsonObject | null {
  try {
    return JSON.parse(raw) as JsonObject | null;
  } catch {
    return null;
  }
}
