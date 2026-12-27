import type { MatchSet } from '../types';
import { describeListedSets } from '../utils/matchListText';

interface FinishMatchFormProps {
  matchName: string;
  wayBack: string; // gdzie potem otworzyć mecz do edycji
  sets: MatchSet[];
  onFinish: () => void;
  onCancel: () => void;
}

// Pytanie przed zakończeniem meczu. Kliknięcie obok „Nowy set” mogło być pomyłką.
function FinishMatchForm({ matchName, wayBack, sets, onFinish, onCancel }: FinishMatchFormProps) {
  const { result, scores } = describeListedSets(sets);

  return (
    <div className="set-form" role="group" aria-label="Zakończyć mecz?">
      <h3>Zakończyć mecz?</h3>
      <p className="section-description">
        {matchName}, sety {result} ({scores}). Do edycji wrócisz {wayBack}.
      </p>
      <div className="set-form-footer">
        <button type="button" className="register-button" onClick={onFinish}>
          Zakończ mecz
        </button>
        <button type="button" className="cancel-button" onClick={onCancel}>
          Anuluj
        </button>
      </div>
    </div>
  );
}

export default FinishMatchForm;
