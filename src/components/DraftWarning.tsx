import { matchTitle } from '../storage/matchFile';
import type { Match } from '../types';

interface DraftWarningProps {
  match: Match; // mecz ze szkicem
  draftCount: number;
  confirmLabel: string;
  onConfirm: () => void;
  onReturn: () => void;
}

// Pytanie przed przejściem do innego meczu, gdy wstawiana akcja nie jest zapisana.
function DraftWarning({ match, draftCount, confirmLabel, onConfirm, onReturn }: DraftWarningProps) {
  return (
    <section
      className="team-warning match-dialog"
      role="alertdialog"
      aria-label="Porzucić szkic akcji?"
    >
      <h2>Porzucić szkic akcji?</h2>
      <p>
        W meczu {matchTitle(match)} wstawiasz akcję, której jeszcze nie zapisano. Zdarzenia w
        szkicu: {draftCount}.
      </p>
      <p>Po przejściu do innego meczu szkic przepadnie. Reszta meczu jest zapisana.</p>
      <div className="team-buttons">
        <button className="secondary-button" onClick={onConfirm}>
          {confirmLabel}
        </button>
        <button className="secondary-button" onClick={onReturn}>
          Wróć do szkicu
        </button>
      </div>
    </section>
  );
}

export default DraftWarning;
