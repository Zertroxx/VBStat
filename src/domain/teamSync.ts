// Co trzeba zmienić w bazie, żeby z obecnych drużyn powstały nowe. Ekran drużyn
// zwraca całe nowe dane, a do bazy trafiają tylko różnice.
import type { Membership, Player, Team, TeamData } from '../types';
import type { Id } from '../utils/ids';
import { periodsOverlap } from './teamEdits';
import type { Period } from './teamEdits';

// Okres z bazy ma własne ID. W danych z ekranu może go nie być.
export type StoredMembership = Membership & { id: string };
export type StoredTeamData = Omit<TeamData, 'memberships'> & { memberships: StoredMembership[] };

export type TeamChange =
  | { kind: 'addTeam'; team: Team }
  | { kind: 'changeTeam'; team: Team }
  | { kind: 'removeTeam'; id: Id }
  | { kind: 'addPlayer'; player: Player; membership: Membership } // osoba z pierwszym okresem
  | { kind: 'changePlayer'; player: Player }
  | { kind: 'removePlayer'; id: Id }
  | { kind: 'addPeriod'; membership: Membership }
  | { kind: 'changePeriod'; id: string; period: Period }
  | { kind: 'removePeriod'; id: string };

const isSamePeriod = (a: Period, b: Period) =>
  a.number === b.number && a.from === b.from && a.to === b.to;

const byStart = (a: Period, b: Period) => (a.from ?? '').localeCompare(b.from ?? '');

const isSameNamed = (a: Team | Player, b: Team | Player) =>
  a.name === b.name && a.isArchived === b.isArchived;

// Zmiany okresów jednej osoby w jednej drużynie. Baza w żadnej chwili nie
// pozwala, żeby okresy się nakładały, więc każda zmiana czeka, aż zwolni się jej
// miejsce. Oba zestawy są bez nakładania, więc zawsze którąś można wykonać.
function planPeriods(current: StoredMembership[], next: Membership[]): TeamChange[] {
  const kept = current.filter((old) => next.some((item) => isSamePeriod(old, item)));
  const old = current.filter((item) => !kept.includes(item)).toSorted(byStart);
  const wanted = next
    .filter((item) => !kept.some((same) => isSamePeriod(same, item)))
    .toSorted(byStart);

  const waiting = wanted
    .slice(0, old.length)
    .map((period, index) => ({ id: old[index].id, before: old[index] as Period, period }));
  const changes: TeamChange[] = old
    .slice(wanted.length)
    .map(({ id }) => ({ kind: 'removePeriod', id }));
  while (waiting.length > 0) {
    const free = waiting.findIndex(({ id, period }) =>
      waiting.every((other) => other.id === id || !periodsOverlap(period, other.before))
    );
    const [{ id, period }] = waiting.splice(Math.max(free, 0), 1);
    const { number, from, to } = period;
    changes.push({ kind: 'changePeriod', id, period: { number, from, to } });
  }
  return [
    ...changes,
    ...wanted.slice(old.length).map((membership) => ({ kind: 'addPeriod' as const, membership })),
  ];
}

export function planTeamChanges(current: StoredTeamData, next: TeamData): TeamChange[] {
  const find = <T extends { id: Id }>(items: T[], id: Id) => items.find((item) => item.id === id);
  const changes: TeamChange[] = [];

  for (const team of next.teams) {
    const old = find(current.teams, team.id);
    if (!old) {
      changes.push({ kind: 'addTeam', team });
    } else if (!isSameNamed(old, team)) {
      changes.push({ kind: 'changeTeam', team });
    }
  }

  for (const player of next.players) {
    const old = find(current.players, player.id);
    const periods = next.memberships.filter((item) => item.playerId === player.id);
    if (!old) {
      const [first, ...others] = periods;
      changes.push({ kind: 'addPlayer', player, membership: first });
      changes.push(...others.map((membership) => ({ kind: 'addPeriod' as const, membership })));
      continue;
    }
    if (!isSameNamed(old, player)) {
      changes.push({ kind: 'changePlayer', player });
    }
    for (const { id: teamId } of next.teams) {
      const inTeam = (item: Membership) => item.playerId === player.id && item.teamId === teamId;
      changes.push(...planPeriods(current.memberships.filter(inTeam), periods.filter(inTeam)));
    }
  }

  // Usunięcie osoby lub drużyny usuwa w bazie także jej okresy.
  for (const { id } of current.players) {
    if (!find(next.players, id)) {
      changes.push({ kind: 'removePlayer', id });
    }
  }
  for (const { id } of current.teams) {
    if (!find(next.teams, id)) {
      changes.push({ kind: 'removeTeam', id });
    }
  }
  return changes;
}
