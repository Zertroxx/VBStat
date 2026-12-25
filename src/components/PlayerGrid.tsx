import type { MatchPlayer, SelectedPlayer } from '../types';
import Jersey from './Jersey';

interface PlayerGridProps {
  groups: MatchPlayer[][]; // np. pierwszy skład i reszta
  selectedPlayer: SelectedPlayer;
  playersAllowed: boolean;
  teamAllowed: boolean;
  onSelectPlayer: (player: SelectedPlayer) => void;
}

// Karty zawodników w formie koszulek oraz karta "Drużyna" na końcu.
// Ponowne kliknięcie wybranej karty usuwa wybór.
// Nieaktywne są karty niezgodne z wybraną akcją i wynikiem, np. "Drużyna"
// przy ataku albo zawodnicy przy błędzie rotacji.
function PlayerGrid({
  groups,
  selectedPlayer,
  playersAllowed,
  teamAllowed,
  onSelectPlayer,
}: PlayerGridProps) {
  const teamCard = (
    <button
      className={`team-card ${selectedPlayer === 'team' ? 'selected' : ''}`}
      disabled={!teamAllowed}
      title={teamAllowed ? undefined : 'Ta akcja wymaga wyboru zawodnika'}
      onClick={() => onSelectPlayer(selectedPlayer === 'team' ? null : 'team')}
    >
      <span className="team-icon">★</span>
      <span className="player-name">Drużyna</span>
    </button>
  );

  return (
    <div className="player-groups">
      {(groups.length > 0 ? groups : [[]]).map((players, index, all) => (
        <div className="player-grid" key={index}>
          {players.map(({ id, number, name }) => (
            <button
              key={id}
              className={`player-card ${selectedPlayer === id ? 'selected' : ''}`}
              disabled={!playersAllowed}
              title={playersAllowed ? undefined : 'Ten wynik dotyczy całej drużyny'}
              onClick={() => onSelectPlayer(selectedPlayer === id ? null : id)}
            >
              <Jersey number={number} />
              <span className="player-name">{name}</span>
            </button>
          ))}
          {index === all.length - 1 && teamCard}
        </div>
      ))}
    </div>
  );
}

export default PlayerGrid;
