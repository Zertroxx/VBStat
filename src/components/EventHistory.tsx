import { useState } from 'react';
import type { VolleyballEvent } from '../types';
import { groupEvents } from '../utils/groupEvents';
import EventRow from './EventRow';

interface EventHistoryProps {
  events: VolleyballEvent[];
  editingEventId: number | null;
  onEditEvent: (event: VolleyballEvent) => void;
  onDeleteEvent: (eventId: number) => void;
  onToggleFavorite: (eventId: number) => void;
}

// Historia zdarzeń pogrupowanych w akcje, które można zwijać.
function EventHistory({
  events,
  editingEventId,
  onEditEvent,
  onDeleteEvent,
  onToggleFavorite,
}: EventHistoryProps) {
  // Klucz to ID akcji, wartość true oznacza akcję zwiniętą.
  const [collapsedActions, setCollapsedActions] = useState<Record<number, boolean>>({});

  const groupedEvents = groupEvents(events);

  return (
    <div className="history">
      <h2>Historia akcji ({events.length})</h2>

      {events.length === 0 ? (
        <p>Nie zarejestrowano jeszcze żadnych akcji.</p>
      ) : (
        <div className="event-list">
          <div className="event-header">
            <span>Czas</span>
            <span>Zawodnik</span>
            <span>Akcja</span>
            <span>Wynik / szczegół</span>
            <span></span>
          </div>
          {groupedEvents.map((group, index) => (
            <div className="action-group" key={group.id}>
              <button
                className="action-group-header"
                onClick={() =>
                  setCollapsedActions((current) => ({
                    ...current,
                    [group.id]: !current[group.id],
                  }))
                }
              >
                <strong>Akcja {index + 1}</strong>
                <span>
                  Liczba zdarzeń: {group.events.length}
                  {collapsedActions[group.id] ? '  + ' : '  − '}
                </span>
              </button>

              {!collapsedActions[group.id] && (
                <div className="action-group-events">
                  {group.events.map((event) => (
                    <EventRow
                      key={event.id}
                      event={event}
                      isEditing={editingEventId === event.id}
                      onEdit={onEditEvent}
                      onDelete={onDeleteEvent}
                      onToggleFavorite={onToggleFavorite}
                    />
                  ))}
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
