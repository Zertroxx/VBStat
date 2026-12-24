// Drużyna, od której zaczyna aplikacja, dopóki nie ma ekranu drużyn. Z tej
// listy pochodzą też nazwiska i numery w meczach z wersji zapisu 1–4, które
// miały tylko ID zawodników, więc istniejących pozycji nie wolno zmieniać.
import type { TeamData } from '../types';
import type { Id } from '../utils/ids';
import { legacyPlayerIds } from './legacyPlayerIds';

export const startingTeam = {
  id: 'dda86424-0016-444e-b0ab-bdd98ba395f9' as Id,
  name: 'Moja drużyna',
};

export const startingPlayers = [
  { id: legacyPlayerIds[1], number: 16, name: 'Marek S.' },
  { id: legacyPlayerIds[2], number: 7, name: 'Tomek K.' },
  { id: legacyPlayerIds[3], number: 12, name: 'Paweł W.' },
  { id: legacyPlayerIds[4], number: 4, name: 'Kuba M.' },
  { id: legacyPlayerIds[5], number: 9, name: 'Michał P.' },
  { id: legacyPlayerIds[6], number: 3, name: 'Bartek L.' },
  { id: legacyPlayerIds[7], number: 11, name: 'Adam R.' },
  { id: legacyPlayerIds[8], number: 5, name: 'Piotr Z.' },
  { id: legacyPlayerIds[9], number: 2, name: 'Kamil D.' },
  { id: legacyPlayerIds[10], number: 8, name: 'Łukasz C.' },
  { id: legacyPlayerIds[11], number: 13, name: 'Daniel B.' },
  { id: legacyPlayerIds[12], number: 6, name: 'Filip N.' },
  { id: legacyPlayerIds[13], number: 10, name: 'Szymon G.' },
  { id: legacyPlayerIds[14], number: 14, name: 'Oskar J.' },
];

export function createStartingTeamData(): TeamData {
  return {
    teams: [{ ...startingTeam, isArchived: false }],
    players: startingPlayers.map(({ id, name }) => ({ id, name, isArchived: false })),
    memberships: startingPlayers.map(({ id, number }) => ({
      playerId: id,
      teamId: startingTeam.id,
      number,
      from: null,
      to: null,
    })),
  };
}
