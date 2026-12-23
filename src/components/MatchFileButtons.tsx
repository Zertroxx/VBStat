import { useRef } from 'react';

interface MatchFileButtonsProps {
  canReplace: boolean; // false: przeglądarka nie zapisuje zmian
  hasPrevious: boolean;
  onExport: () => void;
  onImport: (file: File) => void;
  onRestore: () => void;
}

// Zapis meczu do pliku, wczytanie z pliku i powrót do poprzedniego meczu.
function MatchFileButtons({
  canReplace,
  hasPrevious,
  onExport,
  onImport,
  onRestore,
}: MatchFileButtonsProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="match-file">
      {hasPrevious && canReplace && (
        <button className="secondary-button" onClick={onRestore}>
          Przywróć poprzedni mecz
        </button>
      )}
      <button
        className="secondary-button"
        disabled={!canReplace}
        onClick={() => inputRef.current?.click()}
      >
        Importuj mecz
      </button>
      <button className="secondary-button" onClick={onExport}>
        Eksportuj mecz
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        aria-label="Plik z meczem"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // ten sam plik można wybrać jeszcze raz
          if (file) {
            onImport(file);
          }
        }}
      />
    </div>
  );
}

export default MatchFileButtons;
