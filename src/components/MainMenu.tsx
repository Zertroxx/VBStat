import type { ReactNode } from 'react';
import { describeMatch } from '../storage/matchFile';
import type { Match } from '../types';

interface MainMenuProps {
  match: Match | null; // null: nie rozpoczęto jeszcze żadnego
  noMatchReason: string; // np. „Najpierw dodaj drużynę”
  canStartMatch: boolean;
  setNumber: number;
  teamStatus: string;
  accountBar: ReactNode;
  notice: string | null;
  matchListStatus: string | null; // null: bez logowania nie ma listy meczów
  backupStatus: string | null; // null: kopię bazy pobiera tylko admin
  onOpenMatch: () => void;
  onOpenMatches: () => void;
  onOpenTeams: () => void;
  onOpenStats: () => void;
  onOpenAdvancedStats: () => void;
  onOpenBackup: () => void;
}

interface TileProps {
  title: string;
  description: string;
  status: string;
  isMain?: boolean;
  isDisabled?: boolean;
  icon: ReactNode;
  onOpen: () => void;
}

function Tile({ title, description, status, isMain = false, isDisabled = false, icon, onOpen }: TileProps) {
  return (
    <button className={`menu-tile ${isMain ? 'main' : ''}`} disabled={isDisabled} onClick={onOpen}>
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
  noMatchReason,
  canStartMatch,
  setNumber,
  teamStatus,
  accountBar,
  notice,
  matchListStatus,
  backupStatus,
  onOpenMatch,
  onOpenMatches,
  onOpenTeams,
  onOpenStats,
  onOpenAdvancedStats,
  onOpenBackup,
}: MainMenuProps) {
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
            status={
              match
                ? `Bieżący mecz: ${match.opponent ? `${match.team.name} – ${match.opponent}` : match.team.name}, set ${setNumber}`
                : noMatchReason
            }
            isMain={match !== null || canStartMatch}
            isDisabled={!match && !canStartMatch}
            icon={
              <>
                <rect x="3" y="6" width="26" height="20" rx="2" />
                <path d="M16 6v20M10 6v20M22 6v20" />
              </>
            }
            onOpen={onOpenMatch}
          />
          {matchListStatus !== null && (
            <Tile
              title="Przegląd meczów"
              description="Wszystkie mecze, ich wyniki i nowy mecz."
              status={matchListStatus}
              icon={<path d="M5 8h22M5 16h22M5 24h14" />}
              onOpen={onOpenMatches}
            />
          )}
          <Tile
            title="Drużyny i zawodnicy"
            description="Składy drużyn, numery i okresy gry."
            status={teamStatus}
            isMain={!match && !canStartMatch}
            icon={<path d="M11 5 4 9l2 6 3-1v13h14V14l3 1 2-6-7-4c-1 3-9 3-10 0z" />}
            onOpen={onOpenTeams}
          />
          <Tile
            title="Statystyki podstawowe"
            description="Punkty i zagrania zawodników oraz rotacje."
            status={match ? `Bieżący mecz: ${describeMatch(match)}` : 'Nie ma jeszcze meczu'}
            isDisabled={!match}
            icon={<path d="M5 27h22M8 27V17M14 27V9M20 27v-7M26 27V13" />}
            onOpen={onOpenStats}
          />
          <Tile
            title="Statystyki zaawansowane"
            description="Procenty, porównanie zawodników i wiele meczów."
            status={
              matchListStatus !== null
                ? 'Mecze z bazy'
                : match
                  ? `Bieżący mecz: ${describeMatch(match)}`
                  : 'Nie ma jeszcze meczu'
            }
            isDisabled={matchListStatus === null && !match}
            icon={<path d="M4 24l7-8 6 5 11-13M21 8h7v7" />}
            onOpen={onOpenAdvancedStats}
          />
        </div>
        {backupStatus !== null && (
          <div className="menu-extra">
            <button className="secondary-button" onClick={onOpenBackup}>
              Kopia zapasowa
            </button>
            <span>{backupStatus}</span>
          </div>
        )}
      </main>
    </div>
  );
}

export default MainMenu;
