import { useState } from 'react';
import type { ReactNode } from 'react';
import { actionTypes, attackTypes } from '../data/mockData';
import type { ActionId, ActionType, Assignee, AttackTypeId } from '../data/mockData';
import type { MatchPlayer, OpponentEventType, Rotation, SelectedPlayer } from '../types';
import { opponentEventLabels } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { useEnterKey } from '../utils/useEnterKey';
import { receptionZoneNames, zoneNames } from '../utils/zoneNames';
import ZonePicker from './ZonePicker';
import PlayerGrid from './PlayerGrid';
import PlayerOrder from './PlayerOrder';

interface ActionPanelProps {
  isActive: boolean; // widać ekran meczu, więc działa Enter
  status: ReactNode; // wynik, rotacja i cofanie
  substitutionPrompt: ReactNode; // pytanie o zmianę zawodnika
  substitutionForm: ReactNode; // zastępuje rejestrację na czas dodawania zmiany
  lockedMessage: string | null; // dlaczego nie można teraz rejestrować zdarzeń
  editedOpponentType: OpponentEventType | null; // edytowane zdarzenie uproszczone
  timeEditor: ReactNode; // czas edytowanego zdarzenia
  hasTimeChange: boolean;
  lastRallyHasPoint: boolean;
  isVideoWaiting: boolean; // jest nagranie, ale nie podaje jeszcze czasu
  onOpponentEvent: (type: OpponentEventType) => void;
  currentAction: ActionType | undefined;
  assignee: Assignee;
  playerGroups: MatchPlayer[][];
  isOrderCustom: boolean;
  onChangeOrder: (order: Id[]) => void;
  selectedPlayer: SelectedPlayer;
  selectedAction: ActionId | null;
  selectedResult: string | null;
  attackType: AttackTypeId | null; // wybrany ręcznie; null: automatyczny
  automaticAttackType: AttackTypeId | null;
  // Strefa ataku albo przyjęcia, zależnie od rodzaju akcji.
  zone: Rotation | null; // wybrana ręcznie; null: automatyczna
  automaticZone: Rotation | null; // null: nieznana
  isEditing: boolean;
  insertion: PanelInsertion | null; // dodawanie we wcześniejsze miejsce
  onSelectPlayer: (player: SelectedPlayer) => void;
  onChooseAction: (actionId: ActionId) => void;
  onSelectResult: (resultId: string) => void;
  onSelectAttackType: (type: AttackTypeId | null) => void;
  onSelectZone: (zone: Rotation | null) => void;
  onRegister: () => void;
  onCancelEdit: () => void;
}

export interface PanelInsertion {
  banner: ReactNode; // dokąd trafi zdarzenie
  heading: string;
  preview: ReactNode; // co się zmieni po zapisaniu
  registerLabel: string;
  problem: string | null; // dlaczego nie można dodać wybranego zdarzenia
  opponentProblem: string | null; // to samo dla zdarzeń bez szczegółów
  commit: { label: string; run: () => void } | null; // zapisanie całej akcji
}

const OPPONENT_EVENTS: OpponentEventType[] = ['opponent_point', 'opponent_error'];

