// Dodawanie zdarzeń i całych akcji we wcześniejsze miejsce (KONCEPCJA, punkt 8.1).
// Miejsce wskazuje użytkownik; czas w nagraniu nie ma wpływu na kolejność.
import type { GameEvent, MatchSet, Rotation, Score } from '../types';
import type { Id } from '../utils/ids';
import { findPointWarnings } from './pointWarnings';
import { replaySet } from './replay';
import type { Rally, SetReplay } from './replay';
import { insertAt, isGameEvent } from './timeline';
import type { Place } from './timeline';

// Miejsca w akcji od najwcześniejszego. Zagrywka i przyjęcie zawsze zaczynają
// akcję, więc przed nimi miejsca nie ma. Nie ma go też między zdarzeniem a jego
// korektą rotacji, bo korekta dotyczy tego zdarzenia. Zmiany zawodników po akcji
// należą już do następnej, więc koniec akcji jest przed nimi.
export function rallyPlaces(rallies: Rally[], index: number): Place[] {
  const { entries } = rallies[index];
  const [first] = entries;
  const isFixedStart =
    first.kind === 'event' && (first.actionId === 'serve' || first.actionId === 'reception');
  const lastEvent = entries.findLastIndex(isGameEvent);
  const nextSubstitution = entries.findIndex(
    ({ kind }, i) => kind === 'substitution' && i > lastEvent
  );
  const own = nextSubstitution < 0 ? entries : entries.slice(0, nextSubstitution);
  return [
    ...own
      .filter(
        ({ kind }, i) =>
          kind !== 'rotation' && kind !== 'substitution' && !(i === 0 && isFixedStart)
      )
      .map((entry) => entry.id),
    entries[nextSubstitution]?.id ?? rallies[index + 1]?.id ?? null,
  ];
}

// Domyślnie tuż przed punktem, bo po nim w akcji nic się już nie dzieje.
export function defaultPlace(replay: SetReplay, index: number): Place {
  const places = rallyPlaces(replay.rallies, index);
  const scoring = replay.rallies[index].entries.find(
    (entry) => replay.contexts.get(entry.id)?.point
  );
  return places.find((place) => place !== null && place === scoring?.id) ?? places.at(-1) ?? null;
}

// Set taki, jaki był w wybranym miejscu, razem ze szkicem nowej akcji.
export function setAtPlace(set: MatchSet, place: Place, draft: GameEvent[] = []): MatchSet {
  const index = place === null ? -1 : set.timeline.findIndex(({ id }) => id === place);
  const earlier = index < 0 ? set.timeline : set.timeline.slice(0, index);
  return { ...set, timeline: [...earlier, ...draft] };
}

export interface InsertionPlan {
  replay: SetReplay; // set po wstawieniu
  rallyNumbers: number[]; // akcje, do których trafią wstawione zdarzenia
  startsRally: boolean; // wstawione zdarzenia zaczynają własną akcję
  isOutside: boolean; // zdarzenie nie trafi do wybranej akcji
  isSplit: boolean; // wybrana akcja podzieli się na dwie
  // "Punkt" lub "Błąd przeciwnika", który przez dodany punkt przejdzie do nowej akcji
  movedOpponentEvent: GameEvent | null;
  // późniejsze zdarzenie, które dołączy do wstawionej akcji
  joinedEvent: GameEvent | null;
  hasDoublePoint: boolean; // powstanie nowe ostrzeżenie o dwóch punktach w akcji
  score: { from: Score; to: Score };
  renumbered: { from: number; to: number } | null; // pierwsza późniejsza akcja
  rotation: { from: Rotation; to: Rotation } | null; // pierwsza zmiana w późniejszych
}

// Co się zmieni po wstawieniu. Niczego nie zapisuje: porównuje set przeliczony
// przed i po. targetRallyId to akcja, do której dodajemy; null: cała nowa akcja.
export function planInsertion(
  set: MatchSet,
  place: Place,
  events: GameEvent[],
  targetRallyId: Id | null
): InsertionPlan | null {
  const timeline = insertAt(set.timeline, place, events);
  if (!timeline || events.length === 0) {
    return null;
  }

  const before = replaySet(set);
  const after = replaySet({ ...set, timeline });
  const numberAfter = (event: GameEvent) => after.contexts.get(event.id)!.rallyNumber;

  const rallyNumbers = [...new Set(events.map(numberAfter))];
  const targetIndex = before.rallies.findIndex(({ id }) => id === targetRallyId);
  const target = before.rallies[targetIndex]?.entries.filter(isGameEvent) ?? [];
  const targetNumbers = new Set(target.map(numberAfter));

  const start = place === null ? set.timeline.length : set.timeline.findIndex(({ id }) => id === place);
  const later = set.timeline.slice(start).filter(isGameEvent);
  const nextRallyEvent = later.find((event) => !target.includes(event));
  const moved = target.find((event) => later.includes(event) && !rallyNumbers.includes(numberAfter(event)));

  const known = new Set(findPointWarnings(before).map(({ key }) => key));
  const rotated = later.find(
    ({ id }) => before.contexts.get(id)?.rotation !== after.contexts.get(id)?.rotation
  );
  const numbers = nextRallyEvent && {
    from: before.contexts.get(nextRallyEvent.id)!.rallyNumber,
    to: numberAfter(nextRallyEvent),
  };

  return {
    replay: after,
    rallyNumbers,
    startsRally: after.rallies.some(({ id }) => id === events[0].id),
    isOutside: target.length > 0 && !rallyNumbers.some((number) => targetNumbers.has(number)),
    isSplit: targetNumbers.size > 1,
    movedOpponentEvent: moved?.kind === 'opponent' ? moved : null,
    joinedEvent:
      targetRallyId === null
        ? (later.find((event) => rallyNumbers.includes(numberAfter(event))) ?? null)
        : null,
    hasDoublePoint: findPointWarnings(after).some(
      ({ kind, key }) => kind === 'double' && !known.has(key)
    ),
    score: { from: before.score, to: after.score },
    renumbered: numbers && numbers.from !== numbers.to ? numbers : null,
    rotation: rotated
      ? {
          from: before.contexts.get(rotated.id)!.rotation!,
          to: after.contexts.get(rotated.id)!.rotation!,
        }
      : null,
  };
}

// Czy szkic nowej akcji może zacząć się od tego zdarzenia. Inne zdarzenia
// dołączyłyby do poprzedniej akcji, zamiast utworzyć własną.
export function canStartRally(
  set: MatchSet,
  place: Place,
  event: Pick<GameEvent, 'kind'> & { actionId?: string }
): boolean {
  if (event.kind === 'event') {
    return event.actionId === 'serve' || event.actionId === 'reception';
  }
  const previous = replaySet(setAtPlace(set, place)).rallies.at(-1);
  return !previous || previous.number === 0 || previous.hasPoint;
}
