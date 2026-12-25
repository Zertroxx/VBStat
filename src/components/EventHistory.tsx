import { Fragment, useContext, useEffect, useRef, useState } from 'react';
import { rallyPlaces } from '../domain/insertion';
import type { PointWarning } from '../domain/pointWarnings';
import type { Rally, SetReplay } from '../domain/replay';
import type { ServeHint } from '../domain/serveHints';
import { isGameEvent, isSubstitution } from '../domain/timeline';
import type { Place } from '../domain/timeline';
import type { GameEvent, Recording, Substitution, TimelineEntry, VideoMark } from '../types';
import { describeEvent, describeServeHint, formatPoints, formatScore } from '../utils/eventDisplay';
import CorrectionRow from './CorrectionRow';
import EventRow from './EventRow';
import SubstitutionRow from './SubstitutionRow';
import type { Id } from '../utils/ids';
import { PlayerNamesContext } from '../utils/playerNames';

// Trwające dodawanie: zdarzenia do wybranej akcji, całej nowej akcji albo zmiany
// zawodnika (na końcu historii miejscem jest null).
export type Insertion =
  | { kind: 'event'; rallyId: Id; place: Place }
  | { kind: 'rally'; place: Place; draft: GameEvent[] }
  | { kind: 'substitution'; place: Place };

interface EventHistoryProps {
  replay: SetReplay;
  pointWarnings: PointWarning[];
  serveHints: ServeHint[];
  recordings: Recording[];
  editingEventId: Id | null;
  insertion: Insertion | null;
  draftReplay: SetReplay | null; // set razem ze szkicem nowej akcji
  isLocked: boolean; // set zakończony, bez konfiguracji albo trwa szkic akcji
  canSubstitute: boolean; // podano ustawienie w strefach
  onInsertEvent: (rallyId: Id) => void;
  onChoosePlace: (place: Place) => void;
  onInsertRally: (place: Place) => void;
  onInsertSubstitution: (place: Place) => void;
  onEditEvent: (event: GameEvent) => void;
  onDeleteEntry: (entryId: Id) => void;
  onDeleteRally: (rallyId: Id) => void;
  onToggleFavorite: (eventId: Id) => void;
  onShowMoment: (video: VideoMark) => void;
}

// Czy wynik zmienił się w tej akcji. Jeśli nie, na belce jest szary.
function changesScore(rally: Rally): boolean {
  return rally.hasPoint || rally.entries.some((entry) => entry.kind === 'score');
}

// Zmiany po ostatnim zdarzeniu akcji dotyczą już następnej, więc pokazujemy je
// między akcjami, a resztę wpisów w środku.
function splitEntries({ entries }: Rally) {
  const lastEvent = entries.findLastIndex(isGameEvent);
  return {
    inside: entries.filter((entry, index) => index <= lastEvent || !isSubstitution(entry)),
    after: entries.slice(lastEvent + 1).filter(isSubstitution),
  };
}

