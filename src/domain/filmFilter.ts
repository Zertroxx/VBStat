// Które akcje pokazuje ekran filmu. Te same warunki mają liczby w statystykach
// zaawansowanych, więc lista ma tyle akcji, ile wynosi kliknięta liczba.
import type { ActionId } from '../data/mockData';
import type { GameEvent, Match, MatchSet, TeamSide } from '../types';
import type { Id } from '../utils/ids';
import { replaySet } from './replay';
import type { SetReplay } from './replay';

// Rodzaj akcji albo punkty: 'won' zdobyte, 'lost' stracone. null: każdy rodzaj.
export type ActionFilter = ActionId | 'won' | 'lost' | null;

// 'team': zdarzenia przypisane drużynie, 'ours': wszystkie nasze, bez uproszczonych
// zdarzeń przeciwnika. null: wszystkie.
export type PersonFilter = Id | 'team' | 'ours' | null;

export interface FilmFilter {
  scopeId: Id | null; // mecz albo set; null: wszystkie podane mecze
  person: PersonFilter;
  action: ActionFilter;
  resultIds: string[]; // puste: każdy wynik
}

export function matchesFilter(
  event: GameEvent,
  point: TeamSide | null,
  { person, action, resultIds }: Pick<FilmFilter, 'person' | 'action' | 'resultIds'>
): boolean {
  if (person !== null) {
    if (event.kind !== 'event' || (person !== 'ours' && event.playerId !== person)) {
      return false;
    }
  }
  if (action === null) {
    return true;
  }
  if (action === 'won' || action === 'lost') {
    return point === (action === 'won' ? 'us' : 'opponent');
  }
  return (
    event.kind === 'event' &&
    event.actionId === action &&
    (resultIds.length === 0 || resultIds.includes(event.resultId))
  );
}

export interface FilmSet {
  match: Match;
  set: MatchSet;
  replay: SetReplay;
}

export const filmSets = (matches: Match[]): FilmSet[] =>
  matches.flatMap((match) => match.sets.map((set) => ({ match, set, replay: replaySet(set) })));

export const inScope = ({ match, set }: FilmSet, scopeId: Id | null) =>
  scopeId === null || match.id === scopeId || set.id === scopeId;

// Zdarzenia pasujące do filtra, razem z setem, z którego pochodzą.
export function findEvents(sets: FilmSet[], filter: FilmFilter): { event: GameEvent; from: FilmSet }[] {
  return sets
    .filter((item) => inScope(item, filter.scopeId))
    .flatMap((from) =>
      from.set.timeline.flatMap((entry) =>
        (entry.kind === 'event' || entry.kind === 'opponent') &&
        matchesFilter(entry, from.replay.contexts.get(entry.id)?.point ?? null, filter)
          ? [{ event: entry, from }]
          : []
      )
    );
}
