// Podstawowe działania na liście wpisów seta.
import type { GameEvent, Substitution, TimelineEntry } from '../types';
import type { Id } from '../utils/ids';

// Miejsce w historii: przed wpisem o tym ID, a null oznacza koniec historii.
export type Place = Id | null;

// Zdarzenie z gry, a nie ręczna korekta.
export function isGameEvent(entry: TimelineEntry): entry is GameEvent {
  return entry.kind === 'event' || entry.kind === 'opponent';
}

export function isSubstitution(entry: TimelineEntry): entry is Substitution {
  return entry.kind === 'substitution';
}

// Wstawia wpisy w podane miejsce. null: takiego miejsca już nie ma.
export function insertAt(
  timeline: TimelineEntry[],
  place: Place,
  entries: TimelineEntry[]
): TimelineEntry[] | null {
  const index = place === null ? timeline.length : timeline.findIndex(({ id }) => id === place);
  return index < 0 ? null : timeline.toSpliced(index, 0, ...entries);
}
