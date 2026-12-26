// Strefa, z której poszedł atak (KONCEPCJA, punkt 11.1). Miejsce w ustawieniu mówi
// tylko, czy zawodnik jest z przodu, czy z tyłu. Stronę wyznacza jego rola w secie.
import type { Rotation, SetConfig, VolleyballEvent } from '../types';
import type { Id } from '../utils/ids';
import type { EventContext } from './replay';
import type { RoleChoices } from './roles';
import { ROTATIONS } from './rotation';

export const FRONT_ROW: Rotation[] = [4, 3, 2];

// Gdy przyjmujemy, a atakujący stoi w strefie 4 (rozgrywający w 1), skrzydłowi
// atakują na odwrót aż do przejścia. Chyba że atakujący od razu przebiega na prawą.
export function areWingsSwapped(
  { court, servingTeam }: Pick<EventContext, 'court' | 'servingTeam'>,
  roles: RoleChoices,
  config: SetConfig | null
): boolean {
  return (
    court !== null &&
    servingTeam === 'opponent' &&
    !config?.oppositeRunsRight &&
    roles[court[4]] === 'opposite'
  );
}

// null: nieznana, np. bez ustawienia lub roli albo dla libero.
export function automaticAttackZone(
  playerId: Id | 'team',
  context: EventContext,
  roles: RoleChoices,
  config: SetConfig | null
): Rotation | null {
  const { court } = context;
  const place = court && ROTATIONS.find((zone) => court[zone] === playerId);
  if (!place || playerId === 'team') {
    return null;
  }
  const isFront = FRONT_ROW.includes(place);
  const isSwapped = isFront && areWingsSwapped(context, roles, config);
  switch (roles[playerId]) {
    case 'receiver':
      return isFront ? (isSwapped ? 2 : 4) : 6;
    case 'opposite':
      return isFront ? (isSwapped ? 4 : 2) : 1;
    case 'middle':
      return isFront ? 3 : null;
    case 'setter':
      return isFront ? 2 : null;
    default:
      return null;
  }
}

// Strefa wybrana ręcznie albo automatyczna.
export function attackZone(
  event: VolleyballEvent,
  context: EventContext,
  roles: RoleChoices,
  config: SetConfig | null
): Rotation | null {
  return event.attackZone ?? automaticAttackZone(event.playerId, context, roles, config);
}
