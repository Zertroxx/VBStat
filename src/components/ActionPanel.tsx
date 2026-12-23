import { actionTypes } from '../data/mockData';
import type { ActionType, Player } from '../data/mockData';
import type { SelectedPlayer } from '../types';
import PlayerGrid from './PlayerGrid';

interface ActionPanelProps {
  currentAction: ActionType | undefined;
  matchPlayers: Player[];
  selectedPlayer: SelectedPlayer;
  selectedAction: string | null;
  selectedResult: string | null;
  attackType: string;
  isEditing: boolean;
  onSelectPlayer: (player: SelectedPlayer) => void;
  onChooseAction: (actionId: string) => void;
  onSelectResult: (result: string) => void;
  onSelectAttackType: (type: string) => void;
  onRegister: () => void;
}

// Panel rejestracji i edycji: zawodnik, rodzaj akcji, wynik i rodzaj ataku.
function ActionPanel({
  currentAction,
  matchPlayers,
  selectedPlayer,
  selectedAction,
  selectedResult,
  attackType,
  isEditing,
  onSelectPlayer,
  onChooseAction,
  onSelectResult,
  onSelectAttackType,
  onRegister,
}: ActionPanelProps) {
  return (
    <section className="action-panel">
      <div className="panel-heading">
        <h2>{isEditing ? 'Edycja zdarzenia' : 'Rejestracja akcji'}</h2>
        <span>{matchPlayers.length} zawodników</span>
      </div>

      <p className="section-description">
        1. Wybierz zawodnika lub całą drużynę.
      </p>

      <PlayerGrid
        players={matchPlayers}
        selectedPlayer={selectedPlayer}
        onSelectPlayer={onSelectPlayer}
      />

      <div className="action-section">
        <p className="section-description">
          2. Wybierz rodzaj akcji.
        </p>

        <div className="choice-grid action-grid">
          {actionTypes.map((action) => (
            <button
              key={action.id}
              className={`choice-button ${selectedAction === action.id ? 'selected' : ''}`}
              onClick={() => onChooseAction(action.id)}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      {currentAction && (
        <div className="result-section">
          <p className="section-description">
            3. Wybierz rezultat: {currentAction.label.toLowerCase()}.
          </p>

          <div className="choice-grid result-grid">
            {currentAction.results.map((result) => (
              <button
                key={result}
                className={`choice-button result-button ${selectedResult === result ? 'selected' : ''}`}
                onClick={() => onSelectResult(result)}
              >
                {result}
              </button>
            ))}
          </div>

          {selectedAction === 'attack' && (
            <div className="attack-detail">
              <p className="section-description">
                Rodzaj ataku
              </p>
              <div className="choice-grid">
                {['Atak po wystawie', 'Atak sytuacyjny'].map((type) => (
                  <button
                    key={type}
                    className={`choice-button detail-button ${attackType === type ? 'selected' : ''}`}
                    onClick={() => onSelectAttackType(type)}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <button
        className="register-button"
        disabled={
          selectedPlayer === null ||
          !selectedAction ||
          !selectedResult
        }
        onClick={onRegister}
      >
        {isEditing ? 'Zapisz zmiany' : 'Zarejestruj akcję'}
      </button>

      <p className="form-hint">
        Po zapisaniu wyboru formularz zostanie wyczyszczony.
      </p>
    </section>
  );
}

export default ActionPanel;