// Panel rejestracji i edycji: zawodnik, rodzaj akcji, wynik i rodzaj ataku.
function ActionPanel({
  isActive,
  status,
  substitutionPrompt,
  substitutionForm,
  lockedMessage,
  editedOpponentType,
  timeEditor,
  hasTimeChange,
  lastRallyHasPoint,
  isVideoWaiting,
  onOpponentEvent,
  currentAction,
  assignee,
  playerGroups,
  isOrderCustom,
  onChangeOrder,
  selectedPlayer,
  selectedAction,
  selectedResult,
  attackType,
  automaticAttackType,
  zone,
  automaticZone,
  isEditing,
  insertion,
  onSelectPlayer,
  onChooseAction,
  onSelectResult,
  onSelectAttackType,
  onSelectZone,
  onRegister,
  onCancelEdit,
}: ActionPanelProps) {
  const [isOrdering, setIsOrdering] = useState(false);
  const players = playerGroups.flat();
  const canOrder = !lockedMessage && !isEditing && !insertion && players.length > 1;
  const showsOrder = isOrdering && canOrder;
  const showsForm =
    !substitutionForm && !lockedMessage && editedOpponentType === null && !showsOrder;
  const canRegister =
    showsForm &&
    selectedPlayer !== null &&
    selectedAction !== null &&
    selectedResult !== null &&
    !insertion?.problem;

  useEnterKey(isActive, '.action-panel', () => {
    if (canRegister) {
      onRegister();
    }
    return canRegister;
  });

  if (substitutionForm) {
    return (
      <section className="action-panel">
        {status}
        {substitutionForm}
      </section>
    );
  }

  return (
    <section className="action-panel">
      {status}
      {substitutionPrompt}

      {insertion?.banner}

      <div className="panel-heading registration-heading">
        <h2>{insertion?.heading ?? (isEditing ? 'Edycja zdarzenia' : 'Rejestracja akcji')}</h2>
        {timeEditor}
        <span>{players.length} zawodników</span>
      </div>

      {lockedMessage && <p className="section-description">{lockedMessage}</p>}

      {showsOrder && (
        <PlayerOrder
          players={players}
          isCustom={isOrderCustom}
          onChange={onChangeOrder}
          onClose={() => setIsOrdering(false)}
        />
      )}

      {showsForm && (
        <>
        <p className="section-description">
          1. Zawodnik (drużyna tylko dla akcji „Inne”)
          {canOrder && (
            <button className="link-button" onClick={() => setIsOrdering(true)}>
              Ułóż koszulki
            </button>
          )}
        </p>

        <PlayerGrid
          groups={playerGroups}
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
            <div className="result-heading">
              <p className="section-description">
                3. Rezultat: {currentAction.label.toLowerCase()}
              </p>
              {selectedAction === 'reception' && (
                <ZonePicker
                  label="Strefa przyjęcia"
                  names={receptionZoneNames}
                  chosen={zone}
                  automatic={automaticZone}
                  onChoose={onSelectZone}
                />
              )}
            </div>

            <div className="choice-grid result-grid">
              {currentAction.results.map((result) => (
                <button
                  key={result.id}
                  className={`choice-button result-button ${selectedResult === result.id ? 'selected' : ''}`}
                  onClick={() => onSelectResult(result.id)}
                >
                  {result.label}
                </button>
              ))}
            </div>

            {selectedAction === 'attack' && (
              <div className="attack-detail">
                <div className="result-heading">
                  <p className="section-description">
                    Rodzaj ataku: {attackType ? 'ustalony' : 'automatyczny'}
                    {attackType && (
                      <button className="link-button" onClick={() => onSelectAttackType(null)}>
                        Ustaw automatycznie
                      </button>
                    )}
                  </p>
                  <ZonePicker
                    label="Strefa ataku"
                    names={zoneNames}
                    chosen={zone}
                    automatic={automaticZone}
                    onChoose={onSelectZone}
                  />
                </div>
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
          </div>
        )}

        {insertion?.problem && <p className="insertion-problem">{insertion.problem}</p>}
        {insertion?.preview}

        <button
          className="register-button"
          disabled={!canRegister}
          title="Enter"
          onClick={onRegister}
        >
          {insertion?.registerLabel ?? (isEditing ? 'Zapisz zmiany' : 'Zarejestruj akcję')}
        </button>
        </>
      )}

      {!lockedMessage && !showsOrder && (!isEditing || editedOpponentType !== null) && (
        <div className="action-section">
          <p className="section-description">
            {isEditing
              ? 'Wybierz właściwy rodzaj zdarzenia.'
              : insertion
                ? (insertion.opponentProblem ?? 'Bez szczegółów')
              : lastRallyHasPoint
                ? 'Bez szczegółów: nowa akcja, bo punkt poprzedniej jest już policzony.'
                : 'Bez szczegółów: tylko gdy punkt nie wynika z zapisanego zdarzenia.'}
          </p>
          <div className="choice-grid">
            {OPPONENT_EVENTS.map((type) => (
              <button
                key={type}
                className={`choice-button ${editedOpponentType === type ? 'selected' : ''}`}
                disabled={Boolean(insertion?.opponentProblem)}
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

      {insertion?.commit && (
        <button className="register-button" onClick={insertion.commit.run}>
          {insertion.commit.label}
        </button>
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
