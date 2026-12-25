import { useContext } from 'react';
import { roleLabel } from '../data/roles';
import type { SubstitutionProblem } from '../domain/lineup';
import type { Substitution } from '../types';
import type { Id } from '../utils/ids';
import { PlayerNamesContext } from '../utils/playerNames';

interface SubstitutionRowProps {
  entry: Substitution;
  problem: SubstitutionProblem | undefined; // dlaczego zmiana nie działa
  isLocked: boolean;
  onDelete: (entryId: Id) => void;
}

// Zmiana zawodnika w historii. Nie da się jej edytować: usuwa się ją i dodaje od nowa.
function SubstitutionRow({ entry, problem, isLocked, onDelete }: SubstitutionRowProps) {
  const playerName = useContext(PlayerNamesContext);
  const incoming = playerName(entry.inId);
  const outgoing = playerName(entry.outId);
  const reason = problem && {
    no_lineup: 'set nie ma ustawienia w strefach',
    out_not_in_lineup: `${outgoing} nie grał w tym momencie`,
    in_already_in_lineup: `${incoming} już wtedy grał`,
  }[problem];

  return (
    <div className={`substitution-row ${problem ? 'failed' : ''}`}>
      <div>
        <strong>Zmiana: {incoming}</strong> za {outgoing}
        <small>{entry.role ? roleLabel(entry.role) : 'bez roli'}</small>
        {reason && <p>⚠ Ta zmiana nie działa: {reason}. Usuń ją i w razie potrzeby dodaj od nowa.</p>}
      </div>
      <button
        className="secondary-button"
        disabled={isLocked}
        aria-label={`Usuń zmianę: ${incoming} za ${outgoing}`}
        onClick={() => onDelete(entry.id)}
      >
        Usuń
      </button>
    </div>
  );
}

export default SubstitutionRow;
