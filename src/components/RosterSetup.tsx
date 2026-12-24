import { useState } from 'react';
import { roster } from '../data/mockData';
import type { Id } from '../utils/ids';

interface RosterSetupProps {
  activePlayers: Id[];
  matchPlayersCount: number;
  lockedPlayers: Set<Id>; // są w ustawieniu któregoś seta
  onTogglePlayer: (playerId: Id) => void;
}

// Skład meczowy: wybór zawodników biorących udział w meczu.
function RosterSetup({
  activePlayers,
  matchPlayersCount,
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
            {matchPlayersCount} z {roster.length} zawodników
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
            {roster.map((player) => (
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
                  checked={activePlayers.includes(player.id)}
                  disabled={
                    lockedPlayers.has(player.id) && activePlayers.includes(player.id)
                  }
                  onChange={() => onTogglePlayer(player.id)}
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
