import { useState } from 'react';
import { isValidScore } from '../domain/setOperations';
import type { Score } from '../types';
import { formatScore } from '../utils/eventDisplay';

interface FinishSetFormProps {
  calculatedScore: Score;
  previousScore: Score | null; // wpisany wcześniej, gdy set otwarto ponownie
  onFinish: (score: Score) => void;
  onCancel: () => void;
}

// Zakończenie seta: obowiązkowy rzeczywisty wynik końcowy.
function FinishSetForm({
  calculatedScore,
  previousScore,
  onFinish,
  onCancel,
}: FinishSetFormProps) {
  const [us, setUs] = useState(previousScore ? String(previousScore.us) : '');
  const [opponent, setOpponent] = useState(
    previousScore ? String(previousScore.opponent) : ''
  );

  const score: Score = { us: Number(us), opponent: Number(opponent) };
  const isComplete = us.trim() !== '' && opponent.trim() !== '' && isValidScore(score);

  return (
    <form
      className="set-form finish-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (isComplete) {
          onFinish(score);
        }
      }}
    >
      <h3>Rzeczywisty wynik seta</h3>
      <p className="section-description">
        Wpisz wynik z meczu. Z historii wychodzi {formatScore(calculatedScore)}.
      </p>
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
