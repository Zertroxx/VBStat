import { useContext } from 'react';
import { playerRoles } from '../data/roles';
import type { PlayerRole } from '../data/roles';
import { peopleInSet, possibleMiddles, rolesInSet, rolesWithMiddles } from '../domain/roles';
import type { RoleChoices } from '../domain/roles';
import type { MatchSet, Rotation } from '../types';
import type { Id } from '../utils/ids';
import { PlayerNamesContext } from '../utils/playerNames';

interface SetRolesProps {
  set: MatchSet;
  choices: RoleChoices; // zmiany, których jeszcze nie zapisano
  onChange: (choices: RoleChoices) => void;
}

// Strefy w takim układzie, jak wyglądają na boisku (siatka u góry).
const COURT_ORDER: Rotation[] = [4, 3, 2, 5, 6, 1];

// Role w secie: wyliczone są od razu wpisane, a wybrać trzeba tylko brakujące.
function SetRoles({ set, choices, onChange }: SetRolesProps) {
  const playerName = useContext(PlayerNamesContext);
  const { zones, liberoId, others } = peopleInSet(set);
  const pairs = possibleMiddles(set.config);
  const roles = { ...rolesInSet(set), ...choices };
  const choose = (id: Id, role: PlayerRole | null) => onChange({ ...choices, [id]: role });

  if (zones.length === 0 && others.length === 0) {
    return null;
  }

  const card = (id: Id, place: string | null) => (
    <label className="role-card" key={id}>
      <span>
        {place && <small>{place}</small>} {playerName(id)}
      </span>
      <select
        aria-label={`Rola: ${playerName(id)}`}
        value={roles[id] ?? ''}
        onChange={(e) => choose(id, (e.target.value || null) as PlayerRole | null)}
      >
        <option value="">bez roli</option>
        {playerRoles.map((role) => (
          <option key={role.id} value={role.id}>
            {role.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section className="set-roles" aria-label="Role w tym secie">
      <h3>Role w tym secie (opcjonalne)</h3>
      <p className="system-hint">
        {zones.length > 0
          ? 'Wyliczone z ustawienia na początku seta. Popraw tylko to, co się nie zgadza.'
          : 'W tym secie nie podano ustawienia, więc role można wybrać tylko ręcznie.'}
      </p>

      {pairs.length > 0 && set.config && (
        <div className="role-question" role="group" aria-label="Kto grał na środku?">
          <strong>Kto grał na środku?</strong>
          {pairs.map((pair) => {
            const isChosen = pair.every((id) => roles[id] === 'middle');
            return (
              <button
                type="button"
                key={pair[0]}
                className={`choice-button ${isChosen ? 'selected' : ''}`}
                aria-pressed={isChosen}
                onClick={() => onChange({ ...choices, ...rolesWithMiddles(set.config!, pair) })}
              >
                {pair.map(playerName).join(' i ')}
              </button>
            );
          })}
        </div>
      )}

      {zones.length > 0 ? (
        <>
          <p className="net-label">siatka</p>
          <div className="zone-grid">
            {COURT_ORDER.map((zone) => card(zones.find((item) => item.zone === zone)!.id, `P${zone}`))}
            {liberoId && card(liberoId, 'spoza szóstki')}
          </div>
          {others.length > 0 && (
            <>
              <h3>Weszli w trakcie seta</h3>
              {others.map(({ id, eventCount }) => (
                <div
                  className="role-question"
                  role="group"
                  aria-label={`Rola: ${playerName(id)}`}
                  key={id}
                >
                  <span>
                    <strong>{playerName(id)}</strong> <small>zdarzenia: {eventCount}</small>
                  </span>
                  <div>
                    {playerRoles.map((role) => (
                      <button
                        type="button"
                        key={role.id}
                        className={`choice-button ${roles[id] === role.id ? 'selected' : ''}`}
                        aria-pressed={roles[id] === role.id}
                        // Drugie kliknięcie cofa wybór.
                        onClick={() => choose(id, roles[id] === role.id ? null : role.id)}
                      >
                        {role.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}
        </>
      ) : (
        <div className="zone-grid">{others.map(({ id }) => card(id, null))}</div>
      )}
    </section>
  );
}

export default SetRoles;
