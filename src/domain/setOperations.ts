// Operacje na secie. Każda zwraca nowy set i zapisuje, jak ją cofnąć.
// Gdy operacji nie wolno wykonać, zwracany jest ten sam set.
import type {
  GameEvent,
  Match,
  MatchPlayer,
  MatchSet,
  OpponentEvent,
  Rotation,
  Score,
  SetConfig,
  SetState,
  Substitution,
  TeamSide,
  TimelineEntry,
  UndoStep,
  VideoMark,
  VolleyballEvent,
} from '../types';
import { setAtPlace } from './insertion';
import { automaticAttackZone } from './attackZone';
import { automaticReceptionZone } from './receptionZone';
import { findConfigProblem, findSubstitutionProblem } from './lineup';
import { DEFAULT_GAME_SYSTEM } from '../data/gameSystems';
import type { AttackTypeId } from '../data/mockData';
import { replaySet } from './replay';
import { rolesInSet } from './roles';
import { RULES_VERSION } from './scoring';
import { insertAt, isGameEvent } from './timeline';
import type { Place } from './timeline';
import { newId } from '../utils/ids';
import type { Id } from '../utils/ids';

const MAX_UNDO_STEPS = 100;

export function createSet(number: number): MatchSet {
  return {
    id: newId(),
    number,
    recordings: [],
    roles: {},
    config: null,
    status: 'in_progress',
    officialScore: null,
    timeline: [],
    undo: [],
  };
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
  const entry: GameEvent = { ...event, id: newId(), isFavorite: false };
  return apply(set, 'dodanie zdarzenia', { timeline: [...set.timeline, entry] });
}

// Wstawia zdarzenia w podane miejsce jako jeden krok cofania. Reszta historii
// i ręczne korekty zostają w tej samej kolejności.
export function insertEvents(
  set: MatchSet,
  place: Place,
  events: GameEvent[],
  label: string
): MatchSet {
  const timeline = insertAt(set.timeline, place, events);
  return isOpen(set) && set.config && timeline && events.length > 0
    ? apply(set, label, { timeline })
    : set;
}

// Zmiana zawodnika w podanym miejscu: przed akcją o tym ID albo (null) na końcu.
// Podwójna zmiana to dwie takie operacje. Zdarzeń i wyniku nie rusza.
export function addSubstitution(
  set: MatchSet,
  place: Place,
  substitution: Omit<Substitution, 'kind' | 'id'>
): MatchSet {
  const timeline = insertAt(set.timeline, place, [
    { kind: 'substitution', id: newId(), ...substitution },
  ]);
  const { activeConfig } = replaySet(setAtPlace(set, place));
  return isOpen(set) && timeline && !findSubstitutionProblem(activeConfig, substitution)
    ? apply(set, 'zmiana zawodnika', { timeline })
    : set;
}

function replaceEntry(
  set: MatchSet,
  entryId: Id,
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

// Sytuacja, w której znalazłoby się zdarzenie dodane teraz na końcu historii albo
// zapisane w miejscu edytowanego. Niczego nie zmienia.
function preview(
  set: MatchSet,
  eventId: Id | null,
  action: Pick<VolleyballEvent, 'playerId' | 'actionId' | 'resultId'>
) {
  const event = { ...action, attackTypeId: null };
  const next =
    eventId === null
      ? addEvent(set, { kind: 'event', video: null, ...event })
      : updateEvent(set, eventId, event);
  const id = eventId ?? next.timeline.at(-1)?.id;
  return { next, context: id ? replaySet(next).contexts.get(id) : undefined };
}

// Jaki rodzaj dostałby automatycznie atak.
export function previewAttackType(set: MatchSet, eventId: Id | null): AttackTypeId | null {
  const attack = { playerId: 'team', actionId: 'attack', resultId: 'defended' } as const;
  return preview(set, eventId, attack).context?.attackType || null;
}

// To samo dla strefy ataku, gdyby atakował podany zawodnik.
export const previewAttackZone = (set: MatchSet, eventId: Id | null, playerId: Id | 'team') =>
  previewZone(set, eventId, { playerId, actionId: 'attack', resultId: 'defended' });

// To samo dla przyjęcia.
export const previewReceptionZone = (set: MatchSet, eventId: Id | null, playerId: Id | 'team') =>
  previewZone(set, eventId, { playerId, actionId: 'reception', resultId: 'positive' });

function previewZone(
  set: MatchSet,
  eventId: Id | null,
  action: Pick<VolleyballEvent, 'playerId' | 'actionId' | 'resultId'>
): Rotation | null {
  const { next, context } = preview(set, eventId, action);
  const automatic = action.actionId === 'attack' ? automaticAttackZone : automaticReceptionZone;
  return context ? automatic(action.playerId, context, rolesInSet(next), next.config) : null;
}

// Edycja zmienia czas tylko wtedy, gdy podano `video`: moment w nagraniu albo
// null, czyli usunięcie czasu. Całość to jeden krok cofania.
export function updateEvent(
  set: MatchSet,
  eventId: Id,
  changes: Pick<
    VolleyballEvent,
    'playerId' | 'actionId' | 'resultId' | 'attackTypeId' | 'attackZone' | 'receptionZone'
  >,
  video?: VideoMark | null
): MatchSet {
  return replaceEntry(set, eventId, 'edycja zdarzenia', (event) => {
    if (event.kind !== 'event') {
      return event;
    }
    // Bez podanej strefy wraca automatyczna, np. gdy atak zmienia się w inną akcję.
    const { attackZone: _attackZone, receptionZone: _receptionZone, ...kept } = event;
    return { ...kept, ...changes, ...(video !== undefined && { video }) };
  });
}

export function updateOpponentEvent(
  set: MatchSet,
  eventId: Id,
  type: OpponentEvent['type'],
  video?: VideoMark | null
): MatchSet {
  return replaceEntry(set, eventId, 'edycja zdarzenia', (event) =>
    event.kind === 'opponent' ? { ...event, type, ...(video !== undefined && { video }) } : event
  );
}

export function toggleFavorite(set: MatchSet, eventId: Id): MatchSet {
  return replaceEntry(set, eventId, 'zmiana wyróżnienia', (event) => ({
    ...event,
    isFavorite: !event.isFavorite,
  }));
}

// Usuwa zdarzenie, korektę albo zmianę zawodnika. Korekta rotacji zostaje, gdy znika zdarzenie,
// przy którym ją wykonano: to osobna operacja i działa dalej od swojego miejsca.
export function removeEntry(set: MatchSet, entryId: Id): MatchSet {
  const entry = set.timeline.find((item) => item.id === entryId);
  if (!isOpen(set) || !entry) {
    return set;
  }
  const label = isGameEvent(entry)
    ? 'usunięcie zdarzenia'
    : entry.kind === 'substitution'
      ? 'usunięcie zmiany'
      : 'usunięcie korekty';
  return apply(set, label, {
    timeline: set.timeline.filter((item) => item.id !== entryId),
  });
}

export interface RallyRemoval {
  rallyNumber: number;
  eventIds: Id[];
  correctionCount: number; // korekty ręczne, które zostaną w historii
  // Następna akcja połączy się z poprzednią, bo sama nie ma zagrywki ani
  // przyjęcia, a w poprzedniej nie padł punkt.
  merge: { next: number; previous: number } | null;
}

// Co się stanie po usunięciu akcji. Akcje są wyliczane, więc ustalamy
// wydarzenia jednej z nich, a nowe granice odczytujemy z przeliczonego seta.
export function planRallyRemoval(set: MatchSet, rallyId: Id): RallyRemoval | null {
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
    correctionCount: rally.entries.filter(({ kind }) => kind === 'rotation' || kind === 'score')
      .length,
    merge: isMerged ? { next: next.number, previous: previous.number } : null,
  };
}

