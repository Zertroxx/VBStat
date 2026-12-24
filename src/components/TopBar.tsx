import type { ReactNode } from 'react';
import type { Match } from '../types';
import { formatDate } from '../utils/eventDisplay';

interface TopBarProps {
  match: Match;
  setNumber: number;
  onMenu: () => void;
  children: ReactNode; // przyciski pliku meczu
}

// Górny pasek: powrót do menu, nazwa aplikacji i dane meczu.
function TopBar({ match, setNumber, onMenu, children }: TopBarProps) {
  const { team, opponent, date } = match;

  return (
    <header className="topbar">
      <button className="secondary-button" onClick={onMenu}>
        Menu
      </button>
      <h1 title="Analiza meczu siatkarskiego">VBStat</h1>

      {children}

      <div className="match-info">
        <strong>{opponent ? `${team.name} – ${opponent}` : team.name}</strong>
        <span>
          {date ? formatDate(date) : 'Data nieuzupełniona'} · Set {setNumber}
        </span>
      </div>
    </header>
  );
}

export default TopBar;
