import type { ActionId } from '../src/data/mockData';
import { addEvent, configureSet, createSet } from '../src/domain/setOperations';
import { replaySet } from '../src/domain/replay';
import type { GameEvent, Lineup, MatchSet, OpponentEventType, SetConfig } from '../src/types';

// ID zawodników z listy w mockData.ts; numer oznacza strefę na początku seta.
export const LINEUP: Lineup = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6 };
export const LIBERO = 7;

export function config(changes: Partial<SetConfig> = {}): SetConfig {
  return { startRotation: 1, firstServe: 'us', lineup: LINEUP, libero: null, ...changes };
}

export function newSet(changes: Partial<SetConfig> = {}): MatchSet {
  return configureSet(createSet(1, 1), config(changes));
}

export function add(
  set: MatchSet,
  playerId: number | 'team',
  actionId: ActionId,
  resultId: string
): MatchSet {
  return addEvent(set, {
    kind: 'event',
    timeSeconds: 0,
    playerId,
    actionId,
    resultId,
    attackTypeId: actionId === 'attack' ? 'after_set' : null,
  });
}

export const serve = (set: MatchSet, playerId: number, resultId = 'in_play') =>
  add(set, playerId, 'serve', resultId);

export const receive = (set: MatchSet, playerId = 5, resultId = 'positive') =>
  add(set, playerId, 'reception', resultId);

export const opponent = (set: MatchSet, type: OpponentEventType) =>
  addEvent(set, { kind: 'opponent', timeSeconds: 0, type });

export function events(set: MatchSet): GameEvent[] {
  return set.timeline.filter(
    (entry): entry is GameEvent => entry.kind === 'event' || entry.kind === 'opponent'
  );
}

export function contexts(set: MatchSet) {
  const replay = replaySet(set);
  return events(set).map((event) => replay.contexts.get(event.id)!);
}

export const rotations = (set: MatchSet) => contexts(set).map((item) => item.rotation);
export const scoreOf = (set: MatchSet) => replaySet(set).score;
