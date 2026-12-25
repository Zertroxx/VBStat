import { useState } from 'react';
import type { PointWarning } from '../domain/pointWarnings';
import { peopleInSet } from '../domain/roles';
import type { RoleChoices } from '../domain/roles';
import { isValidScore } from '../domain/setOperations';
import type { MatchSet, Score } from '../types';
import { formatScore } from '../utils/eventDisplay';
import SetRoles from './SetRoles';

interface FinishSetFormProps {
  set: MatchSet;
  calculatedScore: Score;
  pointWarnings: PointWarning[];
  onFinish: (score: Score, roles: RoleChoices) => void;
  onCancel: () => void;
}

// Numery akcji z ostrzeżeniem danego rodzaju, np. "12, 31".
function rallyNumbers(warnings: PointWarning[], kind: PointWarning['kind']): string {
  return warnings
    .filter((warning) => warning.kind === kind)
    .map((warning) => warning.rallyNumber)
    .join(', ');
}

// Zakończenie seta: obowiązkowy rzeczywisty wynik końcowy i opcjonalne role.
function FinishSetForm({
  set,
  calculatedScore,
  pointWarnings,
  onFinish,
  onCancel,
}: FinishSetFormProps) {
  const previousScore = set.officialScore; // wpisany wcześniej, gdy set otwarto ponownie
  const [us, setUs] = useState(previousScore ? String(previousScore.us) : '');
  const [opponent, setOpponent] = useState(
    previousScore ? String(previousScore.opponent) : ''
  );
  const [roles, setRoles] = useState<RoleChoices>({});
  const { zones, others } = peopleInSet(set);
  const hasPeople = zones.length > 0 || others.length > 0;

  const doubles = rallyNumbers(pointWarnings, 'double');
  const possible = rallyNumbers(pointWarnings, 'possible');
  const score: Score = { us: Number(us), opponent: Number(opponent) };
  const isComplete = us.trim() !== '' && opponent.trim() !== '' && isValidScore(score);

  return (
    <form
      className={`set-form finish-form ${hasPeople ? 'with-roles' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (isComplete) {
          onFinish(score, roles);
        }
      }}
    >
      <div>
        <h3>Rzeczywisty wynik seta</h3>
        <p className="section-description">
          Wpisz wynik z meczu. Z historii wychodzi {formatScore(calculatedScore)}.
        </p>
        {(doubles || possible) && (
          <p className="finish-warning">
            ⚠ {doubles && `Akcje z więcej niż jednym punktem: ${doubles}. `}
            {possible && `Możliwy podwójny punkt w akcjach: ${possible}. `}
            Set można zakończyć mimo to.
          </p>
        )}
        <div className="finish-fields">
          <label>
            My
            <input
              type="number"
              min="0"
              step="1"
              value={us}
              onChange={(e) => setUs(e.target.value)}
            />
          </label>
          <label>
            Przeciwnik
            <input
              type="number"
              min="0"
              step="1"
              value={opponent}
              onChange={(e) => setOpponent(e.target.value)}
            />
          </label>
        </div>
      </div>
      <SetRoles set={set} choices={roles} onChange={setRoles} />
      <div className="set-form-footer">
        <button type="submit" className="register-button" disabled={!isComplete}>
          Zapisz wynik i zakończ
        </button>
        <button type="button" className="cancel-button" onClick={onCancel}>
          Anuluj
        </button>
      </div>
    </form>
  );
}

export default FinishSetForm;
