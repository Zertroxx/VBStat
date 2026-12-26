// Ustawienie zawodników w strefach i skład na boisku z uwzględnieniem libero.
import type { LiberoSetup, Lineup, Rotation, SetConfig, Substitution, TeamSide } from '../types';
import { ROTATIONS, rotationSteps } from './rotation';
import type { Id } from '../utils/ids';

const BACK_ROW: Rotation[] = [1, 6, 5];

// Pary stref leżących naprzeciwko siebie w ustawieniu.
export const OPPOSITE_ZONES: [Rotation, Rotation][] = [
  [1, 4],
  [2, 5],
  [3, 6],
];

// Strefy w takim układzie, jak wyglądają na boisku (siatka u góry).
export const COURT_ORDER: Rotation[] = [4, 3, 2, 5, 6, 1];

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

// System uproszczony: libero jest w szóstce i zawsze gra z tyłu, a środkowy z przodu.
// Gdy z samej rotacji wychodzi odwrotnie, zamieniają się miejscami.
function swapLibero(lineup: Lineup, { playerId, replaces }: LiberoSetup): Lineup {
  if (BACK_ROW.some((zone) => lineup[zone] === playerId)) {
    return lineup;
  }
  const [middleId] = replaces;
  return buildLineup((zone) => {
    const id = lineup[zone];
    return id === playerId ? middleId : id === middleId ? playerId : id;
  });
}

// Szóstka w strefach i skład na boisku w danej rotacji. null: nie podano ustawienia.
export function positionsInRotation(
  config: SetConfig,
  rotation: Rotation,
  servingTeam: TeamSide
): { lineup: Lineup; court: Lineup } | null {
  if (!config.lineup) {
    return null;
  }
  const { gameSystem, libero } = config;
  const lineup = lineupInRotation(config.lineup, config.startRotation, rotation);
  if (gameSystem === 'simplified_5_1' && libero) {
    const court = swapLibero(lineup, libero);
    return { lineup: court, court };
  }
  return { lineup, court: applyLibero(lineup, libero, servingTeam) };
}

// Dlaczego zmiany nie da się zastosować. null: wszystko w porządku.
export type SubstitutionProblem = 'no_lineup' | 'out_not_in_lineup' | 'in_already_in_lineup';

// Schodzić może każdy z szóstki, także środkowy, którego akurat zastępuje libero,
// oraz libero. Przepisowych limitów nie sprawdzamy.
export function findSubstitutionProblem(
  config: SetConfig | null,
  { outId, inId }: Pick<Substitution, 'outId' | 'inId'>
): SubstitutionProblem | null {
  if (!config?.lineup) {
    return 'no_lineup';
  }
  const players = activePlayers(config);
  if (!players.includes(outId)) {
    return 'out_not_in_lineup';
  }
  return players.includes(inId) ? 'in_already_in_lineup' : null;
}

// Szóstka i libero, także ten, który akurat jest poza boiskiem.
export function activePlayers({ lineup, libero }: SetConfig): Id[] {
  return [...new Set([...(lineup ? lineupPlayers(lineup) : []), ...(libero ? [libero.playerId] : [])])];
}

// Podmienia osobę w szóstce i w parze libero. Strefy, rotacja początkowa i system
// zostają, więc zmiana sama nie powoduje rotacji.
export function substitute(
  config: SetConfig,
  { outId, inId }: Pick<Substitution, 'outId' | 'inId'>
): SetConfig {
  const { lineup, libero } = config;
  const swap = (id: Id) => (id === outId ? inId : id);
  return {
    ...config,
    lineup: lineup && buildLineup((zone) => swap(lineup[zone])),
    libero: libero && { playerId: swap(libero.playerId), replaces: libero.replaces.map(swap) },
  };
}

export function oppositeZone(zone: Rotation): Rotation {
  return (zone > 3 ? zone - 3 : zone + 3) as Rotation;
}

// Strefy, w których w systemie uproszczonym może zaczynać libero: tylna linia bez
// rozgrywającego i atakującego, który stoi naprzeciwko niego.
export function liberoZones(startRotation: Rotation): Rotation[] {
  return BACK_ROW.filter(
    (zone) => zone !== startRotation && zone !== oppositeZone(startRotation)
  ).toSorted();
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

  if (config.gameSystem === 'simplified_5_1') {
    const zones = liberoZones(config.startRotation);
    const zone = zones.find((item) => lineup[item] === libero?.playerId);
    if (!libero || !zone) {
      return 'Wskaż, kto jest libero.';
    }
    const [middleId, ...others] = libero.replaces;
    return middleId === lineup[oppositeZone(zone)] && others.length === 0
      ? null
      : 'Środkowy musi stać naprzeciwko libero.';
  }

  if (libero) {
    if (players.includes(libero.playerId)) {
      return 'Libero nie może być jednocześnie w szóstce.';
    }

    const isOppositePair = OPPOSITE_ZONES.some(
      ([a, b]) =>
        libero.replaces.includes(lineup[a]) && libero.replaces.includes(lineup[b])
    );
    if (!isOppositePair || libero.replaces.length !== 2) {
      return 'Zawodnicy zmieniani przez libero muszą stać naprzeciwko siebie.';
    }
  }

  return null;
}
