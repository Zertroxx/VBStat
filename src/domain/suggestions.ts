// Podpowiedzi przy rejestrowaniu: co zwykle jest dalej, kogo zaznaczyć po wybraniu
// rodzaju akcji i w jakiej kolejności pokazać zawodników (KONCEPCJA, punkt 6).
import type { ActionId } from '../data/mockData';
import type { PlayerRole } from '../data/roles';
import type { MatchPlayer, MatchSet, Rotation, SetConfig, Substitution } from '../types';
import type { Id } from '../utils/ids';
import { activePlayers, lineupPlayers, positionsInRotation } from './lineup';
import type { SetReplay } from './replay';
import { rolesInSet } from './roles';
import { nextRotation, rotationAfterServe } from './rotation';

// Kto według ustawienia zagrywa w następnej akcji. null: nie wiadomo albo
// zagrywa przeciwnik.
function nextServer(config: SetConfig, replay: SetReplay): Id | null {
  const { rotation, rallies, contexts, lastServerNow } = replay;
  const serverIn = (inRotation: Rotation) =>
    positionsInRotation(config, inRotation, 'us')?.court[1] ?? null;
  if (rotation === null) {
    return null;
  }
  const last = rallies.at(-1);
  if (!last || last.number === 0) {
    return config.firstServe === 'us' ? serverIn(rotation) : null;
  }

  const lastPoint = last.entries.flatMap(({ id }) => contexts.get(id)?.point ?? []).at(-1);
  if (lastPoint === 'opponent') {
    return null;
  }
  // Bez zapisanego punktu zakładamy, że akcję wygraliśmy, skoro zagrywamy.
  if (last.servingTeam === 'us') {
    return lastServerNow ?? serverIn(rotation);
  }
  const next = nextRotation(rotation);
  const server = serverIn(next);
  return server && rotationAfterServe(rotation, server, lastServerNow, config.firstServe) === next
    ? server
    : serverIn(rotation);
}

// Co zwykle jest po ostatnim zdarzeniu bez punktu. Po "Inne" nie wiadomo.
const NEXT_ACTION: Record<ActionId, ActionId | null> = {
  serve: 'defense',
  reception: 'setting',
  setting: 'attack',
  attack: 'defense',
  block: 'defense',
  defense: 'setting',
  other: null,
};

// Rodzaj akcji, od którego zwykle zaczyna się następne zdarzenie.
export function suggestedAction(config: SetConfig | null, replay: SetReplay): ActionId | null {
  const rally = replay.rallies.at(-1);
  if (!rally || rally.number === 0) {
    return config && (config.firstServe === 'us' ? 'serve' : 'reception');
  }
  const lastPoint = rally.entries
    .flatMap(({ id }) => replay.contexts.get(id)?.point ?? [])
    .at(-1);
  if (lastPoint) {
    return lastPoint === 'us' ? 'serve' : 'reception';
  }
  const last = rally.entries.findLast((entry) => entry.kind === 'event');
  return last ? NEXT_ACTION[last.actionId] : null;
}

export function suggestedPlayer(
  actionId: ActionId,
  set: Pick<MatchSet, 'config' | 'roles' | 'timeline'>,
  replay: SetReplay
): Id | null {
  const { activeConfig } = replay; // po zmianach zawodników
  if (!activeConfig) {
    return null;
  }
  if (actionId === 'serve') {
    return nextServer(activeConfig, replay);
  }
  if (actionId === 'setting') {
    // Rozgrywający, który zszedł, zachowuje rolę w secie, ale już nie gra.
    const players = activeConfig.lineup ? activePlayers(activeConfig) : null;
    const setters = (Object.entries(rolesInSet(set)) as [Id, PlayerRole | null][])
      .filter(([id, role]) => role === 'setter' && (players?.includes(id) ?? true))
      .map(([id]) => id);
    return setters.length === 1 ? setters[0] : null;
  }
  return null;
}

// Grupy zawodników w panelu. Domyślnie najpierw pierwszy skład z libero, potem
// reszta, w obu według numeru. Własna kolejność to jedna grupa; osoby, których
// w niej nie ma, są na końcu. W domyślnej kolejności wchodzący na zmianę zamienia
// się miejscem ze schodzącym, a pozostałe koszulki się nie przesuwają.
export function playerGroups(
  players: MatchPlayer[],
  config: SetConfig | null,
  customOrder: Id[],
  substitutions: Pick<Substitution, 'outId' | 'inId'>[] = []
): MatchPlayer[][] {
  const byNumber = players.toSorted((a, b) => a.number - b.number || a.name.localeCompare(b.name, 'pl'));
  if (customOrder.length > 0) {
    const place = ({ id }: MatchPlayer) => {
      const index = customOrder.indexOf(id);
      return index === -1 ? customOrder.length : index;
    };
    return [byNumber.toSorted((a, b) => place(a) - place(b))];
  }

  const starting = config?.lineup ? lineupPlayers(config.lineup) : [];
  if (config?.libero) {
    starting.push(config.libero.playerId);
  }
  const first = byNumber.filter(({ id }) => starting.includes(id));
  const rest = byNumber.filter(({ id }) => !starting.includes(id));
  const order = substitutions.reduce(
    (ids, { outId, inId }) =>
      ids.includes(outId) && ids.includes(inId) ? swapPlayers(ids, outId, inId) : ids,
    [...first, ...rest].map(({ id }) => id)
  );
  const shown = order.map((id) => players.find((player) => player.id === id)!);
  return [shown.slice(0, first.length), shown.slice(first.length)].filter(
    (group) => group.length > 0
  );
}

// Zamienia miejscami dwie osoby.
export function swapPlayers(order: Id[], first: Id, second: Id): Id[] {
  return order.map((id) => (id === first ? second : id === second ? first : id));
}