// Historia seta: zdarzenia i korekty pogrupowane w akcje, które można zwijać.
// Najnowsze są na górze. Odwracamy tylko wyświetlanie, a nie zapisaną historię.
function EventHistory({
  replay,
  pointWarnings,
  serveHints,
  recordings,
  editingEventId,
  insertion,
  draftReplay,
  isLocked,
  canSubstitute,
  onInsertEvent,
  onChoosePlace,
  onInsertRally,
  onInsertSubstitution,
  onEditEvent,
  onDeleteEntry,
  onDeleteRally,
  onToggleFavorite,
  onShowMoment,
}: EventHistoryProps) {
  const playerName = useContext(PlayerNamesContext);
  // Klucz to ID akcji, wartość true oznacza akcję zwiniętą.
  const [collapsedActions, setCollapsedActions] = useState<Record<Id, boolean>>({});

  const { rallies, contexts, rotationChanges, substitutionProblems } = replay;

  function entryLabel(entry: TimelineEntry): string {
    if (entry.kind === 'event') {
      return describeEvent(entry, playerName).action;
    }
    if (entry.kind === 'substitution') {
      return 'Zmiana';
    }
    return entry.kind === 'opponent' ? describeEvent(entry, playerName).result : 'Korekta';
  }

  // Przyciski z miejscami, w które można dodać zdarzenie do wybranej akcji.
  function placeButton(entries: TimelineEntry[], place: Place) {
    const index = entries.findIndex(({ id }) => id === place);
    const previous = entries[index - 1];
    const next = entries[index];
    const label = !next
      ? 'Na końcu akcji'
      : previous
        ? `Między: ${entryLabel(previous)} i ${entryLabel(next)}`
        : 'Na początku akcji';
    const isChosen = insertion?.kind === 'event' && insertion.place === place;
    return (
      <button
        key={`place-${place ?? 'end'}`}
        className={`insertion-place ${isChosen ? 'selected' : ''}`}
        aria-pressed={isChosen}
        onClick={() => onChoosePlace(place)}
      >
        {isChosen ? `▸ Tu trafi nowe zdarzenie · ${label}` : `＋ ${label}`}
      </button>
    );
  }

  function substitutionRow(entry: Substitution) {
    return (
      <SubstitutionRow
        key={entry.id}
        entry={entry}
        problem={substitutionProblems.get(entry.id)}
        isLocked={isLocked}
        onDelete={onDeleteEntry}
      />
    );
  }

  // Miejsce między akcjami: przyciski albo szkic wstawianej tam akcji.
  function rallyGap(place: Place, where: string) {
    if (insertion?.kind === 'substitution' && insertion.place === place) {
      return <p className="insertion-place selected">▸ Tu trafi zmiana zawodnika</p>;
    }
    if (insertion?.kind === 'rally' && insertion.place === place) {
      return (
        <div className="action-group draft">
          <div className="action-group-header draft-header">
            <strong>Nowa akcja</strong>
            <span>
              {insertion.draft.length === 0
                ? 'Szkic: dodaj pierwsze zdarzenie w panelu'
                : 'Szkic, jeszcze niezapisany'}
            </span>
          </div>
          <div className="action-group-events">
            {insertion.draft.toReversed().map((event) => (
              <EventRow
                key={event.id}
                event={event}
                context={draftReplay?.contexts.get(event.id)}
                recordings={recordings}
                isLocked
                isEditing={false}
                onEdit={onEditEvent}
                onDelete={onDeleteEntry}
                onToggleFavorite={onToggleFavorite}
                onShowMoment={onShowMoment}
              />
            ))}
          </div>
        </div>
      );
    }
    return insertion || isLocked ? null : (
      <div className="insertion-gaps">
        <button
          className="insertion-gap"
          aria-label={`Nowa akcja ${where}`}
          onClick={() => onInsertRally(place)}
        >
          ＋ Nowa akcja
        </button>
        {canSubstitute && (
          <button
            className="insertion-gap"
            aria-label={`Zmiana zawodnika ${where}`}
            onClick={() => onInsertSubstitution(place)}
          >
            ＋ Zmiana zawodnika
          </button>
        )}
      </div>
    );
  }

  // Lista ma własne przewijanie, więc po dodaniu wpisu wracamy na jej początek.
  const listRef = useRef<HTMLDivElement>(null);
  const lastEntryId = rallies.at(-1)?.entries.at(-1)?.id;
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = 0;
    }
  }, [lastEntryId]);

  return (
    <div className="history">
      <h2>Historia akcji ({contexts.size})</h2>

      {rallies.length === 0 ? (
        <p>Nie zarejestrowano jeszcze żadnych akcji.</p>
      ) : (
        <div className="event-list" ref={listRef}>
          <div className="event-header">
            <span>Czas</span>
            <span>Rot.</span>
            <span>Zawodnik</span>
            <span>Akcja</span>
            <span>Wynik / szczegół</span>
            <span></span>
          </div>
          {rallies
            .map((rally, index) => {
              const next = rallies[index + 1];
              const isTarget = insertion?.kind === 'event' && insertion.rallyId === rally.id;
              const { inside, after } = splitEntries(rally);
              const places = isTarget ? rallyPlaces(rallies, index) : [];

              return (
                <Fragment key={rally.id}>
                  {next &&
                    rallyGap(
                      next.id,
                      rally.number === 0
                        ? `przed akcją ${next.number}`
                        : `między akcją ${rally.number} a ${next.number}`
                    )}
                  {after.toReversed().map(substitutionRow)}
                  {inside.length > 0 && (
                  <div className={`action-group ${isTarget ? 'target' : ''}`}>
                    <div className="action-group-header">
                      <button
                        className="action-group-toggle"
                        aria-expanded={!collapsedActions[rally.id]}
                        onClick={() =>
                          setCollapsedActions((current) => ({
                            ...current,
                            [rally.id]: !current[rally.id],
                          }))
                        }
                      >
                        <strong>
                          {rally.number === 0 ? 'Przed pierwszą akcją' : `Akcja ${rally.number}`}
                        </strong>{' '}
                        <span
                          className={`rally-score ${changesScore(rally) ? '' : 'unchanged'}`}
                          title="Wynik po tej akcji (my : przeciwnik)"
                        >
                          {formatScore(rally.scoreAfter)}
                        </span>{' '}
                        {pointWarnings
                          .filter((warning) => warning.rallyId === rally.id)
                          .map((warning) => (
                            <span key={warning.key} className="rally-warning">
                              ⚠{' '}
                              {warning.kind === 'double'
                                ? formatPoints(warning.events.length)
                                : 'Możliwy podwójny punkt'}
                            </span>
                          ))}
                        {serveHints
                          .filter((hint) => hint.rallyId === rally.id)
                          .map((hint) => (
                            <span key={hint.kind} className="rally-hint" title={describeServeHint(hint, playerName)}>
                              ⓘ Sprawdź zagrywkę
                            </span>
                          ))}
                        <span className="rally-count">
                          Liczba wpisów: {inside.length}
                          {collapsedActions[rally.id] ? '  + ' : '  − '}
                        </span>
                      </button>
                      {rally.number > 0 && (
                        <div className="event-actions">
                          <button
                            disabled={isLocked}
                            onClick={() => {
                              setCollapsedActions((current) => ({ ...current, [rally.id]: false }));
                              onInsertEvent(rally.id);
                            }}
                            title="Dodaj zdarzenie do tej akcji"
                            aria-label={`Dodaj zdarzenie do akcji ${rally.number}`}
                          >
                            ＋
                          </button>
                          <button
                            disabled={isLocked}
                            onClick={() => onDeleteRally(rally.id)}
                            title="Usuń całą akcję"
                            aria-label={`Usuń akcję ${rally.number}`}
                          >
                            🗑
                          </button>
                        </div>
                      )}
                    </div>

                    {!collapsedActions[rally.id] && (
                      <div className="action-group-events">
                        {isTarget && placeButton(inside, places.at(-1)!)}
                        {inside.toReversed().map((entry) => (
                          <Fragment key={entry.id}>
                            {entry.kind === 'event' || entry.kind === 'opponent' ? (
                              <EventRow
                                event={entry}
                                context={contexts.get(entry.id)}
                                recordings={recordings}
                                isLocked={isLocked}
                                isEditing={editingEventId === entry.id}
                                onEdit={onEditEvent}
                                onDelete={onDeleteEntry}
                                onToggleFavorite={onToggleFavorite}
                                onShowMoment={onShowMoment}
                              />
                            ) : entry.kind === 'substitution' ? (
                              substitutionRow(entry)
                            ) : (
                              <CorrectionRow
                                entry={entry}
                                rotationChange={rotationChanges.find(
                                  (change) => change.entryId === entry.id
                                )}
                                isLocked={isLocked}
                                onDelete={onDeleteEntry}
                              />
                            )}
                            {isTarget && places.includes(entry.id) && placeButton(inside, entry.id)}
                          </Fragment>
                        ))}
                      </div>
                    )}
                  </div>
                  )}
                  {index === 0 &&
                    rally.number > 0 &&
                    rallyGap(rally.id, `przed akcją ${rally.number}`)}
                </Fragment>
              );
            })
            .toReversed()}
        </div>
      )}
    </div>
  );
}

export default EventHistory;
