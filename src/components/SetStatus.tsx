import { useContext } from 'react';
import type { SetReplay } from '../domain/replay';
import type { Lineup, Rotation, TeamSide } from '../types';
import { teamLabels } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { PlayerNamesContext } from '../utils/playerNames';

interface SetStatusProps {
  replay: SetReplay;
  rotation: Rotation | null; // aktualna albo rotacja edytowanego zdarzenia
  court: Lineup | null;
  liberoId: Id | null;
  placeLabel: string | null; // np. "edytowane zdarzenie"; null: bieżący stan seta
  isLocked: boolean; // set zakończony albo bez konfiguracji
  undoLabel: string | null; // null: nie ma czego cofnąć
  isUndoHidden: boolean; // podczas dodawania we wcześniejsze miejsce
  onCorrectScore: (team: TeamSide, delta: 1 | -1) => void;
  onPreviousRotation: () => void;
  onNextRotation: () => void;
  onUndo: () => void;
  onSubstitute: (() => void) | null; // null: teraz nie można dodać zmiany
}

const COURT_ORDER: Rotation[] = [4, 3, 2, 5, 6, 1];
const TEAMS: TeamSide[] = ['us', 'opponent'];

// Bieżący stan seta: wynik i rotacja obok siebie, pod nimi ustawienie i cofanie.
function SetStatus({
  replay,
  rotation,
  court,
  liberoId,
  placeLabel,
  isLocked,
  undoLabel,
  isUndoHidden,
  onCorrectScore,
  onPreviousRotation,
  onNextRotation,
  onUndo,
  onSubstitute,
}: SetStatusProps) {
  const playerName = useContext(PlayerNamesContext);
  const { automaticScore, corrections, score } = replay;
  const hasCorrections = corrections.us !== 0 || corrections.opponent !== 0;

  return (
    <div className="set-status">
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
        <div className="score-team">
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

      {hasCorrections && (
        <p className="section-description">
          Ze zdarzeń {automaticScore.us}:{automaticScore.opponent}, reszta to korekty ręczne.
        </p>
      )}

      {court && (
        <div className="court-label">
          <span>
            {placeLabel
              ? `Na boisku: ${placeLabel}`
              : replay.contexts.size > 0
                ? 'Na boisku: ostatnia akcja'
                : 'Na boisku: początek seta'}
          </span>
          {onSubstitute && (
            <button className="secondary-button" onClick={onSubstitute}>
              Zmiana zawodnika
            </button>
          )}
        </div>
      )}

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

      {!isUndoHidden && (
        <button
          className="cancel-button"
          disabled={undoLabel === null}
          title="Ctrl+Z"
          onClick={onUndo}
        >
          {undoLabel ? `Cofnij: ${undoLabel}` : 'Nie ma czego cofnąć'}
        </button>
      )}
    </div>
  );
}

export default SetStatus;
