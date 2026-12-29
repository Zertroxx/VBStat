import type { ReactNode } from 'react';
import { describeMatch } from '../storage/matchFile';
import type { Match } from '../types';

interface MainMenuProps {
  match: Match | null; // null: nie rozpoczęto jeszcze żadnego
  noMatchReason: string; // np. „Najpierw dodaj drużynę”
  canReopen: boolean; // bez logowania nie ma listy, więc zakończony mecz otwiera się stąd
  canStartMatch: boolean;
  setNumber: number;
  teamStatus: string;
  accountBar: ReactNode;
  notice: string | null;
  matchListStatus: string | null; // null: bez logowania nie ma listy meczów
  competitionsStatus: string | null; // null: bez logowania nie ma rozgrywek
  backupStatus: string | null; // null: kopię bazy pobiera tylko admin
  backupReminder: string | null; // null: nie trzeba teraz przypominać
  version: string | null; // np. „Wersja z 29.12.2026, 12:40”
  isNewVersion: boolean;
  onRefresh: () => void;
  onOpenMatch: () => void;
  onNewMatch: () => void;
  onReopenMatch: () => void;
  onOpenMatches: () => void;
  onOpenCompetitions: () => void;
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

type MatchTileProps = Pick<
  MainMenuProps,
  | 'match'
  | 'noMatchReason'
  | 'canReopen'
  | 'canStartMatch'
  | 'setNumber'
  | 'onOpenMatch'
  | 'onNewMatch'
  | 'onReopenMatch'
>;

// Rejestrowanie ma osobne przyciski, bo z menu wraca się do meczu w toku albo
// zaczyna nowy. Wyróżniony jest ten, który zwykle jest potrzebny.
function MatchTile({
  match,
  noMatchReason,
  canReopen,
  canStartMatch,
  setNumber,
  onOpenMatch,
  onNewMatch,
  onReopenMatch,
}: MatchTileProps) {
  const isInProgress = match !== null && !match.isFinished;
  return (
    <section
      className={`menu-tile with-buttons ${isInProgress || canStartMatch ? 'main' : ''}`}
      aria-label="Rejestrowanie meczu"
    >
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <rect x="3" y="6" width="26" height="20" rx="2" />
        <path d="M16 6v20M10 6v20M22 6v20" />
      </svg>
      <strong>Rejestrowanie meczu</strong>
      <span>Film, akcje, sety i historia meczu.</span>
      <span className="menu-status">
        {isInProgress
          ? `Bieżący mecz: ${match.opponent ? `${match.team.name} – ${match.opponent}` : match.team.name}, set ${setNumber}`
          : match && canStartMatch
            ? 'Żaden mecz nie jest w toku'
            : noMatchReason}
      </span>
      <div className="menu-buttons">
        {isInProgress && (
          <button className="primary-button" onClick={onOpenMatch}>
            Wróć do meczu
          </button>
        )}
        <button
          className={isInProgress ? 'secondary-button' : 'primary-button'}
          disabled={!canStartMatch}
          onClick={onNewMatch}
        >
          Nowy mecz
        </button>
        {match?.isFinished && canReopen && (
          <button className="secondary-button" onClick={onReopenMatch}>
            Edytuj ostatni mecz
          </button>
        )}
      </div>
    </section>
  );
}

// Menu główne: jeden kafelek na każdy działający moduł.
function MainMenu({
  match,
  noMatchReason,
  canReopen,
  canStartMatch,
  setNumber,
  teamStatus,
  accountBar,
  notice,
  matchListStatus,
  competitionsStatus,
  backupStatus,
  backupReminder,
  version,
  isNewVersion,
  onRefresh,
  onOpenMatch,
  onNewMatch,
  onReopenMatch,
  onOpenMatches,
  onOpenCompetitions,
  onOpenTeams,
  onOpenStats,
  onOpenAdvancedStats,
  onOpenBackup,
}: MainMenuProps) {
  const matchLabel = match?.isFinished ? 'Ostatni mecz' : 'Bieżący mecz';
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
      {isNewVersion && (
        <div className="file-notice" role="status">
          Jest nowa wersja aplikacji.
          <button className="secondary-button" onClick={onRefresh}>
            Odśwież
          </button>
        </div>
      )}
      {backupReminder && (
        <div className="file-notice failed" role="status">
          {backupReminder}
          <button className="secondary-button" onClick={onOpenBackup}>
            Zrób kopię
          </button>
        </div>
      )}
      <main>
        <h1>Co chcesz zrobić?</h1>
        <div className="menu-tiles">
          <MatchTile
            match={match}
            noMatchReason={noMatchReason}
            canReopen={canReopen}
            canStartMatch={canStartMatch}
            setNumber={setNumber}
            onOpenMatch={onOpenMatch}
            onNewMatch={onNewMatch}
            onReopenMatch={onReopenMatch}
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
          {competitionsStatus !== null && (
            <Tile
              title="Rozgrywki"
              description="Ligi i turnieje, bilans i podsumowanie drużyny."
              status={competitionsStatus}
              icon={<path d="M10 5h12v7a6 6 0 0 1-12 0zM10 7H5c0 5 2 7 5 7M22 7h5c0 5-2 7-5 7M16 18v5M10 27h12M13 23h6" />}
              onOpen={onOpenCompetitions}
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
            status={match ? `${matchLabel}: ${describeMatch(match)}` : 'Nie ma jeszcze meczu'}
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
                  ? `${matchLabel}: ${describeMatch(match)}`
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
        {version && <p className="menu-version">{version}</p>}
      </main>
    </div>
  );
}

export default MainMenu;
