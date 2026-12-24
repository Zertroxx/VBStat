// Operacje na secie. Każda zwraca nowy set i zapisuje, jak ją cofnąć.
// Gdy operacji nie wolno wykonać, zwracany jest ten sam set.
import type {
  GameEvent,
  Match,
  MatchSet,
  OpponentEvent,
  Rotation,
  Score,
  SetConfig,
  SetState,
  TeamSide,
  TimelineEntry,
  UndoStep,
  VideoMark,
  VolleyballEvent,
} from '../types';
import { findConfigProblem } from './lineup';
import { replaySet } from './replay';

const MAX_UNDO_STEPS = 100;

export function createSet(id: number, number: number): MatchSet {
  return {
    id,
    number,
    recordings: [],
    config: null,
    status: 'in_progress',
    officialScore: null,
    timeline: [],
    undo: [],
  };
}

// ID oparte na czasie, ale zawsze większe od istniejących, także w historii
// cofania. Dwie szybkie operacje w tej samej milisekundzie nie dostaną tego samego.
function nextEntryId(set: MatchSet): number {
  const used = [...set.timeline, ...set.undo.flatMap((step) => step.timeline.removed)];
  return used.reduce((id, entry) => Math.max(id, entry.id + 1), Date.now());
}

function isGameEvent(entry: TimelineEntry): entry is GameEvent {
  return entry.kind === 'event' || entry.kind === 'opponent';
}

// Porównuje historię przed i po operacji; zapamiętuje tylko zmieniony fragment.
function describeUndo(before: SetState, after: SetState, label: string): UndoStep {
  const a = before.timeline;
  const b = after.timeline;
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start += 1;
  }
  let end = 0;
  while (
    end < a.length - start &&
    end < b.length - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  ) {
    end += 1;
  }

  return {
    label,
    config: before.config,
    status: before.status,
    officialScore: before.officialScore,
    timeline: {
      start,
      added: b.length - start - end,
      removed: a.slice(start, a.length - end),
    },
  };
}

function apply(set: MatchSet, label: string, changes: Partial<SetState>): MatchSet {
  const next = { ...set, ...changes };
  return {
    ...next,
    undo: [...set.undo, describeUndo(set, next, label)].slice(-MAX_UNDO_STEPS),
  };
}

export function undoLast(set: MatchSet): MatchSet {
  const step = set.undo.at(-1);
  if (!step) {
    return set;
  }

  const timeline = [...set.timeline];
  timeline.splice(step.timeline.start, step.timeline.added, ...step.timeline.removed);

  return {
    ...set,
    config: step.config,
    status: step.status,
    officialScore: step.officialScore,
    timeline,
    undo: set.undo.slice(0, -1),
  };
}

// Zakończony set trzeba najpierw otworzyć ponownie.
function isOpen(set: MatchSet): boolean {
  return set.status === 'in_progress';
}

// --- Konfiguracja ---

export function configureSet(set: MatchSet, config: SetConfig): MatchSet {
  if (!isOpen(set) || findConfigProblem(config)) {
    return set;
  }
  return apply(set, 'konfiguracja seta', { config });
}

// --- Zdarzenia ---

export type NewGameEvent =
  | Omit<VolleyballEvent, 'id' | 'isFavorite'>
  | Omit<OpponentEvent, 'id' | 'isFavorite'>;

export function addEvent(set: MatchSet, event: NewGameEvent): MatchSet {
  if (!isOpen(set) || !set.config) {
    return set;
  }
  const entry: GameEvent = { ...event, id: nextEntryId(set), isFavorite: false };
  return apply(set, 'dodanie zdarzenia', { timeline: [...set.timeline, entry] });
}

function replaceEntry(
  set: MatchSet,
  entryId: number,
  label: string,
  change: (event: GameEvent) => GameEvent
): MatchSet {
  const exists = set.timeline.some((entry) => entry.id === entryId && isGameEvent(entry));
  if (!isOpen(set) || !exists) {
    return set;
  }
  return apply(set, label, {
    timeline: set.timeline.map((entry) =>
      entry.id === entryId && isGameEvent(entry) ? change(entry) : entry
    ),
  });
}

