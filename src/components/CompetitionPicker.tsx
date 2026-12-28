import { useState } from 'react';
import type { Competitions } from '../app/useCompetitions';
import type { MatchCompetition } from '../types';
import type { Id } from '../utils/ids';

interface CompetitionPickerProps {
  teamId: Id;
  value: MatchCompetition | null;
  competitions: Competitions;
  canAddHere: boolean; // false: drużyny meczu nie ma na liście drużyn
  onChange: (value: MatchCompetition | null) => void;
}

// Rozgrywki meczu: brak, jedne z trwających w drużynie albo nowe.
function CompetitionPicker({
  teamId,
  value,
  competitions,
  canAddHere,
  onChange,
}: CompetitionPickerProps) {
  const [name, setName] = useState<string | null>(null); // null: nie dodajemy
  const [isAdding, setIsAdding] = useState(false);

  const running = competitions.list.filter(
    (item) => item.teamId === teamId && (!item.isFinished || item.id === value?.id)
  );
  // Wybrane zostają widoczne, także gdy nie ma ich na liście, np. z pliku.
  const choices: MatchCompetition[] =
    value && !running.some(({ id }) => id === value.id) ? [...running, value] : running;

  async function add() {
    if (!name?.trim() || isAdding) {
      return;
    }
    setIsAdding(true);
    const added = await competitions.add(teamId, name);
    setIsAdding(false);
    if (added) {
      setName(null);
      onChange(added);
    }
  }

  return (
    <div className="team-field">
      Rozgrywki (opcjonalnie)
      <div className="competition-choices" role="group" aria-label="Rozgrywki">
        {[null, ...choices].map((item) => {
          const isSelected = (item?.id ?? null) === (value?.id ?? null);
          return (
            <button
              type="button"
              key={item?.id ?? 'none'}
              className={`choice-button ${isSelected ? 'selected' : ''}`}
              aria-pressed={isSelected}
              onClick={() => onChange(item && { id: item.id, name: item.name })}
            >
              {item?.name ?? 'Bez rozgrywek'}
            </button>
          );
        })}
        {canAddHere && name === null && (
          <button
            type="button"
            className="choice-button"
            disabled={!competitions.canAdd}
            onClick={() => setName('')}
          >
            + Nowe
          </button>
        )}
      </div>
      {name !== null && (
        <div className="competition-new">
          <input
            aria-label="Nazwa nowych rozgrywek"
            value={name}
            maxLength={60}
            placeholder="np. Liga AAA 2026/27"
            autoFocus
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              // Enter dodaje rozgrywki, a nie zatwierdza całego formularza.
              if (e.key === 'Enter') {
                e.preventDefault();
                void add();
              }
            }}
          />
          <button
            type="button"
            className="secondary-button"
            disabled={!name.trim() || isAdding}
            onClick={() => void add()}
          >
            Dodaj
          </button>
          <button type="button" className="secondary-button" onClick={() => setName(null)}>
            Anuluj
          </button>
        </div>
      )}
      {name !== null && competitions.problem && (
        <p className="team-warning" role="alert">
          {competitions.problem}
        </p>
      )}
      {canAddHere && !competitions.canAdd && (
        <p className="team-hint">Nowe rozgrywki dodasz, gdy będzie połączenie z bazą.</p>
      )}
    </div>
  );
}

export default CompetitionPicker;
