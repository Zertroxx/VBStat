import { useState } from 'react';
import type { MatchPlayer } from '../types';
import type { Id } from '../utils/ids';

interface RosterSetupProps {
  choices: MatchPlayer[]; // zawodnicy drużyny i ci, którzy są już w meczu
  archivedChoices: MatchPlayer[]; // z archiwum, na życzenie
  lockedPlayers: Set<Id>; // mają zdarzenia albo są w ustawieniu seta
  isTeamKnown: boolean; // false: drużyna z pliku, której nie ma na liście
  onTogglePlayer: (player: MatchPlayer) => void;
}

// Skład meczowy: wybór zawodników biorących udział w meczu.
function RosterSetup({
  choices,
  archivedChoices,
  lockedPlayers,
  isTeamKnown,
  onTogglePlayer,
}: RosterSetupProps) {
  const activeCount = choices.filter((player) => player.isActive).length;
  // Nowy mecz z pustym składem od razu pokazuje listę do uzupełnienia.
  const [showSetup, setShowSetup] = useState(activeCount === 0);
  const [showArchived, setShowArchived] = useState(false);
  const listed = showArchived ? [...choices, ...archivedChoices] : choices;

  return (
    <section className={`setup-section ${showSetup ? 'expanded' : ''}`}>
      <div className="setup-heading">
        <div className="roster-title">
          <h2>Skład meczowy</h2>
          <p>
            {activeCount} z {choices.length} zawodników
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
            {choices.some((player) => player.isActive && lockedPlayers.has(player.id)) &&
              ' Nie można odznaczyć tych, którzy mają zdarzenia lub są w ustawieniu seta.'}
          </p>
          {!isTeamKnown && (
            <p className="section-description">
              Drużyny z tego meczu nie ma na liście w tej przeglądarce, więc do składu nie można
              dodać nowych osób. Zapisane zdarzenia i zawodnicy działają normalnie.
            </p>
          )}

          <div className="checkbox-grid">
            {listed.map((player) => (
              <label
                className="roster-checkbox"
                key={player.id}
                title={
                  player.isActive && lockedPlayers.has(player.id)
                    ? 'Zawodnik ma zdarzenia lub jest w ustawieniu seta'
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
          {archivedChoices.length > 0 && (
            <button className="link-button" onClick={() => setShowArchived(!showArchived)}>
              {showArchived
                ? 'Ukryj zarchiwizowanych'
                : `Pokaż zarchiwizowanych (${archivedChoices.length})`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export default RosterSetup;