function withoutEntries(set: MatchSet, ids: Id[]): TimelineEntry[] {
  return set.timeline.filter((entry) => !ids.includes(entry.id));
}

// Usuwa wydarzenia jednej akcji jako jeden krok cofania. Korekty ręczne
// zostają, tak samo jak przy usuwaniu pojedynczego zdarzenia.
export function removeRally(set: MatchSet, rallyId: Id): MatchSet {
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
  eventId: Id | null = null
): MatchSet {
  const replay = replaySet(set);
  if (!isOpen(set) || replay.rotation === null) {
    return set;
  }

  const id = newId();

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
  const last = set.timeline.findLast(
    (entry) => entry.kind !== 'score' && entry.kind !== 'substitution'
  );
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
    timeline: [...set.timeline, { kind: 'score', id: newId(), team, delta }],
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

export function createMatch(team: Match['team'], players: MatchPlayer[]): Match {
  const set = createSet(1);
  return {
    id: newId(),
    rulesVersion: RULES_VERSION,
    team,
    date: null,
    opponent: null,
    competition: null,
    gameSystem: DEFAULT_GAME_SYSTEM,
    players,
    sets: [set],
    currentSetId: set.id,
  };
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
  setId: Id,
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
  const set = createSet(match.sets.length + 1);
  return { ...match, sets: [...match.sets, set], currentSetId: set.id };
}

// Zakończony mecz znika z ekranu rejestrowania, dopóki nie otworzy się go ponownie.
// Set w toku trzeba najpierw zakończyć, żeby mecz miał pełny wynik.
export function finishMatch(match: Match): Match {
  return canAddSet(match) ? { ...match, isFinished: true } : match;
}

export function reopenMatch(match: Match): Match {
  const { isFinished: _isFinished, ...open } = match;
  return open;
}

// Usunąć można tylko ostatni set, w którym nic jeszcze nie zapisano
// i do którego nie dodano nagrań.
export function canRemoveSet(match: Match, setId: Id): boolean {
  const last = match.sets.at(-1);
  return (
    match.sets.length > 1 &&
    last?.id === setId &&
    last.status === 'in_progress' &&
    last.timeline.length === 0 &&
    last.recordings.every((recording) => recording.isRemoved)
  );
}

export function removeSet(match: Match, setId: Id): Match {
  if (!canRemoveSet(match, setId)) {
    return match;
  }
  const sets = match.sets.slice(0, -1);
  return { ...match, sets, currentSetId: sets[sets.length - 1].id };
}

// Zawodników z ustawienia, libero i zmian nie można usunąć ze składu meczowego.
export function playersInLineups(match: Match): Set<Id> {
  return new Set(
    match.sets.flatMap(({ config, timeline }) => [
      ...Object.values(config?.lineup ?? {}),
      ...(config?.libero ? [config.libero.playerId] : []),
      ...timeline.flatMap((entry) =>
        entry.kind === 'substitution' ? [entry.outId, entry.inId] : []
      ),
    ])
  );
}
