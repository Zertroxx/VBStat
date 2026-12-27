import { matchTitle } from '../storage/matchFile';
import type { Match } from '../types';
import { describeListedSets } from '../utils/matchListText';

interface ReopenMatchProps {
  match: Match;
  isBusy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

// Pytanie przed edycją zakończonego meczu, otwieranego z listy.
function ReopenMatch({ match, isBusy, onConfirm, onCancel }: ReopenMatchProps) {
  return (
    <section
      className="team-panel match-dialog"
      role="alertdialog"
      aria-label="Ten mecz jest zakończony"
    >
      <h2>Ten mecz jest zakończony</h2>
      <p>
        <strong>
          {matchTitle(match)}, sety {describeListedSets(match.sets).result}
        </strong>
      </p>
      <p>
        Otwarcie do edycji zmieni go znów w bieżący mecz. Po poprawkach zakończ go ponownie.
      </p>
      <div className="team-buttons">
        <button className="primary-button" disabled={isBusy} onClick={onConfirm}>
          Edytuj mecz
        </button>
        <button className="secondary-button" disabled={isBusy} onClick={onCancel}>
          Anuluj
        </button>
      </div>
    </section>
  );
}

export default ReopenMatch;
