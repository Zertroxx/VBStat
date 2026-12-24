import type { Player } from '../data/mockData';
import type { SelectedPlayer } from '../types';

interface PlayerGridProps {
  players: Player[];
  selectedPlayer: SelectedPlayer;
  playersAllowed: boolean;
  teamAllowed: boolean;
  onSelectPlayer: (player: SelectedPlayer) => void;
}

// Karty zawodników w formie koszulek oraz karta "Drużyna".
// Ponowne kliknięcie wybranej karty usuwa wybór.
// Nieaktywne są karty niezgodne z wybraną akcją i wynikiem, np. "Drużyna"
// przy ataku albo zawodnicy przy błędzie rotacji.
function PlayerGrid({
  players,
  selectedPlayer,
  playersAllowed,
  teamAllowed,
  onSelectPlayer,
}: PlayerGridProps) {
  return (
    <div className="player-grid">
      {players.map((player) => (
        <button
          key={player.id}
          className={`player-card ${selectedPlayer === player.id ? 'selected' : ''}`}
          disabled={!playersAllowed}
          title={playersAllowed ? undefined : 'Ten wynik dotyczy całej drużyny'}
          onClick={() =>
            onSelectPlayer(
              selectedPlayer === player.id ? null : player.id
            )
          }
        >
          <svg
            className="jersey-icon"
            viewBox="0 0 64 58"
            aria-hidden="true"
          >
            <path
              d="M20 5 L8 11 L2 27 L14 32 L19 24 L19 54 L45 54 L45 24 L50 32 L62 27 L56 11 L44 5 C41 10 37 13 32 13 C27 13 23 10 20 5 Z"
              fill="currentColor"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M24 7 C26 12 38 12 40 7"
              fill="none"
              stroke="#17202d"
              strokeWidth="2"
            />
            <text
              x="32"
              y="37"
              textAnchor="middle"
              fontSize="19"
              fontWeight="bold"
              fill="#17202d"
            >
              {player.number}
            </text>
          </svg>
          <span className="player-name">{player.name}</span>
        </button>
      ))}

      <button
        className={`team-card ${selectedPlayer === 'team' ? 'selected' : ''}`}
        disabled={!teamAllowed}
        title={teamAllowed ? undefined : 'Ta akcja wymaga wyboru zawodnika'}
        onClick={() =>
          onSelectPlayer(
            selectedPlayer === 'team' ? null : 'team'
          )
        }
      >
        <span className="team-icon">★</span>
        <span className="player-name">Drużyna</span>
      </button>
    </div>
  );
}

export default PlayerGrid;
