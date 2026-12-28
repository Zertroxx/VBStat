import { useState } from 'react';
import type { GameSystem } from '../data/gameSystems';
import type { PointWarning } from '../domain/pointWarnings';
import type { SetReplay } from '../domain/replay';
import type { RoleChoices } from '../domain/roles';
import { scoreDifference } from '../domain/scoring';
import type { MatchPlayer, MatchSet, Score, SetConfig } from '../types';
import { formatScore } from '../utils/eventDisplay';
import FinishMatchForm from './FinishMatchForm';
import FinishSetForm from './FinishSetForm';
import SetRoles from './SetRoles';
import SetSetup from './SetSetup';
import type { Id } from '../utils/ids';

interface SetBarProps {
  matchSystem: GameSystem; // podpowiedź dla nieskonfigurowanego seta
  matchRunsRight: boolean; // tak samo
  matchName: string; // do pytania o zakończenie meczu
  wayBack: string; // tak samo
  sets: MatchSet[];
  currentSet: MatchSet;
  replay: SetReplay;
  pointWarnings: PointWarning[];
  players: MatchPlayer[];
  canAddSet: boolean; // wszystkie sety są zakończone, więc można też zakończyć mecz
  canRemoveSet: boolean;
  onSelectSet: (setId: Id) => void;
  onAddSet: () => void;
  onRemoveSet: () => void;
  onConfigure: (config: SetConfig) => void;
  onFinish: (score: Score, roles: RoleChoices) => void;
  onSaveRoles: (roles: RoleChoices) => void;
  onReopen: () => void;
  onFinishMatch: () => void;
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

// Pasek setów: wybór seta, jego konfiguracja, zakończenie i ponowne otwarcie.
function SetBar({
  matchSystem,
  matchRunsRight,
  matchName,
  wayBack,
  sets,
  currentSet,
  replay,
  pointWarnings,
  players,
  canAddSet,
  canRemoveSet,
  onSelectSet,
  onAddSet,
  onRemoveSet,
  onConfigure,
  onFinish,
  onSaveRoles,
  onReopen,
  onFinishMatch,
}: SetBarProps) {
  const [openForm, setOpenForm] = useState<'setup' | 'finish' | 'roles' | 'finishMatch' | null>(null);
  const [roles, setRoles] = useState<RoleChoices>({}); // niezapisane, w zakończonym secie

  const { config, officialScore } = currentSet;
  const isFinished = currentSet.status === 'finished';
  const areRolesOpen = isFinished && openForm === 'roles';
  const isMatchFormOpen = canAddSet && openForm === 'finishMatch';
  const isFormOpen = areRolesOpen || isMatchFormOpen || (!isFinished && (!config || openForm !== null));
  // Z wcześniejszych, skonfigurowanych setów można przepisać konfigurację.
  const earlierSets = sets
    .slice(0, sets.indexOf(currentSet))
    .flatMap(({ number, config }) => (config ? [{ number, config }] : []));
  const difference =
    isFinished && officialScore ? scoreDifference(officialScore, replay.score) : null;

  return (
    <section className={`setup-section set-bar ${isFormOpen ? 'expanded' : ''}`}>
      <div className="setup-heading">
        <div className="set-tabs">
          {sets.map((set) => (
            <button
              key={set.id}
              className={`choice-button ${set.id === currentSet.id ? 'selected' : ''}`}
              aria-pressed={set.id === currentSet.id}
              onClick={() => onSelectSet(set.id)}
            >
              Set {set.number}
              {set.status === 'finished' &&
                set.officialScore &&
                ` · ${formatScore(set.officialScore)}`}
            </button>
          ))}
          {canAddSet && (
            <button className="secondary-button" onClick={onAddSet}>
              Nowy set
            </button>
          )}
          {canAddSet && (
            <button
              className="primary-button"
              aria-expanded={isMatchFormOpen}
              onClick={() => setOpenForm(isMatchFormOpen ? null : 'finishMatch')}
            >
              Zakończ mecz
            </button>
          )}
          {config && (
            <p>
              Start w P{config.startRotation},{' '}
              {config.firstServe === 'us' ? 'nasza zagrywka' : 'przyjęcie'}
              {config.gameSystem === 'simplified_5_1' && ', 5-1 Uproszczony'}
              {!config.lineup && '. Nie podano ustawienia zawodników'}.
            </p>
          )}
        </div>

        <div className="set-actions">
          {canRemoveSet && (
            <button className="secondary-button" onClick={onRemoveSet}>
              Usuń pusty set
            </button>
          )}
          {!isFinished && config && (
            <>
              <button className="secondary-button" onClick={() => setOpenForm('setup')}>
                Konfiguracja seta
              </button>
              <button className="secondary-button" onClick={() => setOpenForm('finish')}>
                Zakończ set
              </button>
            </>
          )}
          {isFinished && (
            <>
              <button
                className="secondary-button"
                aria-expanded={areRolesOpen}
                onClick={() => {
                  setRoles({});
                  setOpenForm(areRolesOpen ? null : 'roles');
                }}
              >
                Role w secie
              </button>
              <button
                className="secondary-button"
                onClick={() => {
                  setOpenForm(null);
                  onReopen();
                }}
              >
                Otwórz ponownie
              </button>
            </>
          )}
        </div>
      </div>

      {isFinished && officialScore && (
        <p className={difference ? 'score-difference' : 'section-description'}>
          {difference
            ? `Wynik rzeczywisty ${formatScore(officialScore)}, z historii ${formatScore(replay.score)}. Różnica: my ${signed(difference.us)}, przeciwnik ${signed(difference.opponent)}.`
            : `Wynik rzeczywisty ${formatScore(officialScore)} zgadza się z historią.`}
        </p>
      )}

      {isMatchFormOpen && (
        <FinishMatchForm
          matchName={matchName}
          wayBack={wayBack}
          sets={sets}
          onFinish={() => {
            setOpenForm(null);
            onFinishMatch();
          }}
          onCancel={() => setOpenForm(null)}
        />
      )}

      {areRolesOpen && (
        <form
          className="set-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSaveRoles(roles);
            setOpenForm(null);
          }}
        >
          <SetRoles set={currentSet} choices={roles} onChange={setRoles} />
          <div className="set-form-footer">
            <button type="submit" className="register-button">
              Zapisz role
            </button>
            <button type="button" className="cancel-button" onClick={() => setOpenForm(null)}>
              Anuluj
            </button>
          </div>
        </form>
      )}

      {!isFinished && (!config || openForm === 'setup') && (
        <SetSetup
          config={config}
          matchSystem={matchSystem}
          matchRunsRight={matchRunsRight}
          earlierSets={earlierSets}
          players={players}
          onSave={(next) => {
            onConfigure(next);
            setOpenForm(null);
          }}
          onCancel={config ? () => setOpenForm(null) : null}
        />
      )}

      {!isFinished && config && openForm === 'finish' && (
        <FinishSetForm
          set={currentSet}
          calculatedScore={replay.score}
          pointWarnings={pointWarnings}
          onFinish={(score, choices) => {
            onFinish(score, choices);
            setOpenForm(null);
          }}
          onCancel={() => setOpenForm(null)}
        />
      )}
    </section>
  );
}

export default SetBar;
