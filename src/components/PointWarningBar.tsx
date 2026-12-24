import { useContext } from 'react';
import type { PointWarning, ScoringEvent } from '../domain/pointWarnings';
import type { GameEvent } from '../types';
import { describeEvent, formatPoints, teamLabels } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { PlayerNamesContext } from '../utils/playerNames';
import type { PlayerNames } from '../utils/playerNames';

interface PointWarningBarProps {
  warnings: PointWarning[];
  editingEventId: Id | null;
  isLocked: boolean;
  onEdit: (event: GameEvent) => void;
  onClose: () => void;
}

function describePoint({ event, point }: ScoringEvent, playerName: PlayerNames): string {
  if (event.kind === 'opponent') {
    return describeEvent(event, playerName).result;
  }
  const { action, result } = describeEvent({ ...event, attackTypeId: null }, playerName);
  return `${action}: ${result} (${teamLabels[point].toLowerCase()})`;
}

function describeWarning(warning: PointWarning, playerName: PlayerNames): string {
  if (warning.kind === 'double') {
    return `${formatPoints(warning.events.length)} w akcji ${warning.rallyNumber}: ${warning.events
      .map((item) => describePoint(item, playerName))
      .join(', ')}. ${warning.events.length === 2 ? 'Oba' : 'Wszystkie'} są w wyniku. Któryś jest zbędny albo brakuje początku kolejnej akcji.`;
  }
  const [first, second] = warning.events;
  const gap =
    warning.gap === 0 ? 'mają ten sam czas' : `dzieli ${String(warning.gap).replace('.', ',')} s`;
  return `Możliwy podwójny punkt: ${describePoint(first, playerName)} w akcji ${first.rallyNumber} i ${describePoint(second, playerName)} w akcji ${second.rallyNumber} ${gap}.`;
}

// Pasek pod sterowaniem filmu. Znika po poprawieniu historii albo zamknięciu.
function PointWarningBar({
  warnings,
  editingEventId,
  isLocked,
  onEdit,
  onClose,
}: PointWarningBarProps) {
  const playerName = useContext(PlayerNamesContext);
  if (warnings.length === 0) {
    return null;
  }

  return (
    <div className="point-warnings">
      <ul>
        {warnings.map((warning) => {
          const last = warning.events[warning.events.length - 1].event;
          return (
            <li key={warning.key} className={warning.kind} role={warning.kind === 'double' ? 'alert' : 'status'}>
              <span aria-hidden="true">⚠ </span>
              {describeWarning(warning, playerName)}{' '}
              {!isLocked && editingEventId !== last.id && (
                <button className="link-button" onClick={() => onEdit(last)}>
                  Edytuj ostatnie
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <button className="point-warnings-close" onClick={onClose} title="Ukryj komunikat" aria-label="Ukryj komunikat">
        ✕
      </button>
    </div>
  );
}

export default PointWarningBar;
