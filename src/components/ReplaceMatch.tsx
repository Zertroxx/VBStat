import { isEmptyMatch } from '../domain/setOperations';
import { describeMatch, matchTitle } from '../storage/matchFile';
import type { Match } from '../types';

// Mecz czekający na zgodę. Do tego czasu nic nie jest zmienione.
export interface PendingMatch {
  kind: 'new' | 'import' | 'restore';
  match: Match;
  notes: string[]; // np. o uszkodzonej części pliku
}

const TEXTS = {
  new: { title: 'Rozpocząć nowy mecz?', button: 'Rozpocznij nowy mecz' },
  import: { title: 'Wczytać mecz z pliku?', button: 'Wczytaj mecz' },
  restore: { title: 'Przywrócić poprzedni mecz?', button: 'Przywróć mecz' },
};

interface ReplaceMatchProps {
  pending: PendingMatch;
  current: Match;
  previous: Match | null; // obecna kopia poprzedniego meczu
  isShared: boolean; // mecze są w bazie, więc zastąpiony nie znika
  draftCount: number; // zdarzenia w niezapisanym szkicu akcji
  onExport: (match: Match, name?: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

// Pytanie przed zastąpieniem meczu: co zostanie, a co zniknie. Oba mecze można
// najpierw zapisać do pliku.
function ReplaceMatch({
  pending,
  current,
  previous,
  isShared,
  draftCount,
  onExport,
  onConfirm,
  onCancel,
}: ReplaceMatchProps) {
  const { title, button } = TEXTS[pending.kind];
  // Pustego meczu nie odkładamy, żeby nie wyparł kopii, w której coś jest.
  const isKept = isShared || !isEmptyMatch(current);
  // Plik z tym samym meczem, np. jego starsza kopia.
  const isSameMatch = isShared && pending.match.id === current.id;

  return (
    <section className="team-panel replace-match" aria-label={title}>
      <h2>{title}</h2>
      <p>
        <strong>{matchTitle(pending.match)}</strong>
        <span className="team-hint">
          {pending.kind === 'new'
            ? `Zawodnicy w składzie: ${pending.match.players.length}`
            : describeMatch(pending.match)}
        </span>
      </p>
      {pending.notes.map((note) => (
        <p className="team-note" key={note}>
          {note}
        </p>
      ))}

      <div className="team-option">
        <div>
          <h3>{current.isFinished ? 'Ostatni mecz' : 'Bieżący mecz'}</h3>
          <p className="team-hint">
            {matchTitle(current)}, {describeMatch(current)}
          </p>
          <p className={isKept ? 'fate kept' : 'fate lost'}>
            {isSameMatch
              ? 'To ten sam mecz. Obecna wersja pobierze się do pliku, a aplikacja zapyta, którą zostawić w bazie.'
              : isShared
                ? 'Zostanie w bazie, na liście meczów.'
                : isKept
                  ? 'Zostanie jako poprzedni mecz i będzie można go przywrócić.'
                  : 'Nie ma w nim zdarzeń, więc nie zostanie zachowany. Znikną jego data, przeciwnik i skład.'}
          </p>
        </div>
        <button className="secondary-button" onClick={() => onExport(current)}>
          Zapisz bieżący do pliku
        </button>
      </div>

      {previous && !isShared && pending.kind !== 'restore' && (
        <div className="team-option">
          <div>
            <h3>Obecna kopia poprzedniego meczu</h3>
            <p className="team-hint">
              {matchTitle(previous)}, {describeMatch(previous)}
            </p>
            <p className={isKept ? 'fate lost' : 'fate kept'}>
              {isKept
                ? 'Zniknie z przeglądarki, bo mieści się tylko jedna kopia.'
                : 'Zostanie bez zmian.'}
            </p>
          </div>
          <button
            className="secondary-button"
            onClick={() => onExport(previous, 'poprzedni-mecz')}
          >
            Zapisz kopię do pliku
          </button>
        </div>
      )}

      {draftCount > 0 && (
        <p className="team-warning">
          Przepadnie niezapisany szkic nowej akcji (zdarzenia: {draftCount}).
        </p>
      )}

      <div className="team-buttons">
        <button className="primary-button" onClick={onConfirm}>
          {button}
        </button>
        <button className="secondary-button" onClick={onCancel}>
          Anuluj
        </button>
      </div>
    </section>
  );
}

export default ReplaceMatch;
