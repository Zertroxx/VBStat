import { useState } from 'react';
import type { GameSystem } from '../data/gameSystems';
import type { PointWarning } from '../domain/pointWarnings';
import type { SetReplay } from '../domain/replay';
import { scoreDifference } from '../domain/scoring';
import type { MatchPlayer, MatchSet, Score, SetConfig } from '../types';
import { formatScore } from '../utils/eventDisplay';
import FinishSetForm from './FinishSetForm';
import SetSetup from './SetSetup';
import type { Id } from '../utils/ids';

interface SetBarProps {
  matchSystem: GameSystem; // podpowiedź dla nieskonfigurowanego seta
  sets: MatchSet[];
  currentSet: MatchSet;
  replay: SetReplay;
  pointWarnings: PointWarning[];
  players: MatchPlayer[];
  canAddSet: boolean;
  canRemoveSet: boolean;
  onSelectSet: (setId: Id) => void;
  onAddSet: () => void;
  onRemoveSet: () => void;
  onConfigure: (config: SetConfig) => void;
  onFinish: (score: Score) => void;
  onReopen: () => void;
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

// Pasek setów: wybór seta, jego konfiguracja, zakończenie i ponowne otwarcie.
function SetBar({
  matchSystem,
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
  onReopen,
}: SetBarProps) {
  const [openForm, setOpenForm] = useState<'setup' | 'finish' | null>(null);

  const { config, officialScore } = currentSet;
  const isFinished = currentSet.status === 'finished';
  const isFormOpen = !isFinished && (!config || openForm !== null);
  const previousSet = sets[sets.indexOf(currentSet) - 1];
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
            <button className="secondary-button" onClick={onReopen}>
              Otwórz ponownie
            </button>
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

      {!isFinished && (!config || openForm === 'setup') && (
        <SetSetup
          config={config}
          matchSystem={matchSystem}
          previousConfig={previousSet?.config ?? null}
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
          calculatedScore={replay.score}
          pointWarnings={pointWarnings}
          previousScore={officialScore}
          onFinish={(score) => {
            onFinish(score);
            setOpenForm(null);
          }}
          onCancel={() => setOpenForm(null)}
        />
      )}
    </section>
  );
}

export default SetBar;
