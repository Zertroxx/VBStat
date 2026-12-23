import type { SetReplay } from '../domain/replay';
import type { Lineup, Rotation, TeamSide } from '../types';
import { playerName, teamLabels } from '../utils/eventDisplay';

interface SetStatusProps {
  replay: SetReplay;
  rotation: Rotation | null; // aktualna albo rotacja edytowanego zdarzenia
  court: Lineup | null;
  liberoId: number | null;
  isEditing: boolean;
  isLocked: boolean; // set zakończony albo bez konfiguracji
  undoLabel: string | null; // null: nie ma czego cofnąć
  onCorrectScore: (team: TeamSide, delta: 1 | -1) => void;
  onPreviousRotation: () => void;
  onNextRotation: () => void;
  onUndo: () => void;
}

const COURT_ORDER: Rotation[] = [4, 3, 2, 5, 6, 1];
const TEAMS: TeamSide[] = ['us', 'opponent'];

// Bieżący stan seta: wynik, ustawienie z rotacją i cofanie.
function SetStatus({
  replay,
  rotation,
  court,
  liberoId,
  isEditing,
  isLocked,
  undoLabel,
  onCorrectScore,
  onPreviousRotation,
  onNextRotation,
  onUndo,
}: SetStatusProps) {
  const { automaticScore, corrections, score } = replay;
  const hasCorrections = corrections.us !== 0 || corrections.opponent !== 0;

  return (
    <div className="set-status">
      <h2>Aktualny wynik</h2>
      <div className="score-board">
        {TEAMS.map((team) => (
          <div key={team} className="score-team">
            <span>{teamLabels[team]}</span>
            <div className="stepper">
              <button
                aria-label={`Odejmij punkt: ${teamLabels[team]}`}
                disabled={isLocked || score[team] <= 0}
                onClick={() => onCorrectScore(team, -1)}
              >
                −
              </button>
              <strong data-testid={`score-${team}`}>{score[team]}</strong>
              <button
                aria-label={`Dodaj punkt: ${teamLabels[team]}`}
                disabled={isLocked}
                onClick={() => onCorrectScore(team, 1)}
              >
                +
              </button>
            </div>
          </div>
        ))}
      </div>

      {hasCorrections && (
        <p className="section-description">
          Ze zdarzeń {automaticScore.us}:{automaticScore.opponent}, reszta to korekty ręczne.
        </p>
      )}

      <div className="lineup-heading">
        <div>
          <h2>{isEditing ? 'Ustawienie zdarzenia' : 'Aktualne ustawienie'}</h2>
          {court && (
            <p className="section-description">
              {isEditing
                ? 'Na boisku: edytowane zdarzenie'
                : replay.contexts.size > 0
                  ? 'Na boisku: ostatnia akcja'
                  : 'Na boisku: początek seta'}
            </p>
          )}
        </div>
        <div className="rotation-control">
          <span>Rotacja</span>
          <div className="stepper">
            <button
              aria-label="Poprzednia rotacja"
              title="Poprzednia rotacja"
              disabled={isLocked}
              onClick={onPreviousRotation}
            >
              −
            </button>
            <strong data-testid="rotation">{rotation ? `P${rotation}` : '–'}</strong>
            <button
              aria-label="Następna rotacja"
              title="Następna rotacja (P1 → P6 → P5…)"
              disabled={isLocked}
              onClick={onNextRotation}
            >
              +
            </button>
          </div>
        </div>
      </div>

      {court && (
        <div className="court" aria-label="Zawodnicy na boisku">
          {COURT_ORDER.map((zone) => (
            <div key={zone} className={court[zone] === liberoId ? 'libero' : ''}>
              <small>P{zone}</small>
              {playerName(court[zone])}
            </div>
          ))}
        </div>
      )}

      <button
        className="cancel-button"
        disabled={undoLabel === null}
        title="Ctrl+Z"
        onClick={onUndo}
      >
        {undoLabel ? `Cofnij: ${undoLabel}` : 'Nie ma czego cofnąć'}
      </button>
    </div>
  );
}

export default SetStatus;
