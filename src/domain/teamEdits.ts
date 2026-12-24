// Zmiany drużyn, zawodników i przynależności (KONCEPCJA, punkt 4.2). Każda
// funkcja zwraca nowe dane i nie rusza meczu: skład meczowy ma własne kopie nazw
// i numerów.
import type { Match, Membership, Player, TeamData } from '../types';
import type { Id } from '../utils/ids';
import { isPlayerUsed } from './teams';

export type Period = Pick<Membership, 'number' | 'from' | 'to'>;

// Pusta data początku lub końca nie ogranicza okresu z tej strony. Obie daty
// należą do okresu, więc dwa okresy z tym samym dniem nakładają się.
export function periodsOverlap(a: Period, b: Period): boolean {
  const startsBeforeEnd = (x: Period, y: Period) =>
    x.from === null || y.to === null || x.from <= y.to;
  return startsBeforeEnd(a, b) && startsBeforeEnd(b, a);
}

function comparePeriods(a: Period, b: Period): number {
  return (a.from ?? '').localeCompare(b.from ?? '');
}

// --- Zawodnicy drużyny ---

export type MemberGroup = 'current' | 'former' | 'archived';

export interface Member {
  player: Player;
  periods: Membership[]; // od najnowszego
  shown: Membership; // obecny okres, a bez niego najbliższy albo ostatni
  group: MemberGroup;
}

// Wszyscy, którzy należą lub należeli do drużyny, według numeru i nazwy.
export function teamMembers(data: TeamData, teamId: Id, today: string): Member[] {
  return data.players
    .flatMap((player): Member[] => {
      const periods = data.memberships
        .filter((item) => item.teamId === teamId && item.playerId === player.id)
        .toSorted(comparePeriods);
      if (periods.length === 0) {
        return [];
      }
      // Pierwszy niezakończony okres: trwa albo dopiero się zacznie.
      const open = periods.find(({ to }) => to === null || to >= today);
      return [
        {
          player,
          periods: periods.toReversed(),
          shown: open ?? periods[periods.length - 1],
          group: player.isArchived ? 'archived' : open ? 'current' : 'former',
        },
      ];
    })
    .toSorted(
      (a, b) =>
        a.shown.number - b.shown.number || a.player.name.localeCompare(b.player.name, 'pl')
    );
}

export interface SharedNumber {
  number: number;
  player: Player; // druga osoba z tym numerem w tym samym czasie
}

// Kto jeszcze ma w tej drużynie ten sam numer w nakładającym się okresie. Okresy
// zakończone przed podanym dniem i zarchiwizowani zawodnicy się nie liczą.
export function sharedNumbers(
  data: TeamData,
  teamId: Id,
  playerId: Id,
  since: string | null = null
): SharedNumber[] {
  const inTeam = data.memberships.filter(
    (item) => item.teamId === teamId && (since === null || item.to === null || item.to >= since)
  );
  const own = inTeam.filter((item) => item.playerId === playerId);
  return data.players
    .filter((player) => player.id !== playerId && !player.isArchived)
    .flatMap((player) => {
      const shared = inTeam.find(
        (item) =>
          item.playerId === player.id &&
          own.some((mine) => mine.number === item.number && periodsOverlap(mine, item))
      );
      return shared ? [{ number: shared.number, player }] : [];
    });
}

// --- Drużyny ---

export function addTeam(data: TeamData, id: Id, name: string): TeamData {
  return { ...data, teams: [...data.teams, { id, name, isArchived: false }] };
}

export function changeTeam(
  data: TeamData,
  teamId: Id,
  changes: { name?: string; isArchived?: boolean }
): TeamData {
  return {
    ...data,
    teams: data.teams.map((team) => (team.id === teamId ? { ...team, ...changes } : team)),
  };
}

// Usuwa drużynę z przynależnością. Zawodnicy zostają i można ich dodać gdzie indziej.
export function removeTeam(data: TeamData, teamId: Id): TeamData {
  return {
    ...data,
    teams: data.teams.filter(({ id }) => id !== teamId),
    memberships: data.memberships.filter((item) => item.teamId !== teamId),
  };
}

// --- Zawodnicy ---

export interface NewMember {
  playerId: Id; // istniejący zawodnik albo nowe ID
  name: string; // używane tylko dla nowego
  number: number;
}

// Dodaje do drużyny istniejące i nowe osoby. Zarchiwizowana osoba, którą
// ponownie dodajemy, wraca na listy.
export function addMembers(
  data: TeamData,
  teamId: Id,
  members: NewMember[],
  from: string | null
): TeamData {
  const isAdded = (id: Id) => members.some(({ playerId }) => playerId === id);
  const created = members.filter(
    ({ playerId }) => !data.players.some(({ id }) => id === playerId)
  );
  return {
    ...data,
    players: [
      ...data.players.map((player) =>
        isAdded(player.id) && player.isArchived ? { ...player, isArchived: false } : player
      ),
      ...created.map(({ playerId, name }) => ({ id: playerId, name, isArchived: false })),
    ],
    memberships: [
      ...data.memberships,
      ...members.map(({ playerId, number }) => ({ playerId, teamId, number, from, to: null })),
    ],
  };
}

export function changePlayer(
  data: TeamData,
  playerId: Id,
  changes: { name?: string; isArchived?: boolean }
): TeamData {
  return {
    ...data,
    players: data.players.map((player) =>
      player.id === playerId ? { ...player, ...changes } : player
    ),
  };
}

// Zastępuje okresy zawodnika w jednej drużynie. Inne drużyny się nie zmieniają.
export function setPeriods(
  data: TeamData,
  teamId: Id,
  playerId: Id,
  periods: Period[]
): TeamData {
  return {
    ...data,
    memberships: [
      ...data.memberships.filter(
        (item) => item.teamId !== teamId || item.playerId !== playerId
      ),
      ...periods.map(({ number, from, to }) => ({ playerId, teamId, number, from, to })),
    ],
  };
}

// Osoba z innej drużyny znika tylko z tej, a pozostałe całkowicie.
export function belongsElsewhere(data: TeamData, teamId: Id, playerId: Id): boolean {
  return data.memberships.some(
    (item) => item.playerId === playerId && item.teamId !== teamId
  );
}

export function removeMember(data: TeamData, teamId: Id, playerId: Id): TeamData {
  const without = setPeriods(data, teamId, playerId, []);
  return belongsElsewhere(data, teamId, playerId)
    ? without
    : { ...without, players: data.players.filter(({ id }) => id !== playerId) };
}

// Czy mecz wskazuje na zawodnika: skład, zdarzenia, ustawienia i kroki cofania.
export function isPlayerInMatch(match: Match, playerId: Id): boolean {
  return match.players.some(({ id }) => id === playerId) || isPlayerUsed(match.sets, playerId);
}

// Osoby o takiej samej nazwie. To jeszcze nie znaczy, że to ta sama osoba.
export function playersNamed(data: TeamData, name: string): Player[] {
  const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pl');
  return data.players.filter((player) => normalize(player.name) === normalize(name));
}
