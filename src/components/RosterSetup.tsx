import { useState } from 'react';
import type { MatchPlayer } from '../types';
import type { Id } from '../utils/ids';

interface RosterSetupProps {
  choices: MatchPlayer[]; // zawodnicy drużyny i ci, którzy są już w meczu
  lockedPlayers: Set<Id>; // są w ustawieniu któregoś seta
  onTogglePlayer: (player: MatchPlayer) => void;
}

// Skład meczowy: wybór zawodników biorących udział w meczu.
function RosterSetup({
  choices,
  lockedPlayers,
  onTogglePlayer,
}: RosterSetupProps) {
  const [showSetup, setShowSetup] = useState(false);

  return (
    <section className={`setup-section ${showSetup ? 'expanded' : ''}`}>
      <div className="setup-heading">
        <div className="roster-title">
          <h2>Skład meczowy</h2>
          <p>
            {choices.filter((player) => player.isActive).length} z {choices.length} zawodników
          </p>
        </div>

        <button
          className="secondary-button"
          onClick={() => setShowSetup(!showSetup)}
        >
          {showSetup ? 'Zamknij konfigurację' : 'Konfiguruj skład'}
        </button>
      </div>

      {showSetup && (
        <div className="roster-config">
          <p className="section-description">
            Zaznacz zawodników biorących udział w meczu, również rezerwowych.
          </p>

          <div className="checkbox-grid">
            {choices.map((player) => (
              <label
                className="roster-checkbox"
                key={player.id}
                title={
                  lockedPlayers.has(player.id)
                    ? 'Zawodnik jest w ustawieniu seta'
                    : undefined
                }
              >
                <input
                  type="checkbox"
                  checked={player.isActive}
                  disabled={lockedPlayers.has(player.id) && player.isActive}
                  onChange={() => onTogglePlayer(player)}
                />
                <span className="small-number">#{player.number}</span>
                <span>{player.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export default RosterSetup;
