// Role w secie: wyliczone z ustawienia i systemu gry oraz wybrane ręcznie
// (KONCEPCJA, punkt 9.10). Zapisujemy tylko te, które różnią się od wyliczonych.
import type { PlayerRole } from '../data/roles';
import type { MatchSet, Rotation, SetConfig, TimelineEntry } from '../types';
import type { Id } from '../utils/ids';
import { OPPOSITE_ZONES, oppositeZone } from './lineup';
import { ROTATIONS } from './rotation';

type RoleSource = Pick<MatchSet, 'config' | 'roles' | 'timeline'>;

export type RoleChoices = Record<Id, PlayerRole | null>; // null: bez roli

// Dwie pary stojące naprzeciwko siebie, bez rozgrywającego i atakującego.
function sidePairs({ lineup, startRotation }: SetConfig): [Id, Id][] {
  return lineup
    ? OPPOSITE_ZONES.filter((pair) => !pair.includes(startRotation)).map(([a, b]) => [
        lineup[a],
        lineup[b],
      ])
    : [];
}

// Role środkowych i przyjmujących, gdy wiadomo, kto grał na środku.
export function rolesWithMiddles(config: SetConfig, middles: Id[]): Record<Id, PlayerRole> {
  return Object.fromEntries(
    sidePairs(config)
      .flat()
      .map((id) => [id, middles.includes(id) ? 'middle' : 'receiver'])
  );
}

// Role pierwszego składu z ustawienia, a wchodzących ze zmian zawodników.
export function automaticRoles(
  config: SetConfig | null,
  timeline: TimelineEntry[] = []
): Record<Id, PlayerRole> {
  if (!config?.lineup) {
    return {};
  }
  const { lineup, libero, startRotation } = config;
  const middles = libero?.replaces.filter((id) => sidePairs(config).flat().includes(id)) ?? [];
  return {
    // Bez libero nie wiadomo, która z par gra na środku.
    ...(middles.length > 0 ? rolesWithMiddles(config, middles) : {}),
    [lineup[startRotation]]: 'setter',
    [lineup[oppositeZone(startRotation)]]: 'opposite',
    ...(libero ? { [libero.playerId]: 'libero' } : {}),
    ...Object.fromEntries(
      timeline.flatMap((entry) =>
        entry.kind === 'substitution' && entry.role ? [[entry.inId, entry.role]] : []
      )
    ),
  };
}

// Pary, o które trzeba zapytać. Pusta lista: role wynikają z ustawienia.
export function possibleMiddles(config: SetConfig | null): [Id, Id][] {
  const known = automaticRoles(config);
  return config ? sidePairs(config).filter((pair) => pair.every((id) => !known[id])) : [];
}

export function rolesInSet({ config, roles, timeline }: RoleSource): RoleChoices {
  return { ...automaticRoles(config, timeline), ...roles };
}

// Osoby, którym można nadać rolę: szóstka, libero spoza niej i pozostali, którzy
// weszli na zmianę albo mają zdarzenia w tym secie.
export function peopleInSet({ config, timeline }: MatchSet) {
  const counts = new Map<Id, number>();
  for (const entry of timeline) {
    if (entry.kind === 'event' && entry.playerId !== 'team') {
      counts.set(entry.playerId, (counts.get(entry.playerId) ?? 0) + 1);
    } else if (entry.kind === 'substitution') {
      counts.set(entry.inId, counts.get(entry.inId) ?? 0);
    }
  }

  const { lineup = null, libero = null } = config ?? {};
  const zones: { id: Id; zone: Rotation }[] = lineup
    ? ROTATIONS.map((zone) => ({ id: lineup[zone], zone }))
    : [];
  const isInLineup = (id: Id) => zones.some((item) => item.id === id);
  const liberoId = libero && !isInLineup(libero.playerId) ? libero.playerId : null;
  return {
    zones,
    liberoId,
    others: [...counts]
      .filter(([id]) => !isInLineup(id) && id !== liberoId)
      .map(([id, eventCount]) => ({ id, eventCount })),
  };
}

// Nie trafia do cofania i działa też w zakończonym secie, tak jak nagrania.
export function setRoles(set: MatchSet, choices: RoleChoices): MatchSet {
  const automatic = automaticRoles(set.config, set.timeline);
  const roles = Object.fromEntries(
    Object.entries({ ...set.roles, ...choices }).filter(
      ([id, role]) => role !== (automatic[id as Id] ?? null)
    )
  ) as RoleChoices;
  return { ...set, roles };
}
