import { useContext } from 'react';
import type { EventContext } from '../domain/replay';
import type { GameEvent, Recording, VideoMark } from '../types';
import { describeEvent, issueLabels } from '../utils/eventDisplay';
import EventTime from './EventTime';
import type { Id } from '../utils/ids';
import { PlayerNamesContext } from '../utils/playerNames';

interface EventRowProps {
  event: GameEvent;
  context: EventContext | undefined;
  recordings: Recording[];
  isLocked: boolean;
  isEditing: boolean;
  onEdit: (event: GameEvent) => void;
  onDelete: (eventId: Id) => void;
  onToggleFavorite: (eventId: Id) => void;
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
  const playerName = useContext(PlayerNamesContext);
  const display = describeEvent(event, playerName, context?.attackType);
  const zone =
    event.kind !== 'event'
      ? ''
      : event.attackZone
        ? `. Strefa ataku ustalona: ${event.attackZone}`
        : event.receptionZone
          ? `. Strefa przyjęcia ustalona: ${event.receptionZone}`
          : '';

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

      <span
        className="event-result"
        title={
          context?.attackType
            ? event.kind === 'event' && event.attackTypeId
              ? `Rodzaj ataku ustalony: nie zmienia się po zmianie wystawy${zone}`
              : `Rodzaj ataku automatyczny: zależy od poprzedniej wystawy${zone}`
            : undefined
        }
      >
        {display.result}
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
