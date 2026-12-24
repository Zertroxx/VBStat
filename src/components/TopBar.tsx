import type { ReactNode } from 'react';
import type { Match } from '../types';
import { formatDate } from '../utils/eventDisplay';

interface TopBarProps {
  match: Match;
  setNumber: number;
  children: ReactNode; // przyciski pliku meczu
}

// Górny pasek: nazwa aplikacji i dane meczu.
function TopBar({ match, setNumber, children }: TopBarProps) {
  const { team, opponent, date } = match;

  return (
    <header className="topbar">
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
