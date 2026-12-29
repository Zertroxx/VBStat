import { useEffect, useState, useSyncExternalStore } from 'react';
import BackupScreen from '../components/BackupScreen';
import CompetitionsScreen from '../components/CompetitionsScreen';
import AccountBar from '../components/AccountBar';
import FirstTeam from '../components/FirstTeam';
import DraftWarning from '../components/DraftWarning';
import LoginScreen from '../components/LoginScreen';
import MainMenu from '../components/MainMenu';
import MatchDetails from '../components/MatchDetails';
import MatchesScreen from '../components/MatchesScreen';
import MatchQuestion from '../components/MatchQuestion';
import NewMatch from '../components/NewMatch';
import ReopenMatch from '../components/ReopenMatch';
import ReplaceMatch from '../components/ReplaceMatch';
import AdvancedStatsScreen from '../components/AdvancedStatsScreen';
import StatsScreen from '../components/StatsScreen';
import TeamsScreen from '../components/TeamsScreen';
import { teamPlayers } from '../domain/teams';
import { createMatch, reopenMatch } from '../domain/setOperations';
import { readLastBackup } from '../storage/backupFile';
import { exportMatch } from '../storage/matchFile';
import type { Accounts, AccountState } from '../account/accounts';
import type { MatchEntry, MatchSync } from '../database/matchSync';
import type { RemoteBackup } from '../database/remoteBackup';
import type { RemoteCompetitions } from '../database/remoteCompetitions';
import type { RemoteSharing } from '../database/remoteSharing';
import type { RemoteTeams } from '../database/remoteTeams';
import { addTeam } from '../domain/teamEdits';
import type { Stores } from '../storage/stores';
import type { Match, TeamData } from '../types';
import {
  accountNotice,
  emptyDatabaseNotice,
  readOnlyNotice,
  remoteTeamStatus,
  waitingNotice,
} from '../utils/accountText';
import { countTeams } from '../utils/teamText';
import { newId } from '../utils/ids';
import { describeLastBackup } from '../utils/backupText';
import { reloadPage } from '../utils/reloadPage';
import { APP_VERSION, describeVersion } from '../utils/version';
import { useBackupReminder } from './useBackupReminder';
import { useCompetitions } from './useCompetitions';
import { useMatchList } from './useMatchList';
import { useNewVersion } from './useNewVersion';
import { useRemoteTeams } from './useRemoteTeams';
import { useSharing } from './useSharing';
import { useScreen } from './useScreen';
import type { Screen } from './useScreen';
import { useStoredMatch } from './useStoredMatch';
import { useTeamData } from './useTeamData';
import type { Id } from '../utils/ids';
import MatchScreen from '../components/MatchScreen';
import { useMatchActions } from './useMatchActions';
import type { FileNotice } from './useMatchActions';
import { useRegistration } from './useRegistration';

// Pierwszy mecz, gdy w przeglądarce nie ma żadnego: pierwsza niezarchiwizowana
// drużyna z listy i ośmiu jej zawodników.
function createFirstMatch(data: TeamData): Match {
  const { id, name } = data.teams.find(({ isArchived }) => !isArchived) ?? data.teams[0];
  const players = teamPlayers(data, id, null).slice(0, 8);
  return createMatch({ id, name }, players.map((player) => ({ ...player, isActive: true })));
}

// Zastępczy mecz, dopóki zalogowana osoba żadnego nie rozpoczęła. Nigdzie się nie
// zapisuje i nie widać go na ekranach.
const NO_TEAM = { id: newId(), name: '' };

// Mecz z tej przeglądarki w postaci wiersza listy: bez logowania jest tylko jeden.
const browserEntry = ({ id, team, date, opponent, sets }: Match): MatchEntry => ({
  id,
  team,
  date,
  opponent,
  competitionId: null,
  sets,
  changedAt: '',
  isCurrent: true,
  isPending: false,
  isElsewhere: false,
  question: null,
});

const NO_TEAMS: TeamData = { teams: [], players: [], memberships: [] };
const NO_SUBSCRIPTION = () => () => {};
const UNDO_CLEARED =
  'Pobrano z bazy inną wersję tego meczu, więc wcześniejszych zmian nie da się już cofnąć przyciskiem „Cofnij”. Możesz je poprawić w historii.';
