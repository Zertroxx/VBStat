import { useState } from 'react';
import { roster } from '../data/mockData';

interface RosterSetupProps {
  activePlayers: number[];
  matchPlayersCount: number;
  onTogglePlayer: (playerId: number) => void;
}

// Skład meczowy: wybór zawodników biorących udział w meczu.
function RosterSetup({
  activePlayers,
  matchPlayersCount,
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
              <label className="roster-checkbox" key={player.id}>
                <input
                  type="checkbox"
                  checked={activePlayers.includes(player.id)}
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
