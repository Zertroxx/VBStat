import { useContext } from 'react';
import type { RotationChange } from '../domain/replay';
import type { RotationCorrection, ScoreCorrection, Substitution } from '../types';
import { teamLabels } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { PlayerNamesContext } from '../utils/playerNames';

interface CorrectionRowProps {
  entry: RotationCorrection | ScoreCorrection | Substitution;
  rotationChange: RotationChange | undefined;
  isLocked: boolean;
  onDelete: (entryId: Id) => void;
}

// Wiersz historii ze zmianą zawodnika albo ręczną korektą rotacji lub wyniku.
function CorrectionRow({ entry, rotationChange, isLocked, onDelete }: CorrectionRowProps) {
  const playerName = useContext(PlayerNamesContext);
  const isSubstitution = entry.kind === 'substitution';
  const deleteLabel = isSubstitution ? 'Usuń zmianę' : 'Usuń korektę';
  const description =
    entry.kind === 'substitution'
      ? `${playerName(entry.inId)} za ${playerName(entry.outId)}`
      : entry.kind === 'rotation'
        ? `Rotacja: ${rotationChange ? `P${rotationChange.from} → ` : ''}P${entry.rotation}`
        : `Wynik: ${teamLabels[entry.team]} ${entry.delta > 0 ? '+1' : '−1'}`;

  return (
    <div className="correction-row">
      <span>
        {isSubstitution ? 'Zmiana zawodnika' : 'Korekta ręczna'} · <strong>{description}</strong>
      </span>
      <div className="event-actions">
        <button
          disabled={isLocked}
          onClick={() => onDelete(entry.id)}
          title={deleteLabel}
          aria-label={deleteLabel}
        >
          🗑
        </button>
      </div>
    </div>
  );
}

export default CorrectionRow;
