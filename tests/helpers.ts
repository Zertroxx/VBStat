import { render } from '@testing-library/react';
import type { RenderOptions } from '@testing-library/react';
import { createElement } from 'react';
import App from '../src/app/App';
import { TAB_KEY } from '../src/app/useScreen';
import { legacyPlayerIds } from '../src/data/legacyPlayerIds';
import type { ActionId } from '../src/data/mockData';
import { startingPlayers, startingTeam } from '../src/data/startingTeam';
import { addEvent, configureSet, createMatch, createSet } from '../src/domain/setOperations';
import { replaySet } from '../src/domain/replay';
import type { GameEvent, Lineup, Match, MatchSet, OpponentEventType, SetConfig } from '../src/types';

// ID zawodnika o danym miejscu na liście w mockData.ts, od 1.
export const P = (place: number) => legacyPlayerIds[place];

// Miejsce na liście oznacza strefę na początku seta.
export const LINEUP: Lineup = { 1: P(1), 2: P(2), 3: P(3), 4: P(4), 5: P(5), 6: P(6) };
export const LIBERO = P(7);

export function config(changes: Partial<SetConfig> = {}): SetConfig {
  return {
    gameSystem: 'full_5_1',
    startRotation: 1,
    firstServe: 'us',
    lineup: LINEUP,
    libero: null,
    ...changes,
  };
}

export function newSet(changes: Partial<SetConfig> = {}): MatchSet {
  return configureSet(createSet(1), config(changes));
}

export function add(
  set: MatchSet,
  player: number | 'team', // miejsce na liście
  actionId: ActionId,
  resultId: string
): MatchSet {
  return addEvent(set, {
    kind: 'event',
    video: null,
    playerId: player === 'team' ? 'team' : P(player),
    actionId,
    resultId,
    attackTypeId: actionId === 'attack' ? 'after_set' : null,
  });
}

export const serve = (set: MatchSet, player: number, resultId = 'in_play') =>
  add(set, player, 'serve', resultId);

export const receive = (set: MatchSet, player = 5, resultId = 'positive') =>
  add(set, player, 'reception', resultId);

export const opponent = (set: MatchSet, type: OpponentEventType) =>
  addEvent(set, { kind: 'opponent', video: null, type });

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

// Pusty mecz z zawodnikami o podanych miejscach na liście.
export function newMatch(places: number[]): Match {
  return createMatch(
    startingTeam,
    places.map((place) => ({ ...startingPlayers[place - 1], isActive: true }))
  );
}

// Mecz z podanymi setami, otwarty na pierwszym z nich.
export function matchOf(sets: MatchSet[], places: number[]): Match {
  return { ...newMatch(places), sets, currentSetId: sets[0].id };
}

// Aplikacja od razu na ekranie meczu, jak po odświeżeniu strony w trakcie pracy.
export function renderMatch(options?: RenderOptions) {
  sessionStorage.setItem(TAB_KEY, '1');
  window.history.replaceState(null, '', '#mecz');
  return render(createElement(App), options);
}
