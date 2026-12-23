import { useState } from 'react';
import { roster } from '../data/mockData';

interface RosterSetupProps {
  activePlayers: number[];
  matchPlayersCount: number;
  lockedPlayers: Set<number>; // są w ustawieniu któregoś seta
  onTogglePlayer: (playerId: number) => void;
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
    <section className="setup-section">
      <div className="setup-heading">
        <div>
          <h2>Skład meczowy</h2>
          <p>
            Wybrani zawodnicy: {matchPlayersCount} z {roster.length}
          </p>
        </div>

        <button
          className="secondary-button"
          onClick={() => setShowSetup(!showSetup)}
        >
          {showSetup ? 'Zamknij konfigurację' : 'Konfiguruj Skład'}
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