const SIGN_OUT_LIMIT = 4000; // tyle najwyżej czekamy na wysłanie zmian

interface WorkspaceProps {
  userId: string | null; // czyje dane z bazy; null: dane tej przeglądarki
  stores: Stores;
  accounts: Accounts;
  accountState: AccountState;
  databaseTeams: RemoteTeams;
  databaseBackup: RemoteBackup;
  databaseSharing: RemoteSharing;
  databaseCompetitions: RemoteCompetitions;
  createSync: (userId: string) => MatchSync;
}

// Wszystkie ekrany na jednym zestawie danych. Przechowuje wspólny stan
// i przekazuje go do paneli.
function Workspace({
  userId,
  stores,
  accounts,
  accountState,
  databaseTeams,
  databaseBackup,
  databaseSharing,
  databaseCompetitions,
  createSync,
}: WorkspaceProps) {
  // Komunikat po wczytaniu lub zmianie meczu, także o problemie.
  const [fileNotice, setFileNotice] = useState<FileNotice | null>(null);
  // Zmienia się po wczytaniu innego meczu, żeby formularze zaczęły od nowa.
  const [matchKey, setMatchKey] = useState(0);
  // Zmienia się po anulowaniu nowego meczu, żeby formularz był znów pusty.
  const [newMatchKey, setNewMatchKey] = useState(0);

  // Skąd otwarto formularz nowego meczu, żeby „Anuluj” tam wróciło.
  const [newMatchFrom, setNewMatchFrom] = useState<Screen>('details');

  // Przy których meczach otwarto statystyki zaawansowane. null: wszystkie mecze.
  // key zmienia się razem z wyborem, żeby ekran zaczął od nowa.
  const [advancedStart, setAdvancedStart] = useState<{ key: number; matchIds: Id[] | null }>({
    key: 0,
    matchIds: null,
  });

  const screens = useScreen();
  const { account } = accountState;
  const isAdmin = account?.role?.isAdmin === true;

  const [sync] = useState(() => (userId === null ? null : createSync(userId)));
  const syncState = useSyncExternalStore(
    sync?.subscribe ?? NO_SUBSCRIPTION,
    sync?.getState ?? (() => null)
  );
  useEffect(() => sync?.start(), [sync]);
  const isSignedIn = account !== null;
  useEffect(() => sync?.setSignedIn(isSignedIn), [sync, isSignedIn]);

  // Po zalogowaniu ekran logowania nie ma już nic do pokazania.
  const isLoginVisible = screens.screen === 'login' && !accountState.account;

  const remoteTeams = useRemoteTeams(databaseTeams, userId, isSignedIn);
  const competitions = useCompetitions(
    databaseCompetitions,
    userId,
    ['menu', 'matches', 'competitions', 'details', 'newMatch'].includes(screens.screen)
  );

  // Zanim zniknie widok danych z bazy, próbuje wysłać ostatnie zmiany.
  async function signOut() {
    if (sync) {
      const isSent = await Promise.race([
        sync.finish(),
        new Promise<false>((resolve) => setTimeout(() => resolve(false), SIGN_OUT_LIMIT)),
      ]);
      const warning =
        'Nie wszystkie zmiany trafiły do bazy. Zostaną w tej przeglądarce i wyślą się po następnym zalogowaniu.\n\nWylogować?';
      if (!isSent && !window.confirm(warning)) {
        return;
      }
    }
    accounts.signOut();
    sync?.forgetSent();
  }

  function openFromMenu(screen: Screen) {
    accounts.dismissNotice();
    if (isClosed) {
      setFileNotice(null); // był już widoczny w menu
    }
    if (screen === 'teams') {
      void remoteTeams.reload();
    }
    screens.open(screen);
  }

  const teams = useTeamData(stores.teams);
  const teamData = userId === null ? teams.data : (remoteTeams.data ?? NO_TEAMS);
  const storedMatch = useStoredMatch(
    sync?.store ?? stores.matches,
    () => (sync ? createMatch(NO_TEAM, []) : createFirstMatch(teamData)),
    showExternalChange
  );
  const { match, setMatch } = storedMatch;

  const hasMatch = match.team.id !== NO_TEAM.id;
  // Zakończonego meczu nie ma na ekranach, na których można go zmienić.
  const isClosed = match.isFinished === true;
  // Pytanie o mecz zajmuje miejsce ekranów, na których można go zmienić.
  const matchQuestion = syncState?.question ?? null;
  const isQuestionVisible =
    matchQuestion !== null && (screens.screen === 'match' || screens.screen === 'details');
  const canBackUp = sync !== null && isAdmin; // także: nadal zalogowany
  const isBackupVisible = screens.screen === 'backup' && canBackUp;
  const isMatchVisible = screens.screen === 'match' && hasMatch && !isClosed && !isQuestionVisible;
  const isMenuVisible =
    screens.screen === 'menu' ||
    (screens.screen === 'login' && !isLoginVisible) ||
    (['matches', 'competitions'].includes(screens.screen) && !sync) ||
    (screens.screen === 'backup' && !canBackUp) ||
    (isClosed && !isQuestionVisible && ['match', 'details'].includes(screens.screen)) ||
    (!hasMatch && ['match', 'details', 'stats'].includes(screens.screen));
  const backupReminder = useBackupReminder(sync, isMenuVisible && canBackUp);
  const isNewVersion = useNewVersion();
  const [isAnswering, setIsAnswering] = useState(false);
  const isListVisible = screens.screen === 'matches' && sync !== null;
  const isAdvancedVisible = screens.screen === 'advancedStats';
  const isCompetitionsVisible = screens.screen === 'competitions' && sync !== null;
  const matchList = useMatchList(
    sync,
    syncState,
    isListVisible || isBackupVisible || isAdvancedVisible || isCompetitionsVisible,
    isSignedIn
  );

  // Udostępniać można tylko to, co jest w bazie, więc po wysłaniu meczu pyta ponownie.
  const sharing = useSharing(
    databaseSharing,
    isSignedIn && userId !== null && (isListVisible || screens.screen === 'teams'),
    `${syncState?.status}:${syncState?.waiting.length}`
  );

  const isMatchOpen = screens.screen === 'match' && hasMatch && !isClosed;
  useEffect(() => {
    if (isMatchOpen) {
      sync?.open();
      return () => sync?.close();
    }
  }, [sync, isMatchOpen, match.id]);

  async function answer(action: () => Promise<void>) {
    setIsAnswering(true);
    await action();
    setIsAnswering(false);
  }
  const registration = useRegistration({
    match,
    setMatch,
    teamData,
    playerOrder: stores.playerOrder,
    matchKey,
    isMatchVisible,
  });
  const { video, resetForm, draft, currentSet } = registration;

  function showExternalChange(next: Match, isOther: boolean, isUndoCleared: boolean) {
    // Np. pobrany z bazy na nowym komputerze.
    if (isOther) {
      video.reset(next.sets);
      setMatchKey((key) => key + 1);
    }
    if (isUndoCleared) {
      setFileNotice({ text: UNDO_CLEARED, failed: false });
    }
    resetForm();
  }

  const actions = useMatchActions({
    sync,
    match,
    setMatch,
    storedMatch,
    hasMatch,
    teamData,
    screens,
    registration,
    setFileNotice,
    setMatchKey,
  });
  const {
    pending,
    setPending,
    afterDraft,
    setAfterDraft,
    reopening,
    setReopening,
    isReopening,
    replaceMatch,
    reopenListed,
    closeMatch,
    openFromList,
    exportListed,
    startMatch,
    importMatch,
    restorePrevious,
  } = actions;

  function openNewMatch(from: Screen) {
    setNewMatchFrom(from);
    screens.open('newMatch');
  }

  const noticeBar = fileNotice && (
    <p
      className={`file-notice ${fileNotice.failed ? 'failed' : ''}`}
      role={fileNotice.failed ? 'alert' : 'status'}
    >
      {fileNotice.text}
      <button className="link-button" onClick={() => setFileNotice(null)}>
        Zamknij
      </button>
    </p>
  );

  const matchScreen = (
    <MatchScreen
      registration={registration}
      match={match}
      setMatch={setMatch}
      teamData={teamData}
      syncState={syncState}
      isShared={sync !== null}
      isMatchVisible={isMatchVisible}
      matchKey={matchKey}
      notice={noticeBar}
      storageNotice={
        storedMatch.saveFailed
          ? 'Nie udało się zapisać ostatnich zmian w przeglądarce. Nie zamykaj strony.'
          : storedMatch.notice
      }
      onMenu={() => screens.open('menu')}
      onDetails={() => screens.open('details')}
      onFinishMatch={closeMatch}
    />
  );

  // Kopię czytamy tylko wtedy, gdy ją widać.
  const previousMatch =
    !sync && (screens.screen === 'details' || screens.screen === 'newMatch')
      ? storedMatch.loadPrevious()
      : null;
  const replaceQuestion = pending && (
    <ReplaceMatch
      pending={pending}
      current={match}
      previous={previousMatch}
      isShared={sync !== null}
      draftCount={draft.length}
      onExport={exportMatch}
      onConfirm={() => replaceMatch(pending)}
      onCancel={() => setPending(null)}
    />
  );

  const draftWarning = afterDraft && (
    <DraftWarning
      match={match}
      draftCount={draft.length}
      confirmLabel={afterDraft.label}
      onConfirm={() => {
        setAfterDraft(null);
        afterDraft.run();
      }}
      onReturn={() => {
        setAfterDraft(null);
        screens.open('match');
      }}
    />
  );

  // Raz otwarty ekran zostaje w tle, tylko niewidoczny. Dzięki temu film, szkic
  // akcji i niezapisane formularze są po powrocie takie same.
  return (
    <>
      {isLoginVisible && (
        <LoginScreen
          onSignIn={async (email, password) => {
            const result = await accounts.signIn(email, password);
            if (result === 'ok') {
              screens.open('menu');
            }
            return result;
          }}
          onMenu={() => screens.open('menu')}
        />
      )}
      {isMenuVisible && (
        <MainMenu
          match={hasMatch ? match : null}
          noMatchReason={
            syncState?.status === 'loading' || !remoteTeams.data
              ? remoteTeamStatus(null, remoteTeams.connection !== 'loading' && remoteTeams.connection !== 'ready', isAdmin)
              : teamData.teams.length > 0
                ? 'Nie ma jeszcze meczu'
                : 'Najpierw dodaj drużynę'
          }
          canReopen={!sync}
          canStartMatch={
            syncState?.status !== 'loading' &&
            teamData.teams.length > 0 &&
            (!hasMatch || storedMatch.canSave)
          }
          setNumber={currentSet.number}
          teamStatus={
            userId !== null
              ? remoteTeamStatus(
                  remoteTeams.data?.teams ?? null,
                  remoteTeams.connection === 'offline' || remoteTeams.connection === 'failed',
                  isAdmin
                )
              : countTeams(teams.data.teams.filter(({ isArchived }) => !isArchived).length)
          }
          accountBar={
            <AccountBar
              account={account}
              isFromDatabase={userId !== null}
              onSignIn={() => openFromMenu('login')}
              onSignOut={() => void signOut()}
            />
          }
          notice={
            accountNotice(accountState) ??
            (isClosed ? fileNotice?.text : null) ??
            (isAdmin && remoteTeams.data?.teams.length === 0
              ? emptyDatabaseNotice(teams.data.teams.length)
              : (waitingNotice(syncState?.waiting ?? []) ?? (sync ? storedMatch.notice : null)))
          }
          matchListStatus={
            !sync
              ? null
              : syncState?.waiting.length
                ? `Czeka na wysłanie: ${syncState.waiting.length}`
                : 'Mecze z bazy'
          }
          onOpenMatch={() => openFromMenu('match')}
          onNewMatch={() => {
            setNewMatchFrom('menu');
            openFromMenu('newMatch');
          }}
          onReopenMatch={() => {
            setMatch(reopenMatch);
            openFromMenu('match');
          }}
          onOpenMatches={() => {
            setFileNotice(null);
            setAfterDraft(null);
            setReopening(null);
            openFromMenu('matches');
          }}
          competitionsStatus={
            sync
              ? `Trwające: ${competitions.list.filter(({ isFinished }) => !isFinished).length}`
              : null
          }
          onOpenCompetitions={() => openFromMenu('competitions')}
          onOpenTeams={() => openFromMenu('teams')}
          backupStatus={canBackUp ? describeLastBackup(readLastBackup()) : null}
          backupReminder={backupReminder}
          version={describeVersion(APP_VERSION)}
          isNewVersion={isNewVersion}
          onRefresh={() => {
            if (registration.confirmLeavingDraft()) {
              reloadPage();
            }
          }}
          onOpenStats={() => openFromMenu('stats')}
          onOpenAdvancedStats={() => {
            if (advancedStart.matchIds !== null) {
              setAdvancedStart({ key: advancedStart.key + 1, matchIds: null });
            }
            openFromMenu('advancedStats');
          }}
          onOpenBackup={() => openFromMenu('backup')}
        />
      )}
      {isBackupVisible && (
        <BackupScreen
          remote={databaseBackup}
          teamData={remoteTeams.connection === 'ready' ? remoteTeams.data : null}
          browserTeams={teams.data}
          matchCount={matchList.listedCount}
          findUnsent={sync.unsent}
          onSend={sync.finish}
          onRestored={() => {
            void remoteTeams.reload();
            matchList.reload();
          }}
          onMatches={() => screens.open('matches')}
          onTeams={() => screens.open('teams')}
          onMenu={() => screens.open('menu')}
        />
      )}
      {isListVisible && (
        <MatchesScreen
          entries={
            isClosed
              ? matchList.entries.map((entry) => ({ ...entry, isCurrent: false }))
              : matchList.entries
          }
          connection={matchList.connection}
          sharing={sharing}
          competitions={competitions.list}
          canRemove={isAdmin}
          canStart={teamData.teams.some(({ isArchived }) => !isArchived)}
          notice={noticeBar}
          warning={
            draftWarning ||
            (reopening && (
              <ReopenMatch
                match={reopening}
                isBusy={isReopening}
                onConfirm={() => void reopenListed(reopening.id)}
                onCancel={() => setReopening(null)}
              />
            ))
          }
          onOpen={(id) => openFromList(id, 'match', 'Porzuć szkic i otwórz mecz')}
          onStats={(id) => openFromList(id, 'stats', 'Porzuć szkic i pokaż statystyki')}
          onAdvancedStats={(id) => {
            setAdvancedStart({ key: advancedStart.key + 1, matchIds: [id] });
            screens.open('advancedStats');
          }}
          onExport={exportListed}
          onRemove={async (id) => {
            const outcome = await sync.remove(id);
            if (outcome.kind === 'ok') {
              matchList.forget(id);
              matchList.reload();
            }
            return outcome;
          }}
          onNew={() => openNewMatch('matches')}
          onRetry={matchList.reload}
          onMenu={() => screens.open('menu')}
        />
      )}
      {sync && screens.wasOpened('competitions') && (
        <CompetitionsScreen
          teams={teamData.teams.filter(({ isArchived }) => !isArchived)}
          competitions={competitions}
          entries={matchList.entries}
          connection={matchList.connection}
          match={hasMatch ? match : null}
          read={sync.read}
          isVisible={isCompetitionsVisible}
          onStats={(matchIds) => {
            setAdvancedStart({ key: advancedStart.key + 1, matchIds });
            screens.open('advancedStats');
          }}
          onRetry={matchList.reload}
          onMenu={() => screens.open('menu')}
        />
      )}
      {isQuestionVisible && (
        <MatchQuestion
          question={matchQuestion}
          match={match}
          isBusy={isAnswering}
          onTakeOver={() => void answer(() => sync!.takeOver())}
          onChoose={(choice) =>
            void answer(() =>
              sync!.resolve(choice, (rejected) => exportMatch(rejected, 'odrzucona-wersja'))
            )
          }
          onSaveAgain={() => void answer(() => sync!.saveAgain())}
          onExport={() => exportMatch(match)}
          onStats={() => screens.open('stats')}
          onMenu={() => screens.open('menu')}
        />
      )}
      {screens.wasOpened('match') && <div hidden={!isMatchVisible}>{matchScreen}</div>}
      {screens.wasOpened('details') && (
        <div hidden={screens.screen !== 'details' || isQuestionVisible || !hasMatch || isClosed}>
          <MatchDetails
            key={`${matchKey}:${match.id}`}
            match={match}
            data={teamData}
            competitions={userId === null ? null : competitions}
            previous={previousMatch}
            isShared={sync !== null}
            canReplace={storedMatch.canSave}
            notice={
              screens.screen === 'details' && (
                <>
                  {noticeBar}
                  {syncState?.problem && (
                    <p className="storage-notice" role="alert">
                      Nie wysłano meczu do bazy. {syncState.problem}
                    </p>
                  )}
                </>
              )
            }
            question={pending?.kind !== 'new' && replaceQuestion}
            onSave={(changes) => setMatch((current) => ({ ...current, ...changes }))}
            onNewMatch={() => openNewMatch('details')}
            onExport={() => exportMatch(match)}
            onImport={importMatch}
            onRestore={restorePrevious}
            onBack={() => screens.open('match')}
            onMenu={() => screens.open('menu')}
          />
        </div>
      )}
      {screens.wasOpened('newMatch') && (
        <div hidden={screens.screen !== 'newMatch'}>
          <NewMatch
            key={`${matchKey}:${newMatchKey}`}
            current={match}
            data={teamData}
            competitions={userId === null ? null : competitions}
            notice={screens.screen === 'newMatch' && noticeBar}
            question={sync ? draftWarning : pending?.kind === 'new' && replaceQuestion}
            onStart={startMatch}
            onCancel={() => {
              setNewMatchKey(newMatchKey + 1);
              setAfterDraft(null);
              screens.open(newMatchFrom === 'details' && !hasMatch ? 'menu' : newMatchFrom);
            }}
            onMenu={() => screens.open('menu')}
          />
        </div>
      )}
      {screens.wasOpened('stats') && (
        <StatsScreen
          key={matchKey}
          match={match}
          isVisible={screens.screen === 'stats' && hasMatch}
          onMenu={() => screens.open('menu')}
        />
      )}
      {screens.wasOpened('advancedStats') && (
        <AdvancedStatsScreen
          key={`advanced:${advancedStart.key}`}
          entries={sync ? matchList.entries : [browserEntry(match)]}
          connection={sync ? matchList.connection : 'ready'}
          match={hasMatch ? match : null}
          read={sync?.read ?? null}
          startMatchIds={advancedStart.matchIds}
          isVisible={isAdvancedVisible}
          onRetry={matchList.reload}
          onMenu={() => screens.open('menu')}
        />
      )}
      {screens.wasOpened('teams') && (
        <div hidden={screens.screen !== 'teams'}>
          {userId === null ? (
            <TeamsScreen
              key="browser"
              data={teamData}
              canEdit={teams.canSave}
              notice={teams.notice}
              match={match}
              loadPreviousMatch={storedMatch.loadPrevious}
              onChange={teams.change}
              onMenu={() => screens.open('menu')}
            />
          ) : remoteTeams.data?.teams.length ? (
            <TeamsScreen
              key="database"
              data={remoteTeams.data}
              canEdit
              notice={remoteTeams.problem ?? readOnlyNotice(remoteTeams.connection)}
              match={match}
              loadPreviousMatch={storedMatch.loadPrevious}
              isShared
              canManage={isAdmin}
              isReadOnly={!remoteTeams.canChange}
              sharing={sharing}
              onChange={remoteTeams.change}
              onMenu={() => screens.open('menu')}
            />
          ) : (
            <FirstTeam
              waiting={
                remoteTeams.connection === 'ready'
                  ? null
                  : remoteTeams.connection === 'loading'
                    ? 'loading'
                    : 'failed'
              }
              canAdd={isAdmin}
              isDisabled={!remoteTeams.canChange}
              problem={remoteTeams.problem}
              onAdd={(name) => {
                const empty = remoteTeams.data;
                if (empty) {
                  void remoteTeams.change(addTeam(empty, newId(), name));
                }
              }}
              onRetry={() => void remoteTeams.reload()}
              onMenu={() => screens.open('menu')}
            />
          )}
        </div>
      )}
    </>
  );
}

export default Workspace;
