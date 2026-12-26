import type { Match } from '../types';
import { formatDate } from '../utils/eventDisplay';
import MatchStatsView from './MatchStatsView';

interface StatsScreenProps {
  match: Match;
  isVisible: boolean;
  onMenu: () => void;
}

// Ekran statystyk bieżącego meczu. Ukryty pamięta wybór, ale niczego nie liczy.
function StatsScreen({ match, isVisible, onMenu }: StatsScreenProps) {
  const { team, opponent, date } = match;
  return (
    <div className="app teams-screen stats-screen" hidden={!isVisible}>
      {isVisible && (
        <header className="topbar">
          <button className="secondary-button" onClick={onMenu}>
            Menu
          </button>
          <strong className="app-name">VBStat</strong>
          <h1>Statystyki podstawowe</h1>
          <div className="match-info">
            <strong>{opponent ? `${team.name} – ${opponent}` : team.name}</strong>
            <span>{date ? formatDate(date) : 'Data nieuzupełniona'}</span>
          </div>
        </header>
      )}
      <MatchStatsView match={match} isVisible={isVisible} />
    </div>
  );
}

export default StatsScreen;
