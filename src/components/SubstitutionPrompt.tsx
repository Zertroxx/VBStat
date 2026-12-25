import { useContext, useState } from 'react';
import { playerRoles } from '../data/roles';
import type { PlayerRole } from '../data/roles';
import { defaultRole, outgoingPlayers } from '../domain/substitutions';
import type { SubstitutionQuestion } from '../domain/substitutions';
import type { MatchSet, Substitution } from '../types';
import type { Id } from '../utils/ids';
import { PlayerNamesContext } from '../utils/playerNames';

interface SubstitutionPromptProps {
  set: MatchSet;
  question: SubstitutionQuestion;
  onSave: (substitution: Omit<Substitution, 'kind' | 'id'>) => void;
  onDismiss: () => void;
}

// Pytanie po zdarzeniu osoby spoza boiska. Niczego nie blokuje.
function SubstitutionPrompt({ set, question, onSave, onDismiss }: SubstitutionPromptProps) {
  const playerName = useContext(PlayerNamesContext);
  const [outId, setOutId] = useState(question.outId);
  const [chosenRole, setChosenRole] = useState<PlayerRole | null | undefined>(undefined);
  const inId = question.playerId;
  const role = chosenRole === undefined ? defaultRole(set, inId, outId) : chosenRole;
  const title = `${playerName(inId)} nie był na boisku. Wszedł na zmianę?`;

  return (
    <div className="substitution-prompt" role="group" aria-label={title}>
      <strong>{title}</strong> <small>Możesz rejestrować dalej bez odpowiedzi.</small>
      <div className="prompt-choices">
        <label>
          Za kogo
          <select value={outId ?? ''} onChange={(e) => setOutId((e.target.value || null) as Id | null)}>
            <option value="">wybierz</option>
            {outgoingPlayers(question.replay).map(({ id }) => (
              <option key={id} value={id}>
                {playerName(id)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Rola
          <select
            value={role ?? ''}
            onChange={(e) => setChosenRole((e.target.value || null) as PlayerRole | null)}
          >
            <option value="">bez roli</option>
            {playerRoles.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="choice-button selected"
          disabled={outId === null}
          onClick={() => outId && onSave({ outId, inId, role })}
        >
          Tak, zapisz zmianę
        </button>
        <button className="choice-button" onClick={onDismiss}>
          Nie
        </button>
      </div>
    </div>
  );
}

export default SubstitutionPrompt;
