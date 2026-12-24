// Skład meczowy a przynależność do drużyny w dniu meczu (KONCEPCJA, punkt 4.4).
// Dane meczu są nadrzędne: te funkcje tylko podpowiadają i ostrzegają.
import type { Match, MatchPlayer, Membership, Player, TeamData } from '../types';
import type { Id } from '../utils/ids';
import { playersInLineups } from './setOperations';
import { teamPlayers } from './teams';

export function isTeamKnown(match: Match, data: TeamData): boolean {
  return data.teams.some(({ id }) => id === match.team.id);
}

function periodsOf(data: TeamData, teamId: Id, playerId: Id): Membership[] {
  return data.memberships
    .filter((item) => item.teamId === teamId && item.playerId === playerId)
    .toSorted((a, b) => (a.from ?? '').localeCompare(b.from ?? ''));
}

export interface OutsidePlayer {
  player: Player;
  periods: Membership[]; // wszystkie okresy w tej drużynie
}

// Kto należy lub należał do drużyny, ale nie w podanym dniu.
export function playersOutside(data: TeamData, teamId: Id, day: string): OutsidePlayer[] {
  const available = new Set(teamPlayers(data, teamId, day).map(({ id }) => id));
  return data.players
    .filter((player) => !player.isArchived && !available.has(player.id))
    .map((player) => ({ player, periods: periodsOf(data, teamId, player.id) }))
    .filter(({ periods }) => periods.length > 0);
}

// Zarchiwizowani, którzy byli w drużynie w dniu meczu, a nie ma ich w składzie.
// Można ich dodać do dawnego meczu, a w archiwum zostają.
export function archivedChoices(match: Match, data: TeamData): MatchPlayer[] {
  return teamPlayers(data, match.team.id, match.date, true)
    .filter(({ id }) => !match.players.some((player) => player.id === id))
    .map((player) => ({ ...player, isActive: false }));
}

// Zawodnicy, na których wskazują zdarzenia lub ustawienia setów. Nie można ich
// odznaczyć w składzie.
export function playersInUse(match: Match): Set<Id> {
  const ids = playersInLineups(match);
  for (const { timeline } of match.sets) {
    for (const entry of timeline) {
      if (entry.kind === 'event' && entry.playerId !== 'team') {
        ids.add(entry.playerId);
      }
    }
  }
  return ids;
}

export interface RosterMismatch {
  player: MatchPlayer;
  periods: Membership[]; // puste: nie ma go na liście tej drużyny
  numberThen: number | null; // numer w tym dniu; null: poza drużyną
  eventCount: number;
}

// Zawodnicy ze składu, których w podanym dniu nie było w drużynie albo mieli
// inny numer. Drużyny spoza listy nie da się sprawdzić.
export function rosterMismatches(match: Match, data: TeamData, day: string): RosterMismatch[] {
  if (!isTeamKnown(match, data)) {
    return [];
  }
  const members = [
    ...teamPlayers(data, match.team.id, day),
    ...teamPlayers(data, match.team.id, day, true),
  ];
  return match.players
    .filter((player) => player.isActive)
    .map((player) => ({
      player,
      periods: periodsOf(data, match.team.id, player.id),
      numberThen: members.find(({ id }) => id === player.id)?.number ?? null,
      eventCount: match.sets
        .flatMap(({ timeline }) => timeline)
        .filter((entry) => entry.kind === 'event' && entry.playerId === player.id).length,
    }))
    .filter(({ player, numberThen }) => numberThen !== player.number);
}
