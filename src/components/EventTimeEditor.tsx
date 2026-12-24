import type { ReactNode } from 'react';
import type { VideoMark } from '../types';
import { formatTime } from '../utils/eventDisplay';

interface EventTimeEditorProps {
  saved: VideoMark | null;
  change: VideoMark | null | undefined; // undefined: bez zmiany, null: usunięcie
  canSet: boolean; // film podaje czas
  onSet: () => void;
  onRemove: () => void;
  onReset: () => void;
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const describe = (mark: VideoMark | null) => (mark ? formatTime(mark.seconds) : '–');

// Czas edytowanego zdarzenia i dwie ikony do jego zmiany. Zmiana czeka na
// zapisanie edycji, a "Anuluj" ją odrzuca.
function EventTimeEditor({
  saved,
  change,
  canSet,
  onSet,
  onRemove,
  onReset,
}: EventTimeEditorProps) {
  const current = change === undefined ? saved : change;

  return (
    <div className="time-editor">
      <span data-testid="edited-time">
        {describe(saved)}
        {change !== undefined && (
          <span className="pending" title="Czas zmieni się po zapisaniu edycji">
            {' '}→ {describe(change)}
          </span>
        )}
      </span>
      <button
        disabled={!canSet}
        onClick={onSet}
        title={canSet ? 'Ustaw czas z filmu' : 'Ustaw czas z filmu (najpierw włącz film)'}
        aria-label="Ustaw czas z filmu"
      >
        <Icon>
          <circle cx="8" cy="8" r="6.2" />
          <path d="M8 4.5V8l2.3 1.5" />
        </Icon>
      </button>
      <button
        disabled={current === null}
        onClick={onRemove}
        title="Usuń czas z filmu"
        aria-label="Usuń czas z filmu"
      >
        <Icon>
          <circle cx="8" cy="8" r="6.2" />
          <path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4" />
        </Icon>
      </button>
      {change !== undefined && (
        <button onClick={onReset} title="Zostaw dotychczasowy czas" aria-label="Zostaw dotychczasowy czas">
          <Icon>
            <path d="M5.5 2.5L2.5 5.5l3 3M2.5 5.5h7a4 4 0 010 8H6" />
          </Icon>
        </button>
      )}
    </div>
  );
}

export default EventTimeEditor;
