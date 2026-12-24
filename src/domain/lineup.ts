// Ustawienie zawodników w strefach i skład na boisku z uwzględnieniem libero.
import type { LiberoSetup, Lineup, Rotation, SetConfig, TeamSide } from '../types';
import { ROTATIONS, rotationSteps } from './rotation';
import type { Id } from '../utils/ids';

const BACK_ROW: Rotation[] = [1, 6, 5];

// Pary stref leżących naprzeciwko siebie w ustawieniu.
export const OPPOSITE_ZONES: [Rotation, Rotation][] = [
  [1, 4],
  [2, 5],
  [3, 6],
];

export function lineupPlayers(lineup: Lineup): Id[] {
  return ROTATIONS.map((zone) => lineup[zone]);
}

function buildLineup(playerInZone: (zone: Rotation) => Id): Lineup {
  return Object.fromEntries(
    ROTATIONS.map((zone) => [zone, playerInZone(zone)])
  ) as Lineup;
}

// Ustawienie szóstki w danej rotacji. Przy każdej zmianie rotacji wszyscy
// przechodzą o jedną strefę: 2 → 1, 1 → 6, 6 → 5, 5 → 4, 4 → 3, 3 → 2.
export function lineupInRotation(
  startLineup: Lineup,
  startRotation: Rotation,
  rotation: Rotation
): Lineup {
  const steps = rotationSteps(startRotation, rotation);
  return buildLineup(
    (zone) => startLineup[(((zone - 1 + steps) % 6) + 1) as Rotation]
  );
}

// Kto faktycznie jest na boisku. Libero wchodzi za środkowego w drugiej linii,
// chyba że ten środkowy właśnie zagrywa (strefa 1 przy naszej zagrywce).
export function applyLibero(
  lineup: Lineup,
  libero: LiberoSetup | null,
  servingTeam: TeamSide
): Lineup {
  if (!libero) {
    return lineup;
  }

  return buildLineup((zone) => {
    const playerId = lineup[zone];
    const isServing = zone === 1 && servingTeam === 'us';
    const isReplaced =
      BACK_ROW.includes(zone) && libero.replaces.includes(playerId) && !isServing;

    return isReplaced ? libero.playerId : playerId;
  });
}

// Zwraca opis pierwszego problemu w konfiguracji albo null, gdy jest poprawna.
export function findConfigProblem(config: SetConfig): string | null {
  const { lineup, libero } = config;

  if (!lineup) {
    return libero ? 'Aby wybrać libero, najpierw ustaw szóstkę w strefach.' : null;
  }

  const players = lineupPlayers(lineup);
  if (new Set(players).size !== 6) {
    return 'Każda strefa musi mieć innego zawodnika.';
  }

  if (libero) {
    if (players.includes(libero.playerId)) {
      return 'Libero nie może być jednocześnie w szóstce.';
    }

    const isOppositePair = OPPOSITE_ZONES.some(
      ([a, b]) =>
        libero.replaces.includes(lineup[a]) && libero.replaces.includes(lineup[b])
    );
    if (!isOppositePair) {
      return 'Zawodnicy zmieniani przez libero muszą stać naprzeciwko siebie.';
    }
  }

  return null;
}
