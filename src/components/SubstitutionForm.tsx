import { useContext, useState } from 'react';
import { playerRoles } from '../data/roles';
import type { PlayerRole } from '../data/roles';
import type { SetReplay } from '../domain/replay';
import { defaultRole, incomingPlayers, outgoingPlayers } from '../domain/substitutions';
import type { MatchPlayer, MatchSet, Rotation, Substitution } from '../types';
import type { Id } from '../utils/ids';
import { PlayerNamesContext } from '../utils/playerNames';

interface SubstitutionFormProps {
  set: MatchSet;
  replay: SetReplay; // set w miejscu, w które trafi zmiana
  players: MatchPlayer[]; // skład meczowy
  description: string; // od kiedy zmiana działa
  onSave: (substitution: Omit<Substitution, 'kind' | 'id'>, addNext: boolean) => void;
  onCancel: () => void;
}

// Strefy w takim układzie, jak wyglądają na boisku (siatka u góry).
const COURT_ORDER: Rotation[] = [4, 3, 2, 5, 6, 1];

// Zmiana zawodnika: kto schodzi, kto wchodzi i w jakiej roli.
function SubstitutionForm({
  set,
  replay,
  players,
  description,
  onSave,
  onCancel,
}: SubstitutionFormProps) {
  const playerName = useContext(PlayerNamesContext);
  const [outId, setOutId] = useState<Id | null>(null);
  const [inId, setInId] = useState<Id | null>(null);
  // undefined: nie wybrano, więc pokazujemy podpowiedź.
  const [chosenRole, setChosenRole] = useState<PlayerRole | null | undefined>(undefined);

  const outgoing = outgoingPlayers(replay);
  const incoming = incomingPlayers(players, replay);
  const role = chosenRole === undefined ? defaultRole(set, inId, outId) : chosenRole;
  const liberoId = replay.activeConfig?.libero?.playerId;
  const canSave = outId !== null && inId !== null;

  function save(addNext: boolean) {
    if (outId && inId) {
      onSave({ outId, inId, role }, addNext);
    }
  }

  const outButton = (id: Id, zone: Rotation | null) => (
    <button
      key={id}
      className={`choice-button ${outId === id ? 'selected' : ''}`}
      aria-pressed={outId === id}
      onClick={() => setOutId(id)}
    >
      {zone && <small>P{zone}</small>} {playerName(id)}
    </button>
  );

  return (
    <section className="substitution-form" aria-label="Zmiana zawodnika">
      <div className="panel-heading registration-heading">
        <h2>Zmiana zawodnika</h2>
      </div>
      <p className="section-description">{description}</p>

      <div className="action-section" role="group" aria-label="Kto schodzi?">
        <p className="section-description">1. Kto schodzi?</p>
        <div className="choice-grid action-grid court-choices">
          {COURT_ORDER.map((zone) => outButton(outgoing.find((item) => item.zone === zone)!.id, zone))}
        </div>
        {outgoing
          .filter(({ zone }) => zone === null)
          .map(({ id }) => (
            <div className="waiting-player" key={id}>
              {outButton(id, null)}
              <span>{id === liberoId ? 'libero, teraz poza boiskiem' : 'teraz zastępuje go libero'}</span>
            </div>
          ))}
      </div>

      <div className="action-section" role="group" aria-label="Kto wchodzi?">
        <p className="section-description">2. Kto wchodzi?</p>
        {incoming.length > 0 ? (
          <div className="choice-grid">
            {incoming.map(({ id, number, name }) => (
              <button
                key={id}
                className={`choice-button ${inId === id ? 'selected' : ''}`}
                aria-pressed={inId === id}
                onClick={() => setInId(id)}
              >
                <small>{number}</small> {name}
              </button>
            ))}
          </div>
        ) : (
          <p className="insertion-problem">
            Wszyscy ze składu meczowego są już na boisku. Dodaj kogoś przyciskiem „Konfiguruj skład”.
          </p>
        )}
      </div>

      <div className="action-section" role="group" aria-label="Rola">
        <p className="section-description">3. Rola wchodzącego (opcjonalna)</p>
        <div className="choice-grid">
          {playerRoles.map(({ id, label }) => (
            <button
              key={id}
              className={`choice-button ${role === id ? 'selected' : ''}`}
              aria-pressed={role === id}
              // Drugie kliknięcie cofa wybór.
              onClick={() => setChosenRole(role === id ? null : id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <button className="register-button" disabled={!canSave} onClick={() => save(false)}>
        Zapisz
      </button>
      <div className="order-actions">
        <button className="cancel-button" disabled={!canSave} onClick={() => save(true)}>
          Zapisz i dodaj kolejną
        </button>
        <button className="cancel-button" onClick={onCancel}>
          Anuluj
        </button>
      </div>
    </section>
  );
}

export default SubstitutionForm;
