import type { ReactNode } from 'react';
import type { Match } from '../types';
import { formatDate } from '../utils/eventDisplay';

interface TopBarProps {
  match: Match;
  setNumber: number;
  badge: ReactNode; // stan zapisu w bazie
  onMenu: () => void;
  onDetails: () => void;
}

// Górny pasek: powrót do menu, nazwa aplikacji i dane meczu.
function TopBar({ match, setNumber, badge, onMenu, onDetails }: TopBarProps) {
  const { team, opponent, date } = match;

  return (
    <header className="topbar">
      <button className="secondary-button" onClick={onMenu}>
        Menu
      </button>
      <h1 title="Analiza meczu siatkarskiego">VBStat</h1>

      {badge}
      <div className="match-info">
        <strong>{opponent ? `${team.name} – ${opponent}` : team.name}</strong>
        <span>
          {date ? formatDate(date) : 'Data nieuzupełniona'} · Set {setNumber}
        </span>
      </div>
      <button className="secondary-button" onClick={onDetails}>
        Dane meczu
      </button>
    </header>
  );
}

export default TopBar;
