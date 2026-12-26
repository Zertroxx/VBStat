import { useEffect, useRef, useState } from 'react';
import { COURT_ORDER } from '../domain/lineup';
import type { Rotation } from '../types';

interface ZonePickerProps {
  label: string; // np. "Strefa ataku"
  names: Record<Rotation, string>;
  chosen: Rotation | null; // wybrana ręcznie; null: automatyczna
  automatic: Rotation | null; // null: nieznana
  onChoose: (zone: Rotation | null) => void; // null: wraca automatyczna
}

// Strefa ataku albo przyjęcia: mały przycisk z podpowiedzią. Boisko otwiera się nad panelem, więc
// nie przesuwa innych przycisków, a zwykła akcja nie wymaga żadnego kliknięcia.
function ZonePicker({ label, names, chosen, automatic, onChoose }: ZonePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const zone = chosen ?? automatic;

  // Kliknięcie obok i Escape zamykają boisko bez zmiany.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    function handlePointerDown(e: PointerEvent) {
      if (!container.current?.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="zone-picker" ref={container}>
      <button
        className={`choice-button detail-button ${chosen ? 'selected' : ''}`}
        aria-expanded={isOpen}
        title={
          chosen
            ? `${label} ustalona ręcznie`
            : `${label} wynika z roli i ustawienia. Kliknij, żeby ją zmienić.`
        }
        onClick={() => setIsOpen(!isOpen)}
      >
        Strefa {zone ?? '?'}
        {chosen && ' (ręcznie)'}
      </button>
      {isOpen && (
        <div className="zone-court" role="group" aria-label={label}>
          <p className="net-label">siatka</p>
          <div>
            {COURT_ORDER.map((item) => (
              <button
                key={item}
                className={`choice-button ${item === zone ? 'selected' : ''}`}
                aria-pressed={item === zone}
                aria-label={`Strefa ${names[item]}`}
                onClick={() => {
                  // Przy nieznanej automatycznej wybraną odznacza drugie kliknięcie.
                  const isCleared = automatic === null && item === chosen;
                  onChoose(item === automatic || isCleared ? null : item);
                  setIsOpen(false);
                }}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default ZonePicker;
