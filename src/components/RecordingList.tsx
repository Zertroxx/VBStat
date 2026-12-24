import { useState } from 'react';
import type { SubmitEvent } from 'react';
import type { MatchRecording } from '../domain/recordings';
import type { Recording } from '../types';
import type { Id } from '../utils/ids';

interface RecordingListProps {
  recordings: Recording[]; // nagrania bieżącego seta, także usunięte
  matchRecordings: MatchRecording[]; // nagrania ze wszystkich setów
  activeId: string | null;
  onChoose: (recordingId: string) => void;
  onChooseInMatch: (setId: Id, recordingId: string) => void;
  onAdd: (link: string, name: string) => string | null; // zwraca opis błędu
  reusable: MatchRecording[]; // z wcześniejszego seta, do użycia bez wklejania linku
  onReuse: (recording: Recording) => void;
  onRename: (recordingId: string, name: string) => void;
  onRemove: (recording: Recording) => void;
}

// Nagrania seta: wybór aktywnego, dodawanie, zmiana nazwy i usuwanie.
// Pod spodem zbiorcza lista meczu, jeśli nagrania są w kilku setach.
// Sekcja jest zwinięta, chyba że set nie ma jeszcze żadnego nagrania.
function RecordingList({
  recordings,
  matchRecordings,
  activeId,
  onChoose,
  onChooseInMatch,
  onAdd,
  reusable,
  onReuse,
  onRename,
  onRemove,
}: RecordingListProps) {
  const [isToggledOpen, setIsToggledOpen] = useState<boolean | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [renamed, setRenamed] = useState<{ id: string; name: string } | null>(null);

  const setsWithRecordings = new Set(matchRecordings.map((item) => item.setId));
  const isOpen = isToggledOpen ?? recordings.length === 0;
  const active = recordings.find((recording) => recording.id === activeId);
  const showForm = isAdding || recordings.length === 0;

  function closeForm() {
    setIsAdding(false);
    setLink('');
    setName('');
    setProblem(null);
  }

  function submitNew(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const error = onAdd(link, name);
    if (error) {
      setProblem(error);
    } else {
      closeForm();
    }
  }

  function submitName(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (renamed) {
      onRename(renamed.id, renamed.name);
      setRenamed(null);
    }
  }

  return (
    <div className="recordings">
      <div className="recordings-heading">
        <button
          className="recordings-toggle"
          aria-expanded={isOpen}
          onClick={() => setIsToggledOpen(!isOpen)}
        >
          <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span> Nagrania seta ({recordings.length})
          {active && <small>{active.name}</small>}
        </button>
        {isOpen && !showForm && (
          <button className="secondary-button" onClick={() => setIsAdding(true)}>
            Dodaj nagranie
          </button>
        )}
      </div>

      {isOpen && recordings.length > 0 && (
        <ul className="recording-list">
          {recordings.map((recording, index) => (
            <li key={recording.id}>
              {renamed?.id === recording.id ? (
                <form className="recording-form" onSubmit={submitName}>
                  <input
                    aria-label="Nowa nazwa nagrania"
                    autoFocus
                    value={renamed.name}
                    onChange={(e) => setRenamed({ id: recording.id, name: e.target.value })}
                  />
                  <button className="secondary-button" disabled={!renamed.name.trim()}>
                    Zapisz
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setRenamed(null)}
                  >
                    Anuluj
                  </button>
                </form>
              ) : recording.isRemoved ? (
                <span className="recording-removed">
                  {index + 1}. {recording.name} (usunięte)
                </span>
              ) : (
                <>
                  <button
                    className={`choice-button ${recording.id === activeId ? 'selected' : ''}`}
                    aria-pressed={recording.id === activeId}
                    onClick={() => onChoose(recording.id)}
                  >
                    {index + 1}. {recording.name}
                  </button>
                  <div className="event-actions">
                    <button
                      onClick={() => setRenamed({ id: recording.id, name: recording.name })}
                      title="Zmień nazwę nagrania"
                      aria-label={`Zmień nazwę nagrania ${recording.name}`}
                    >
                      ✎
                    </button>
                    <button
                      onClick={() => onRemove(recording)}
                      title="Usuń nagranie"
                      aria-label={`Usuń nagranie ${recording.name}`}
                    >
                      🗑
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {isOpen && showForm && (
        <form className="recording-form" onSubmit={submitNew}>
          {reusable.length > 0 && (
            <div className="recording-reuse">
              {reusable.map(({ setNumber, recording }) => (
                <button
                  key={recording.id}
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    onReuse(recording);
                    closeForm();
                  }}
                >
                  Użyj nagrania z seta {setNumber}: {recording.name}
                </button>
              ))}
            </div>
          )}
          <input
            aria-label="Link do nagrania z YouTube"
            placeholder="Link z YouTube"
            value={link}
            onChange={(e) => {
              setLink(e.target.value);
              setProblem(null);
            }}
          />
          <input
            aria-label="Nazwa nagrania"
            placeholder={`Nagranie ${recordings.length + 1}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="secondary-button" disabled={!link.trim()}>
            Dodaj
          </button>
          {recordings.length > 0 && (
            <button type="button" className="secondary-button" onClick={closeForm}>
              Anuluj
            </button>
          )}
          {problem && (
            <p className="video-error" role="alert">
              {problem}
            </p>
          )}
        </form>
      )}

      {isOpen && setsWithRecordings.size > 1 && (
        <details className="match-recordings">
          <summary>Wszystkie nagrania meczu ({matchRecordings.length})</summary>
          <ul>
            {matchRecordings.map(({ setId, setNumber, recording }) => (
              <li key={recording.id}>
                Set {setNumber}:{' '}
                {recording.isRemoved ? (
                  <span className="recording-removed">{recording.name} (usunięte)</span>
                ) : (
                  <button
                    className="link-button"
                    onClick={() => onChooseInMatch(setId, recording.id)}
                  >
                    {recording.name}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export default RecordingList;
