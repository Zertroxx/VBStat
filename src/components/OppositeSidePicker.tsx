interface OppositeSidePickerProps {
  value: boolean; // czy atakujący przebiega na prawą
  onChange: (value: boolean) => void;
}

const SIDES = [
  {
    runsRight: false,
    label: 'Zostaje na lewej',
    description: 'Atakuje ze strefy 4, a przyjmujący z przodu ze strefy 2, aż do przejścia.',
  },
  {
    runsRight: true,
    label: 'Przebiega na prawą',
    description: 'Atakuje ze strefy 2, a przyjmujący z przodu ze strefy 4.',
  },
];

// Skąd atakuje atakujący, gdy rozgrywający stoi w strefie 1, a my przyjmujemy.
// Dotyczy tylko stref ataku. W nowym meczu, danych meczu i konfiguracji seta.
function OppositeSidePicker({ value, onChange }: OppositeSidePickerProps) {
  return (
    <>
      <div className="choice-grid" role="group" aria-label="Atakujący przy przyjęciu w P1">
        {SIDES.map(({ runsRight, label }) => (
          <button
            type="button"
            key={label}
            className={`choice-button ${runsRight === value ? 'selected' : ''}`}
            aria-pressed={runsRight === value}
            onClick={() => onChange(runsRight)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="system-hint">
        {SIDES.find(({ runsRight }) => runsRight === value)?.description}
      </p>
    </>
  );
}

export default OppositeSidePicker;