// Edycja zmienia czas tylko wtedy, gdy podano `video`: moment w nagraniu albo
// null, czyli usunięcie czasu. Całość to jeden krok cofania.
export function updateEvent(
  set: MatchSet,
  eventId: number,
  changes: Pick<VolleyballEvent, 'playerId' | 'actionId' | 'resultId' | 'attackTypeId'>,
  video?: VideoMark | null
): MatchSet {
  return replaceEntry(set, eventId, 'edycja zdarzenia', (event) =>
    event.kind === 'event' ? { ...event, ...changes, ...(video !== undefined && { video }) } : event
  );
}

export function updateOpponentEvent(
  set: MatchSet,
  eventId: number,
  type: OpponentEvent['type'],
  video?: VideoMark | null
): MatchSet {
  return replaceEntry(set, eventId, 'edycja zdarzenia', (event) =>
    event.kind === 'opponent' ? { ...event, type, ...(video !== undefined && { video }) } : event
  );
}

export function toggleFavorite(set: MatchSet, eventId: number): MatchSet {
  return replaceEntry(set, eventId, 'zmiana wyróżnienia', (event) => ({
    ...event,
    isFavorite: !event.isFavorite,
  }));
}

// Usuwa zdarzenie albo korektę. Korekta rotacji zostaje, gdy znika zdarzenie,
// przy którym ją wykonano: to osobna operacja i działa dalej od swojego miejsca.
export function removeEntry(set: MatchSet, entryId: number): MatchSet {
  const entry = set.timeline.find((item) => item.id === entryId);
  if (!isOpen(set) || !entry) {
    return set;
  }
  return apply(set, isGameEvent(entry) ? 'usunięcie zdarzenia' : 'usunięcie korekty', {
    timeline: set.timeline.filter((item) => item.id !== entryId),
  });
}

export interface RallyRemoval {
  rallyNumber: number;
  eventIds: number[];
  correctionCount: number; // korekty ręczne, które zostaną w historii
  // Następna akcja połączy się z poprzednią, bo sama nie ma zagrywki ani
  // przyjęcia, a w poprzedniej nie padł punkt.
  merge: { next: number; previous: number } | null;
}

// Co się stanie po usunięciu akcji. Akcje są wyliczane, więc ustalamy
// wydarzenia jednej z nich, a nowe granice odczytujemy z przeliczonego seta.
export function planRallyRemoval(set: MatchSet, rallyId: number): RallyRemoval | null {
  const { rallies } = replaySet(set);
  const index = rallies.findIndex((rally) => rally.id === rallyId);
  const rally = rallies[index];
  if (!rally || rally.number === 0) {
    return null; // same korekty przed pierwszą akcją
  }

  const eventIds = rally.entries.filter(isGameEvent).map((entry) => entry.id);
  const next = rallies[index + 1];
  const previous = rallies[index - 1];
  const after = replaySet({ ...set, timeline: withoutEntries(set, eventIds) }).rallies;
  const isMerged = next && previous && !after.some((item) => item.id === next.id);

  return {
    rallyNumber: rally.number,
    eventIds,
    correctionCount: rally.entries.length - eventIds.length,
    merge: isMerged ? { next: next.number, previous: previous.number } : null,
  };
}

function withoutEntries(set: MatchSet, ids: number[]): TimelineEntry[] {
  return set.timeline.filter((entry) => !ids.includes(entry.id));
}

// Usuwa wydarzenia jednej akcji jako jeden krok cofania. Korekty ręczne
// zostają, tak samo jak przy usuwaniu pojedynczego zdarzenia.
export function removeRally(set: MatchSet, rallyId: number): MatchSet {
  const plan = planRallyRemoval(set, rallyId);
  return isOpen(set) && plan
    ? apply(set, 'usunięcie akcji', { timeline: withoutEntries(set, plan.eventIds) })
    : set;
}

// --- Korekty ręczne ---

