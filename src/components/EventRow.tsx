import type { VolleyballEvent } from '../types';
import { describeEvent } from '../utils/eventDisplay';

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
  const display = describeEvent(event);

  return (
    <div
      className={`event-row ${isEditing ? 'editing' : ''}`}
    >
      <span className="event-time">{display.time}</span>

      <strong className="event-player">{display.player}</strong>

      <span className="event-action">{display.action}</span>

      <span className="event-result">{display.result}</span>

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
