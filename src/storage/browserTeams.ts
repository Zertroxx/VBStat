// Drużyny z tej przeglądarki do jednorazowego przeniesienia do bazy (etap 10F).
// Mają postać kopii zapasowej, więc sprawdza je i zapisuje to samo, co ją.
import { startingTeam } from '../data/startingTeam';
import { BACKUP_VERSION } from '../database/remoteBackup';
import type { Backup } from '../database/remoteBackup';
import type { TeamData } from '../types';
import { newId } from '../utils/ids';

// Bez archiwum i bez drużyny początkowej, której nikt nie zmienił nazwy: są
// w niej wymyślone osoby.
function readyTeams({ teams }: TeamData) {
  return teams.filter(
    ({ id, name, isArchived }) =>
      !isArchived && !(id === startingTeam.id && name === startingTeam.name)
  );
}

export function browserTeamsBackup(data: TeamData): Backup {
  const teams = readyTeams(data);
  const memberships = data.memberships.filter(({ teamId }) => teams.some(({ id }) => id === teamId));
  const players = data.players.filter(({ id }) => memberships.some(({ playerId }) => playerId === id));
  return {
    kind: 'vbstat-backup',
    backupVersion: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    teams: teams.map(({ id, name, isArchived }) => ({ id, name, is_archived: isArchived })),
    players: players.map(({ id, name, isArchived }) => ({
      id, name, is_archived: isArchived, is_hidden: false,
    })),
    // Okresy w przeglądarce nie mają ID. Baza rozpozna ten sam okres po treści.
    memberships: memberships.map(({ playerId, teamId, number, from, to }) => ({
      id: newId(), player_id: playerId, team_id: teamId, number, starts_on: from, ends_on: to,
    })),
    matches: [],
    statisticians: [],
  };
}

// null: wszystkie drużyny i osoby z przeglądarki są już w bazie.
export function teamsToMove(browser: TeamData, database: TeamData): Backup | null {
  const backup = browserTeamsBackup(browser);
  const isMissing =
    backup.teams.some(({ id }) => !database.teams.some((team) => team.id === id)) ||
    backup.players.some(({ id }) => !database.players.some((player) => player.id === id));
  return isMissing ? backup : null;
}