// Ustawia rotację przy edytowanym zdarzeniu (eventId) albo, gdy eventId to null,
// przy ostatnio zapisanym (KONCEPCJA, punkt 9.4).
export function correctRotation(
  set: MatchSet,
  change: (rotation: Rotation) => Rotation,
  eventId: number | null = null
): MatchSet {
  const replay = replaySet(set);
  if (!isOpen(set) || replay.rotation === null) {
    return set;
  }

  const id = nextEntryId(set);

  if (eventId !== null) {
    const context = replay.contexts.get(eventId);
    if (!context || context.rotation === null) {
      return set;
    }
    // Wstawiamy za zdarzeniem i za jego wcześniejszymi korektami.
    const index = set.timeline.findLastIndex(
      (entry) =>
        entry.id === eventId || (entry.kind === 'rotation' && entry.eventId === eventId)
    );
    return apply(set, 'korekta rotacji', {
      timeline: set.timeline.toSpliced(index + 1, 0, {
        kind: 'rotation',
        id,
        rotation: change(context.rotation),
        eventId,
        lastServerId: context.lastServerId,
      }),
    });
  }

  // Jeśli za ostatnim zdarzeniem jest korekta po usuniętym zdarzeniu, nowa
  // korekta poprawia ją, a nie to zdarzenie.
  const last = set.timeline.findLast((entry) => entry.kind !== 'score');
  const lastEvent = set.timeline.findLast(isGameEvent);
  const targetId = last?.kind === 'rotation' ? last.eventId : last?.id;

  return apply(set, 'korekta rotacji', {
    timeline: [
      ...set.timeline,
      {
        kind: 'rotation',
        id,
        rotation: change(replay.rotation),
        eventId: lastEvent && lastEvent.id === targetId ? lastEvent.id : null,
        lastServerId: replay.lastServerId,
      },
    ],
  });
}

export function correctScore(set: MatchSet, team: TeamSide, delta: 1 | -1): MatchSet {
  if (!isOpen(set) || !set.config || replaySet(set).score[team] + delta < 0) {
    return set;
  }
  return apply(set, 'korekta wyniku', {
    timeline: [...set.timeline, { kind: 'score', id: nextEntryId(set), team, delta }],
  });
}

// --- Zakończenie i ponowne otwarcie ---

export function isValidScore(score: Score): boolean {
  return [score.us, score.opponent].every(
    (points) => Number.isInteger(points) && points >= 0
  );
}

export function finishSet(set: MatchSet, officialScore: Score): MatchSet {
  if (!isOpen(set) || !set.config || !isValidScore(officialScore)) {
    return set;
  }
  return apply(set, 'zakończenie seta', { status: 'finished', officialScore });
}

// Wpisany wynik zostaje jako podpowiedź przy kolejnym zakończeniu.
export function reopenSet(set: MatchSet): MatchSet {
  return isOpen(set)
    ? set
    : apply(set, 'ponowne otwarcie seta', { status: 'in_progress' });
}

// --- Mecz ---

export function createMatch(activePlayers: number[]): Match {
  return { activePlayers, sets: [createSet(1, 1)], currentSetId: 1 };
}

// Czy w meczu nic jeszcze nie zapisano, więc nie ma czego stracić.
export function isEmptyMatch(match: Match): boolean {
  return match.sets.every(
    (set) =>
      set.config === null &&
      set.timeline.length === 0 &&
      set.undo.length === 0 &&
      set.recordings.length === 0
  );
}

export function updateSet(
  match: Match,
  setId: number,
  change: (set: MatchSet) => MatchSet
): Match {
  return {
    ...match,
    sets: match.sets.map((set) => (set.id === setId ? change(set) : set)),
  };
}

// Kolejny set można dodać, gdy wszystkie poprzednie są zakończone.
export function canAddSet(match: Match): boolean {
  return match.sets.every((set) => set.status === 'finished');
}

export function addSet(match: Match): Match {
  if (!canAddSet(match)) {
    return match;
  }
  const id = Math.max(0, ...match.sets.map((set) => set.id)) + 1;
  const set = createSet(id, match.sets.length + 1);
  return { ...match, sets: [...match.sets, set], currentSetId: id };
}

// Usunąć można tylko ostatni set, w którym nic jeszcze nie zapisano
// i do którego nie dodano nagrań.
export function canRemoveSet(match: Match, setId: number): boolean {
  const last = match.sets.at(-1);
  return (
    match.sets.length > 1 &&
    last?.id === setId &&
    last.status === 'in_progress' &&
    last.timeline.length === 0 &&
    last.recordings.every((recording) => recording.isRemoved)
  );
}

export function removeSet(match: Match, setId: number): Match {
  if (!canRemoveSet(match, setId)) {
    return match;
  }
  const sets = match.sets.slice(0, -1);
  return { ...match, sets, currentSetId: sets[sets.length - 1].id };
}

// Zawodników z ustawienia lub libero nie można usunąć ze składu meczowego.
export function playersInLineups(match: Match): Set<number> {
  return new Set(
    match.sets.flatMap(({ config }) => [
      ...Object.values(config?.lineup ?? {}),
      ...(config?.libero ? [config.libero.playerId] : []),
    ])
  );
}
