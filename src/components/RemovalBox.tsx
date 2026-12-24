interface RemovalBoxProps {
  question: string;
  warnings: string[];
  confirmLabel: string;
  isArchived: boolean; // wtedy nie ma czego proponować zamiast usunięcia
  onArchive: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

// Potwierdzenie trwałego usunięcia. Najpierw proponuje archiwizację, bo
// aplikacja nie zna meczów zapisanych w plikach.
function RemovalBox({
  question,
  warnings,
  confirmLabel,
  isArchived,
  onArchive,
  onConfirm,
  onCancel,
}: RemovalBoxProps) {
  return (
    <div className="team-warning" role="alertdialog" aria-label={question}>
      <strong>{question}</strong>
      {warnings.map((warning) => (
        <p key={warning}>{warning}</p>
      ))}
      <div className="team-buttons">
        {!isArchived && (
          <button type="button" className="secondary-button" onClick={onArchive}>
            Archiwizuj zamiast usuwać
          </button>
        )}
        <button type="button" className="danger-button" onClick={onConfirm}>
          {confirmLabel}
        </button>
        <button type="button" className="secondary-button" onClick={onCancel}>
          Nie usuwaj
        </button>
      </div>
    </div>
  );
}

export default RemovalBox;
