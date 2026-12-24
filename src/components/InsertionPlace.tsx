import type { InsertionNote } from '../utils/insertionText';

interface InsertionBannerProps {
  title: string;
  description: string;
  onUndo?: () => void; // usuwa ostatnie zdarzenie ze szkicu
  onCancel: () => void;
}

// Pasek nad formularzem: dokąd trafi nowe zdarzenie albo akcja.
export function InsertionBanner({ title, description, onUndo, onCancel }: InsertionBannerProps) {
  return (
    <div className="insertion-banner" role="status">
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      {onUndo && (
        <button className="secondary-button" title="Ctrl+Z" onClick={onUndo}>
          Cofnij ostatnie
        </button>
      )}
      <button className="secondary-button" onClick={onCancel}>
        Anuluj
      </button>
    </div>
  );
}

// Co się zmieni po zapisaniu. Ostrzeżenie niczego nie blokuje.
export function InsertionPreview({ note }: { note: InsertionNote }) {
  return (
    <div className={`insertion-preview ${note.isWarning ? 'warning' : ''}`}>
      <strong>{note.title}</strong>
      <p>{note.lines.join(' ')}</p>
    </div>
  );
}
