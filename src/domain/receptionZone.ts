// Strefa, w której zawodnik przyjmował (KONCEPCJA, punkt 11.1). Przyjmuje trójka: dwaj
// przyjmujący i libero. Dzielą boisko na strefy 5, 6 i 1, a zasady ustawienia
// wyznaczają, kto stoi w której.
import type { Rotation, SetConfig, VolleyballEvent } from '../types';
import type { Id } from '../utils/ids';
import { areWingsSwapped, FRONT_ROW } from './attackZone';
import type { EventContext } from './replay';
import type { RoleChoices } from './roles';

const FROM_LEFT: Rotation[] = [5, 6, 1];

// Kto przyjmuje w strefach 5, 6 i 1. null: nie wiadomo, np. bez ustawienia lub ról.
export function receptionLine(
  context: Pick<EventContext, 'court' | 'servingTeam'>,
  roles: RoleChoices,
  config: SetConfig | null
): Id[] | null {
  const { court, servingTeam } = context;
  if (!court || servingTeam !== 'opponent') {
    return null;
  }
  const front = FRONT_ROW.map((zone) => court[zone]).filter((id) => roles[id] === 'receiver');
  // Tych dwóch nie może się zamienić miejscami, bo byłby to błąd ustawienia. Gdy nie ma
  // libero, przyjmuje środkowy z tyłu.
  const back = FROM_LEFT.map((zone) => court[zone]).filter((id) =>
    ['receiver', 'libero', 'middle'].includes(roles[id] ?? '')
  );
  if (front.length !== 1 || back.length !== 2) {
    return null;
  }
  // Przyjmujący z przodu staje po tej stronie, z której potem atakuje.
  return areWingsSwapped(context, roles, config) ? [...back, ...front] : [...front, ...back];
}

// null: nieznana, także dla osoby spoza trójki.
export function automaticReceptionZone(
  playerId: Id | 'team',
  context: Pick<EventContext, 'court' | 'servingTeam'>,
  roles: RoleChoices,
  config: SetConfig | null
): Rotation | null {
  const index = receptionLine(context, roles, config)?.findIndex((id) => id === playerId) ?? -1;
  return FROM_LEFT[index] ?? null;
}

// Strefa wybrana ręcznie albo automatyczna.
export function receptionZone(
  event: VolleyballEvent,
  context: EventContext,
  roles: RoleChoices,
  config: SetConfig | null
): Rotation | null {
  return event.receptionZone ?? automaticReceptionZone(event.playerId, context, roles, config);
}
