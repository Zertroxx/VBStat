import type { ReactNode } from 'react';
import { actionTypes, attackTypes, defenseTypes, isDefenseResultAllowed } from '../data/mockData';
import type { ActionId, ActionType, Assignee, AttackTypeId, DefenseTypeId } from '../data/mockData';
import type { MatchPlayer, OpponentEventType, SelectedPlayer } from '../types';
import { opponentEventLabels } from '../utils/eventDisplay';
import PlayerGrid from './PlayerGrid';

interface ActionPanelProps {
  status: ReactNode; // wynik, rotacja i cofanie
  lockedMessage: string | null; // dlaczego nie można teraz rejestrować zdarzeń
  editedOpponentType: OpponentEventType | null; // edytowane zdarzenie uproszczone
  timeEditor: ReactNode; // czas edytowanego zdarzenia
  hasTimeChange: boolean;
  lastRallyHasPoint: boolean;
  isVideoWaiting: boolean; // jest nagranie, ale nie podaje jeszcze czasu
  onOpponentEvent: (type: OpponentEventType) => void;
  currentAction: ActionType | undefined;
  assignee: Assignee;
  matchPlayers: MatchPlayer[];
  selectedPlayer: SelectedPlayer;
  selectedAction: ActionId | null;
  selectedResult: string | null;
  attackType: AttackTypeId | null; // wybrany ręcznie; null: automatyczny
  automaticAttackType: AttackTypeId | null;
  defenseType: DefenseTypeId | null; // null: obrona ze starszego zapisu
  isEditing: boolean;
  onSelectPlayer: (player: SelectedPlayer) => void;
  onChooseAction: (actionId: ActionId) => void;
  onSelectResult: (resultId: string) => void;
  onSelectAttackType: (type: AttackTypeId | null) => void;
  onSelectDefenseType: (type: DefenseTypeId) => void;
  onRegister: () => void;
  onCancelEdit: () => void;
}

const OPPONENT_EVENTS: OpponentEventType[] = ['opponent_point', 'opponent_error'];

// Panel rejestracji i edycji: zawodnik, rodzaj akcji, wynik i rodzaj ataku.
function ActionPanel({
  status,
  lockedMessage,
  editedOpponentType,
  timeEditor,
  hasTimeChange,
  lastRallyHasPoint,
  isVideoWaiting,
  onOpponentEvent,
  currentAction,
  assignee,
  matchPlayers,
  selectedPlayer,
  selectedAction,
  selectedResult,
  attackType,
  automaticAttackType,
  defenseType,
  isEditing,
  onSelectPlayer,
  onChooseAction,
  onSelectResult,
  onSelectAttackType,
  onSelectDefenseType,
  onRegister,
  onCancelEdit,
}: ActionPanelProps) {
  return (
    <section className="action-panel">
      {status}

      <div className="panel-heading registration-heading">
        <h2>{isEditing ? 'Edycja zdarzenia' : 'Rejestracja akcji'}</h2>
        {timeEditor}
        <span>{matchPlayers.length} zawodników</span>
      </div>

      {lockedMessage && <p className="section-description">{lockedMessage}</p>}

      {!lockedMessage && editedOpponentType === null && (
        <>
        <p className="section-description">
          1. Zawodnik (drużyna tylko dla akcji „Inne”)
        </p>

        <PlayerGrid
          players={matchPlayers}
          selectedPlayer={selectedPlayer}
          playersAllowed={assignee !== 'team'}
          teamAllowed={assignee !== 'player'}
          onSelectPlayer={onSelectPlayer}
        />

        <div className="action-section">
          <p className="section-description">
            2. Rodzaj akcji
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
              3. Rezultat: {currentAction.label.toLowerCase()}
            </p>

            <div className="choice-grid result-grid">
              {currentAction.results.map((result) => {
                const isAllowed =
                  currentAction.id !== 'defense' || isDefenseResultAllowed(defenseType, result.id);
                return (
                  <button
                    key={result.id}
                    className={`choice-button result-button ${selectedResult === result.id ? 'selected' : ''}`}
                    disabled={!isAllowed}
                    title={
                      isAllowed ? undefined : 'Nieudaną asekurację zapisz jako „Atak: Zablokowany”'
                    }
                    onClick={() => onSelectResult(result.id)}
                  >
                    {result.label}
                  </button>
                );
              })}
            </div>

            {selectedAction === 'attack' && (
              <div className="attack-detail">
                <p className="section-description">
                  Rodzaj ataku: {attackType ? 'ustalony' : 'automatyczny'}
                  {attackType && (
                    <button className="link-button" onClick={() => onSelectAttackType(null)}>
                      Ustaw automatycznie
                    </button>
                  )}
                </p>
                <div className="choice-grid">
                  {attackTypes.map((type) => (
                    <button
                      key={type.id}
                      className={`choice-button detail-button ${(attackType ?? automaticAttackType) === type.id ? 'selected' : ''}`}
                      aria-pressed={(attackType ?? automaticAttackType) === type.id}
                      onClick={() => onSelectAttackType(type.id)}
                    >
                      {type.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedAction === 'defense' && (
              <div className="attack-detail">
                <p className="section-description">
                  Rodzaj obrony{defenseType === null && ': nie podano (starszy zapis)'}
                </p>
                <div className="choice-grid">
                  {defenseTypes.map((type) => (
                    <button
                      key={type.id}
                      className={`choice-button detail-button ${defenseType === type.id ? 'selected' : ''}`}
                      aria-pressed={defenseType === type.id}
                      onClick={() => onSelectDefenseType(type.id)}
                    >
                      {type.label}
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
        </>
      )}

      {!lockedMessage && (!isEditing || editedOpponentType !== null) && (
        <div className="action-section">
          <p className="section-description">
            {isEditing
              ? 'Wybierz właściwy rodzaj zdarzenia.'
              : lastRallyHasPoint
                ? 'Bez szczegółów: nowa akcja, bo punkt poprzedniej jest już policzony.'
                : 'Bez szczegółów: tylko gdy punkt nie wynika z zapisanego zdarzenia.'}
          </p>
          <div className="choice-grid">
            {OPPONENT_EVENTS.map((type) => (
              <button
                key={type}
                className={`choice-button ${editedOpponentType === type ? 'selected' : ''}`}
                onClick={() => onOpponentEvent(type)}
              >
                {opponentEventLabels[type]}
              </button>
            ))}
          </div>
          {editedOpponentType !== null && hasTimeChange && (
            <button
              className="register-button"
              onClick={() => onOpponentEvent(editedOpponentType)}
            >
              Zapisz zmiany
            </button>
          )}
        </div>
      )}

      {isEditing && (
        <button className="cancel-button" onClick={onCancelEdit}>
          Anuluj
        </button>
      )}

      {!lockedMessage && !isEditing && isVideoWaiting && (
        <p className="form-hint">
          Bez czasu nagrania. Włącz film, żeby zdarzenia dostawały timestamp.
        </p>
      )}
    </section>
  );
}

export default ActionPanel;
