import type { ReactNode } from 'react';
import { describeMatch } from '../storage/matchFile';
import type { Match } from '../types';
import { countTeams } from '../utils/teamText';

interface MainMenuProps {
  match: Match;
  setNumber: number;
  teamCount: number;
  accountBar: ReactNode;
  notice: string | null;
  onOpenMatch: () => void;
  onOpenTeams: () => void;
  onOpenStats: () => void;
}

interface TileProps {
  title: string;
  description: string;
  status: string;
  isMain?: boolean;
  icon: ReactNode;
  onOpen: () => void;
}

function Tile({ title, description, status, isMain = false, icon, onOpen }: TileProps) {
  return (
    <button className={`menu-tile ${isMain ? 'main' : ''}`} onClick={onOpen}>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        {icon}
      </svg>
      <strong>{title}</strong>
      <span>{description}</span>
      <span className="menu-status">{status}</span>
    </button>
  );
}

// Menu główne: jeden kafelek na każdy działający moduł.
function MainMenu({
  match,
  setNumber,
  teamCount,
  accountBar,
  notice,
  onOpenMatch,
  onOpenTeams,
  onOpenStats,
}: MainMenuProps) {
  const { team, opponent } = match;

  return (
    <div className="app main-menu">
      <header className="topbar">
        <strong className="app-name">VBStat</strong>
        {accountBar}
      </header>
      {notice && (
        <p className="account-notice" role="status">
          {notice}
        </p>
      )}
      <main>
        <h1>Co chcesz zrobić?</h1>
        <div className="menu-tiles">
          <Tile
            title="Rejestrowanie meczu"
            description="Film, akcje, sety i historia meczu."
            status={`Bieżący mecz: ${opponent ? `${team.name} – ${opponent}` : team.name}, set ${setNumber}`}
            isMain
            icon={
              <>
                <rect x="3" y="6" width="26" height="20" rx="2" />
                <path d="M16 6v20M10 6v20M22 6v20" />
              </>
            }
            onOpen={onOpenMatch}
          />
          <Tile
            title="Drużyny i zawodnicy"
            description="Składy drużyn, numery i okresy gry."
            status={countTeams(teamCount)}
            icon={<path d="M11 5 4 9l2 6 3-1v13h14V14l3 1 2-6-7-4c-1 3-9 3-10 0z" />}
            onOpen={onOpenTeams}
          />
          <Tile
            title="Statystyki meczu"
            description="Punkty i zagrania zawodników oraz rotacje."
            status={`Bieżący mecz: ${describeMatch(match)}`}
            icon={<path d="M5 27h22M8 27V17M14 27V9M20 27v-7M26 27V13" />}
            onOpen={onOpenStats}
          />
        </div>
      </main>
    </div>
  );
}

export default MainMenu;
