import { gameSystems } from '../data/gameSystems';
import type { GameSystem } from '../data/gameSystems';

interface GameSystemPickerProps {
  value: GameSystem;
  onChange: (value: GameSystem) => void;
}

// Wybór systemu gry: w nowym meczu, danych meczu i konfiguracji seta.
function GameSystemPicker({ value, onChange }: GameSystemPickerProps) {
  return (
    <>
      <div className="choice-grid" role="group" aria-label="System gry">
        {gameSystems.map(({ id, label }) => (
          <button
            type="button"
            key={id}
            className={`choice-button ${id === value ? 'selected' : ''}`}
            aria-pressed={id === value}
            onClick={() => onChange(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="system-hint">{gameSystems.find(({ id }) => id === value)?.description}</p>
    </>
  );
}

export default GameSystemPicker;
