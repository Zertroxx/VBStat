import { useContext, useEffect, useRef, useState } from 'react';
import type { PointWarning } from '../domain/pointWarnings';
import type { Rally, SetReplay } from '../domain/replay';
import type { ServeHint } from '../domain/serveHints';
import type { GameEvent, Recording, VideoMark } from '../types';
import { describeServeHint, formatPoints, formatScore } from '../utils/eventDisplay';
import CorrectionRow from './CorrectionRow';
import EventRow from './EventRow';
import type { Id } from '../utils/ids';
import { PlayerNamesContext } from '../utils/playerNames';

interface EventHistoryProps {
  replay: SetReplay;
  pointWarnings: PointWarning[];
  serveHints: ServeHint[];
  recordings: Recording[];
  editingEventId: Id | null;
  isLocked: boolean; // set zakończony albo bez konfiguracji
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

// Historia seta: zdarzenia i korekty pogrupowane w akcje, które można zwijać.
// Najnowsze są na górze. Odwracamy tylko wyświetlanie, a nie zapisaną historię.
function EventHistory({
  replay,
  pointWarnings,
  serveHints,
  recordings,
  editingEventId,
  isLocked,
  onEditEvent,
  onDeleteEntry,
  onDeleteRally,
  onToggleFavorite,
  onShowMoment,
}: EventHistoryProps) {
  const playerName = useContext(PlayerNamesContext);
  // Klucz to ID akcji, wartość true oznacza akcję zwiniętą.
  const [collapsedActions, setCollapsedActions] = useState<Record<Id, boolean>>({});

  const { rallies, contexts, rotationChanges } = replay;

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
          {rallies.toReversed().map((rally) => (
            <div className="action-group" key={rally.id}>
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
                    Liczba wpisów: {rally.entries.length}
                    {collapsedActions[rally.id] ? '  + ' : '  − '}
                  </span>
                </button>
                {rally.number > 0 && (
                  <div className="event-actions">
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
                  {rally.entries.toReversed().map((entry) =>
                    entry.kind === 'event' || entry.kind === 'opponent' ? (
                      <EventRow
                        key={entry.id}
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
                    ) : (
                      <CorrectionRow
                        key={entry.id}
                        entry={entry}
                        rotationChange={rotationChanges.find(
                          (change) => change.entryId === entry.id
                        )}
                        isLocked={isLocked}
                        onDelete={onDeleteEntry}
                      />
                    )
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default EventHistory;
