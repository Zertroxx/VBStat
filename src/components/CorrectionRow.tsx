import type { RotationChange } from '../domain/replay';
import type { RotationCorrection, ScoreCorrection } from '../types';
import { teamLabels } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';

interface CorrectionRowProps {
  entry: RotationCorrection | ScoreCorrection;
  rotationChange: RotationChange | undefined;
  isLocked: boolean;
  onDelete: (entryId: Id) => void;
}

// Wiersz historii z ręczną korektą rotacji lub wyniku.
function CorrectionRow({ entry, rotationChange, isLocked, onDelete }: CorrectionRowProps) {
  const description =
    entry.kind === 'rotation'
      ? `Rotacja: ${rotationChange ? `P${rotationChange.from} → ` : ''}P${entry.rotation}`
      : `Wynik: ${teamLabels[entry.team]} ${entry.delta > 0 ? '+1' : '−1'}`;

  return (
    <div className="correction-row">
      <span>
        Korekta ręczna · <strong>{description}</strong>
      </span>
      <div className="event-actions">
        <button
          disabled={isLocked}
          onClick={() => onDelete(entry.id)}
          title="Usuń korektę"
          aria-label="Usuń korektę"
        >
          🗑
        </button>
      </div>
    </div>
  );
}

export default CorrectionRow;
