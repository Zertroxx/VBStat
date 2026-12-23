import type { EventContext } from '../domain/replay';
import type { GameEvent, Recording, VideoMark } from '../types';
import { describeEvent, formatScore, issueLabels } from '../utils/eventDisplay';
import EventTime from './EventTime';

interface EventRowProps {
  event: GameEvent;
  context: EventContext | undefined;
  recordings: Recording[];
  isLocked: boolean;
  isEditing: boolean;
  onEdit: (event: GameEvent) => void;
  onDelete: (eventId: number) => void;
  onToggleFavorite: (eventId: number) => void;
  onShowMoment: (video: VideoMark) => void;
}

// Jeden wiersz historii: dane zdarzenia i przyciski edycji, usuwania i wyróżnienia.
function EventRow({
  event,
  context,
  recordings,
  isLocked,
  isEditing,
  onEdit,
  onDelete,
  onToggleFavorite,
  onShowMoment,
}: EventRowProps) {
  const display = describeEvent(event);

  return (
    <div
      className={`event-row ${isEditing ? 'editing' : ''}`}
    >
      <EventTime video={event.video} recordings={recordings} onShowMoment={onShowMoment} />

      <span className="event-rotation">
        {context?.rotation ? `P${context.rotation}` : '–'}
        {context?.isRotationManual && (
          <span title="Rotacja ustawiona ręcznie">*</span>
        )}
      </span>

      <strong className="event-player">
        {display.player}
        {context?.issue && (
          <span
            className="event-issue"
            role="img"
            title={issueLabels[context.issue]}
            aria-label={issueLabels[context.issue]}
          >
            {' '}⚠
          </span>
        )}
      </strong>

      <span className="event-action">{display.action}</span>

      <span className="event-result">{display.result}</span>

      <span className="event-score">
        {context?.point ? formatScore(context.scoreAfter) : ''}
      </span>

      <div className="event-actions">
        <button
          className="event-edit-button"
          disabled={isLocked}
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
          disabled={isLocked}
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
          disabled={isLocked}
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
