import type { VolleyballEvent } from '../types';

interface EventRowProps {
  event: VolleyballEvent;
  isEditing: boolean;
  onEdit: (event: VolleyballEvent) => void;
  onDelete: (eventId: number) => void;
  onToggleFavorite: (eventId: number) => void;
}

// Jeden wiersz historii: dane zdarzenia i przyciski edycji, usuwania i wyróżnienia.
function EventRow({
  event,
  isEditing,
  onEdit,
  onDelete,
  onToggleFavorite,
}: EventRowProps) {
  return (
    <div
      className={`event-row ${isEditing ? 'editing' : ''}`}
    >
      <span className="event-time">{event.time}</span>

      <strong className="event-player">{event.player}</strong>

      <span className="event-action">{event.action}</span>

      <span className="event-result">
        {event.action === 'Atak' && event.detail
          ? `${event.result} · ${event.detail}`
          : event.result}
      </span>

      <div className="event-actions">
        <button
          className="event-edit-button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(event);
          }}
          title="Edytuj zdarzenie"
          aria-label="Edytuj zdarzenie"
        >
          ✎
        </button>

        <button
          className="event-delete-button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(event.id);
          }}
          title="Usuń zdarzenie"
          aria-label="Usuń zdarzenie"
        >
          🗑
        </button>

        <button
          className={`event-favorite-button ${event.isFavorite ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(event.id);
          }}
          title={event.isFavorite ? 'Usuń wyróżnienie' : 'Wyróżnij zdarzenie'}
          aria-label={event.isFavorite ? 'Usuń wyróżnienie' : 'Wyróżnij zdarzenie'}
        >
          {event.isFavorite ? '★' : '☆'}
        </button>
      </div>
    </div>
  );
}

export default EventRow;
