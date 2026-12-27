import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import ActionPanel from '../components/ActionPanel';
import type { PanelInsertion } from '../components/ActionPanel';
import EventHistory from '../components/EventHistory';
import type { Insertion } from '../components/EventHistory';
import { InsertionBanner, InsertionPreview } from '../components/InsertionPlace';
import BackupScreen from '../components/BackupScreen';
import AccountBar from '../components/AccountBar';
import FirstTeam from '../components/FirstTeam';
import DraftWarning from '../components/DraftWarning';
import LoginScreen from '../components/LoginScreen';
import MainMenu from '../components/MainMenu';
import MatchDetails from '../components/MatchDetails';
import MatchesScreen from '../components/MatchesScreen';
import MatchQuestion from '../components/MatchQuestion';
import NewMatch from '../components/NewMatch';
import PointWarningBar from '../components/PointWarningBar';
import RecordingList from '../components/RecordingList';
import ReopenMatch from '../components/ReopenMatch';
import ReplaceMatch from '../components/ReplaceMatch';
import type { PendingMatch } from '../components/ReplaceMatch';
import RosterSetup from '../components/RosterSetup';
import SetBar from '../components/SetBar';
import EventTimeEditor from '../components/EventTimeEditor';
import SetStatus from '../components/SetStatus';
import SubstitutionForm from '../components/SubstitutionForm';
import SubstitutionPrompt from '../components/SubstitutionPrompt';
import AdvancedStatsScreen from '../components/AdvancedStatsScreen';
import StatsScreen from '../components/StatsScreen';
import TeamsScreen from '../components/TeamsScreen';
import SyncBadge from '../components/SyncBadge';
import TopBar from '../components/TopBar';
import VideoPanel from '../components/VideoPanel';
import { actionTypes } from '../data/mockData';
import type { ActionId, ActionType, AttackTypeId } from '../data/mockData';
import {
  addRecording,
  createRecording,
  isRecordingUsed,
  matchRecordings,
  removeRecording,
  renameRecording,
  restoreRecording,
  reusableRecordings,
} from '../domain/recordings';
import { canStartRally, defaultPlace, planInsertion, setAtPlace } from '../domain/insertion';
import { archivedChoices, isTeamKnown, playersInUse } from '../domain/matchRoster';
import { endsWithDoublePoint, findPointWarnings } from '../domain/pointWarnings';
import { replaySet } from '../domain/replay';
import { setRoles } from '../domain/roles';
import { playerGroups, suggestedAction, suggestedPlayer } from '../domain/suggestions';
import { findServeHints } from '../domain/serveHints';
import { findSubstitutionQuestion } from '../domain/substitutions';
import { rosterChoices, teamPlayers, togglePlayer } from '../domain/teams';
import { isSubstitution } from '../domain/timeline';
import type { Place } from '../domain/timeline';
import { nextRotation, previousRotation } from '../domain/rotation';
import {
  addEvent,
  addSet,
  addSubstitution,
  canAddSet,
  canRemoveSet,
  configureSet,
  correctRotation,
  correctScore,
  createMatch,
  finishMatch,
  finishSet,
  insertEvents,
  isEmptyMatch,
  planRallyRemoval,
  previewAttackType,
  previewAttackZone,
  previewReceptionZone,
  removeEntry,
  removeRally,
  removeSet,
  reopenMatch,
  reopenSet,
  toggleFavorite,
  undoLast,
  updateEvent,
  updateOpponentEvent,
  updateSet,
} from '../domain/setOperations';
import { readLastBackup } from '../storage/backupFile';
import { exportMatch, matchTitle, readMatchFile } from '../storage/matchFile';
import type { Accounts, AccountState } from '../account/accounts';
import type { MatchEntry, MatchSync, Outcome } from '../database/matchSync';
import type { RemoteBackup } from '../database/remoteBackup';
import type { RemoteSharing } from '../database/remoteSharing';
import type { RemoteTeams } from '../database/remoteTeams';
import { addTeam } from '../domain/teamEdits';
import type { Stores } from '../storage/stores';
import type {
  GameEvent,
  Match,
  MatchPlayer,
  MatchSet,
  OpponentEventType,
  Recording,
  Rotation,
  SelectedPlayer,
  Substitution,
  TeamData,
  VideoMark,
} from '../types';
import {
  accountNotice,
  emptyDatabaseNotice,
  readOnlyNotice,
  remoteTeamStatus,
  waitingNotice,
} from '../utils/accountText';
import { getAssignee } from '../utils/assignment';
import { countTeams } from '../utils/teamText';
import { newId } from '../utils/ids';
import { describeInsertion } from '../utils/insertionText';
import { describeLastBackup } from '../utils/backupText';
import { isTyping } from '../utils/keyboard';
import { playerNames, PlayerNamesContext } from '../utils/playerNames';
import { useVideo } from '../video/useVideo';
import { parseYouTubeLink } from '../video/youtubeLink';
import { usePointAlerts } from './usePointAlerts';
import { useMatchList } from './useMatchList';
import { useRemoteTeams } from './useRemoteTeams';
import { useSharing } from './useSharing';
import { useScreen } from './useScreen';
import type { Screen } from './useScreen';
import { useStoredMatch } from './useStoredMatch';
import { useTeamData } from './useTeamData';
import type { Id } from '../utils/ids';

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
  createSync,
}: WorkspaceProps) {
  // Mecz, który zastąpi bieżący, jeśli użytkownik się zgodzi.
  const [pending, setPending] = useState<PendingMatch | null>(null);
  const [fileNotice, setFileNotice] = useState<{ text: string; failed: boolean } | null>(null);
  // Zmienia się po wczytaniu innego meczu, żeby formularze zaczęły od nowa.
  const [matchKey, setMatchKey] = useState(0);
  // Zmienia się po anulowaniu nowego meczu, żeby formularz był znów pusty.
  const [newMatchKey, setNewMatchKey] = useState(0);

  // Przejście do innego meczu, które czeka na zgodę na porzucenie szkicu akcji.
  const [afterDraft, setAfterDraft] = useState<{ label: string; run: () => void } | null>(null);
  // Zakończony mecz z listy, który czeka na zgodę na edycję.
  const [reopening, setReopening] = useState<Match | null>(null);
  const [isReopening, setIsReopening] = useState(false);
  // Skąd otwarto formularz nowego meczu, żeby „Anuluj” tam wróciło.
  const [newMatchFrom, setNewMatchFrom] = useState<Screen>('details');

  // Przy którym meczu otwarto statystyki zaawansowane. null: wszystkie mecze.
  // key zmienia się razem z wyborem, żeby ekran zaczął od nowa.
  const [advancedStart, setAdvancedStart] = useState<{ key: number; matchId: Id | null }>({
    key: 0,
    matchId: null,
  });

  const screens = useScreen();
  // Po pobraniu meczu z bazy użytkownik mógł już wyjść z listy.
  const latestScreen = useRef(screens.screen);
  useEffect(() => {
    latestScreen.current = screens.screen;
  }, [screens.screen]);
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
  const { match, setMatch, latestMatch } = storedMatch;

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
    (screens.screen === 'matches' && !sync) ||
    (screens.screen === 'backup' && !canBackUp) ||
    (isClosed && !isQuestionVisible && ['match', 'details'].includes(screens.screen)) ||
    (!hasMatch && ['match', 'details', 'stats'].includes(screens.screen));
  const [isAnswering, setIsAnswering] = useState(false);
  const isListVisible = screens.screen === 'matches' && sync !== null;
  const isAdvancedVisible = screens.screen === 'advancedStats';
  const matchList = useMatchList(
    sync,
    syncState,
    isListVisible || isBackupVisible || isAdvancedVisible,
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
  const [chosenPlayer, setSelectedPlayer] = useState<SelectedPlayer>(null);
  // Zaznaczony przez aplikację, więc zmienia się razem z rodzajem akcji.
  const [isChosenSuggested, setIsPlayerSuggested] = useState(false);
  // null: jeszcze nie wybrano, więc panel pokazuje podpowiedź.
  const [chosenAction, setSelectedAction] = useState<ActionId | null>(null);
  const [chosenResult, setSelectedResult] = useState<string | null>(null);
  // Rodzaj ataku wybrany ręcznie. null: ustala go poprzednia wystawa.
  const [attackType, setAttackType] = useState<AttackTypeId | null>(null);
  // Strefa ataku albo przyjęcia wybrana ręcznie. null: ustala ją rola i ustawienie.
  const [zone, setZone] = useState<Rotation | null>(null);
  const [editingEventId, setEditingEventId] = useState<Id | null>(null);
  // Własna kolejność koszulek, osobna dla każdej drużyny.
  const teamId = match.team.id;
  const [savedOrder, setSavedOrder] = useState({ teamId, order: stores.playerOrder.load(teamId) });
  if (savedOrder.teamId !== teamId) {
    setSavedOrder({ teamId, order: stores.playerOrder.load(teamId) });
  }
  // Nowy czas edytowanego zdarzenia, zapisywany dopiero z całą edycją.
  // undefined: bez zmiany, null: usunięcie czasu.
  const [timeChange, setTimeChange] = useState<VideoMark | null | undefined>(undefined);

  // Dodawanie we wcześniejsze miejsce. null: zwykła rejestracja lub edycja.
  const [insertion, setInsertion] = useState<Insertion | null>(null);

  // Osoby, przy których na pytanie o zmianę padła odpowiedź „Nie”: set i zawodnik.
  const [dismissedPrompts, setDismissedPrompts] = useState<string[]>([]);

  const currentSet =
    match.sets.find((set) => set.id === match.currentSetId) ?? match.sets[0];

  const video = useVideo(match.sets, currentSet);

  // Wyjście z ekranu meczu zatrzymuje film, a powrót go nie wznawia. Film, który
  // dopiero się wczytywał, zatrzyma się, gdy tylko ruszy.
  const { isPlaying } = video.state;
  const pauseVideo = useEffectEvent(() => video.control((controller) => controller.pause()));
  useEffect(() => {
    if (!isMatchVisible && isPlaying) {
      pauseVideo();
    }
  }, [isMatchVisible, isPlaying]);

  // Rotacja, wynik i ustawienie są wyliczane z historii przy każdej zmianie.
  const replay = replaySet(currentSet);
  const pointWarnings = findPointWarnings(replay);
  const pointAlerts = usePointAlerts(pointWarnings, `${matchKey}:${currentSet.id}`);

  const isFinished = currentSet.status === 'finished';
  const isLocked = isFinished || currentSet.config === null;
  const editedEvent = currentSet.timeline.find((entry) => entry.id === editingEventId);
  const editedContext =
    editingEventId === null ? undefined : replay.contexts.get(editingEventId);

  const draft = insertion?.kind === 'rally' ? insertion.draft : [];
  // Set do wybranego miejsca, razem ze szkicem: stąd panel bierze wynik, rotację
  // i ustawienie.
  const placeSet = insertion ? setAtPlace(currentSet, insertion.place, draft) : currentSet;
  const placeReplay = insertion ? replaySet(placeSet) : replay;

  // Libero po zmianach zawodników, w miejscu, które pokazuje panel.
  const liberoId =
    (editingEventId === null ? placeReplay : replaySet(setAtPlace(currentSet, editingEventId)))
      .activeConfig?.libero?.playerId ?? null;
  const question =
    isLocked || insertion || editingEventId !== null
      ? null
      : findSubstitutionQuestion(currentSet, replay, (playerId) =>
          dismissedPrompts.includes(`${currentSet.id}:${playerId}`)
        );

  // Ctrl+Z (na Macu Cmd+Z) cofa ostatnią operację w bieżącym secie.
  // W polach tekstowych zostaje zwykłe cofanie pisania.
  // W trakcie szkicu nowej akcji usuwa ostatnie zdarzenie ze szkicu.
  // Poza ekranem meczu nie działa, żeby nie cofać czegoś, czego nie widać.
  const currentSetId = currentSet.id;
  const hasDraft = draft.length > 0;
  useEffect(() => {
    if (!isMatchVisible) {
      return;
    }
    function handleKeyDown(e: KeyboardEvent) {
      const isUndo =
        (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z';
      if (!isUndo || isTyping(e.target)) {
        return;
      }
      e.preventDefault();
      if (hasDraft) {
        removeLastFromDraft();
        return;
      }
      setMatch((current) => updateSet(current, currentSetId, undoLast));
      resetForm();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentSetId, hasDraft, isMatchVisible, setMatch]);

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

  // Zastępuje bieżący mecz innym, już po zgodzie użytkownika. Najpierw odkłada
  // jego kopię, a jeśli to się nie uda, niczego nie zmienia.
  function replaceMatch({ kind, match: next }: Pick<PendingMatch, 'kind' | 'match'>) {
    const current = latestMatch.current;
    // W bazie zostaje każdy rozpoczęty mecz, także bez zdarzeń.
    const isKept = sync ? hasMatch : !isEmptyMatch(current);
    const isSameMatch = sync !== null && next.id === current.id;
    if (isSameMatch) {
      exportMatch(current, 'zastapiony-mecz');
    }
    setPending(null);
    if (!storedMatch.replace(isKept ? current : null, next)) {
      setFileNotice({
        text: 'Zabrakło miejsca na zapis, więc nic nie zmieniono. Najpierw wyeksportuj bieżący mecz do pliku.',
        failed: true,
      });
      return;
    }

    video.reset(next.sets);
    resetForm();
    setMatchKey((key) => key + 1);
    const message = {
      new: 'Rozpoczęto nowy mecz.',
      import: 'Wczytano mecz z pliku.',
      restore: 'Przywrócono poprzedni mecz.',
    }[kind];
    const wayBack = sync
      ? 'Poprzedni jest na liście w „Przeglądzie meczów”.'
      : 'Do tego sprzed zmiany wrócisz na ekranie „Dane meczu”.';
    setFileNotice({
      text: [
        message,
        ...(next.isFinished ? ['Ten mecz jest zakończony.'] : []),
        ...(isKept && !isSameMatch ? [wayBack] : []),
      ].join(' '),
      failed: false,
    });
    screens.open(next.isFinished ? 'menu' : 'match');
  }

  // Szkic akcji nie jest zapisany, więc przed przejściem do innego meczu pyta.
  function leaveMatch(label: string, run: () => void) {
    if (hasDraft) {
      setAfterDraft({ label, run });
    } else {
      run();
    }
  }

  // Otwiera mecz z listy. Zwraca tekst problemu albo null.
  async function openListed(id: Id, screen: 'match' | 'stats'): Promise<string | null> {
    if (screen === 'match') {
      // Pyta, zanim zmieni bieżący mecz. Gdy nie da się go odczytać z bazy, może
      // być jeszcze w przeglądarce, więc o problemie powie dopiero otwarcie.
      const known = id === match.id ? match : await sync!.read(id);
      const listed = 'kind' in known ? (known.kind === 'ok' ? known.match : null) : known;
      if (listed?.isFinished) {
        setReopening(listed);
        return null;
      }
    }
    if (id !== match.id) {
      const outcome = await sync!.choose(id, () => latestScreen.current === 'matches');
      if (outcome.kind === 'problem') {
        return outcome.text;
      }
    }
    if (latestScreen.current === 'matches') {
      setFileNotice(null);
      screens.open(screen);
    }
    return null;
  }

  // Otwiera zakończony mecz do edycji, już po zgodzie.
  async function reopenListed(id: Id) {
    setIsReopening(true);
    const outcome: Outcome =
      id === match.id
        ? { kind: 'ok' }
        : await sync!.choose(id, () => latestScreen.current === 'matches');
    setIsReopening(false);
    setReopening(null);
    if (outcome.kind === 'problem') {
      setFileNotice({ text: outcome.text, failed: true });
    } else if (latestScreen.current === 'matches') {
      setMatch((current) => (current.id === id ? reopenMatch(current) : current));
      setFileNotice(null);
      screens.open('match');
    }
  }

  function closeMatch() {
    if (!confirmLeavingDraft()) {
      return;
    }
    setMatch(finishMatch);
    resetForm();
    setFileNotice({ text: `Zakończono mecz: ${matchTitle(match)}.`, failed: false });
    screens.open('menu');
  }

  async function openFromList(id: Id, screen: 'match' | 'stats', label: string) {
    if (id === match.id || !hasDraft) {
      return openListed(id, screen);
    }
    setAfterDraft({
      label,
      run: () =>
        void openListed(id, screen).then(
          (problem) => problem && setFileNotice({ text: problem, failed: true })
        ),
    });
    return null;
  }

  async function exportListed(id: Id): Promise<string | null> {
    const result = await sync!.read(id);
    if (result.kind === 'problem') {
      return result.text;
    }
    exportMatch(result.match);
    return null;
  }

  function openNewMatch(from: Screen) {
    setNewMatchFrom(from);
    screens.open('newMatch');
  }

  // Bez logowania pyta o zgodę, chyba że bieżący mecz jest całkiem pusty. W bazie
  // zostaje każdy mecz, więc tam wystarczy pytanie o szkic.
  function startMatch(next: Match) {
    if (sync) {
      leaveMatch('Porzuć szkic i rozpocznij mecz', () => replaceMatch({ kind: 'new', match: next }));
      return;
    }
    const { date, opponent } = latestMatch.current;
    if (isEmptyMatch(latestMatch.current) && date === null && opponent === null) {
      replaceMatch({ kind: 'new', match: next });
    } else {
      setPending({ kind: 'new', match: next, notes: [] });
    }
  }

  async function importMatch(file: File) {
    setFileNotice(null);
    const result = await readMatchFile(file);
    if ('problem' in result) {
      setFileNotice({ text: result.problem, failed: true });
      return;
    }
    setPending({
      kind: 'import',
      match: result.match,
      notes: [
        `Plik „${file.name}”${result.exportedAt ? `, zapisany: ${result.exportedAt}` : ''}.`,
        ...(result.skipped > 0
          ? [`Uwaga: część pliku jest uszkodzona. Pominięte elementy: ${result.skipped}.`]
          : []),
        ...(isTeamKnown(result.match, teamData)
          ? []
          : [
              `Drużyny „${result.match.team.name}” nie ma na liście drużyn. Wszystkie dane i zdarzenia z pliku będą dostępne, ale do składu nie będzie można dodać nowych osób.`,
            ]),
      ],
    });
  }

  function restorePrevious() {
    const previous = storedMatch.loadPrevious();
    if (previous) {
      setPending({ kind: 'restore', match: previous, notes: [] });
    } else {
      setFileNotice({ text: 'Nie udało się odczytać kopii poprzedniego meczu.', failed: true });
    }
  }

  // Wykonuje operację na bieżącym secie.
  function changeSet(change: (set: MatchSet) => MatchSet) {
    setMatch((current) => updateSet(current, currentSetId, change));
  }

  function undo() {
    changeSet(undoLast);
    resetForm();
  }

  function selectSet(setId: Id) {
    if (!confirmLeavingDraft()) {
      return;
    }
    setMatch((current) => ({ ...current, currentSetId: setId }));
    resetForm();
  }

  // --- Dodawanie we wcześniejsze miejsce ---

  // Szkic nie jest nigdzie zapisany, więc przed porzuceniem go pytamy o zgodę.
  function confirmLeavingDraft(): boolean {
    return (
      !hasDraft ||
      window.confirm(`Porzucić szkic nowej akcji? Zdarzenia w szkicu: ${draft.length}.`)
    );
  }

  function removeLastFromDraft() {
    setInsertion((current) =>
      current?.kind === 'rally' ? { ...current, draft: current.draft.slice(0, -1) } : current
    );
  }

  function startInsertion(next: Insertion) {
    resetForm();
    setInsertion(next);
  }

  function cancelInsertion() {
    if (confirmLeavingDraft()) {
      resetForm();
    }
  }

  // Dodaje zdarzenie w wybrane miejsce albo do szkicu nowej akcji.
  function registerAtPlace(target: Insertion, event: Parameters<typeof addEvent>[1]) {
    const entry: GameEvent = { ...event, id: newId(), isFavorite: false };
    if (target.kind === 'rally') {
      if (target.draft.length === 0 && !canStartRally(currentSet, target.place, entry)) {
        return;
      }
      resetForm();
      setInsertion({ ...target, draft: [...target.draft, entry] });
    } else {
      changeSet((set) =>
        insertEvents(set, target.place, [entry], 'dodanie zdarzenia do akcji')
      );
      resetForm();
    }
  }

  // Zmiana zawodnika w podanym miejscu. Wybrana rola jest jego rolą w całym secie.
  function saveSubstitution(place: Place, substitution: Omit<Substitution, 'kind' | 'id'>) {
    changeSet((set) => {
      const next = addSubstitution(set, place, substitution);
      return next === set ? set : setRoles(next, { [substitution.inId]: substitution.role });
    });
  }

  function insertDraft() {
    if (insertion?.kind === 'rally') {
      const { place } = insertion;
      changeSet((set) => insertEvents(set, place, draft, 'wstawienie akcji'));
      resetForm();
    }
  }

  // Korekta dotyczy edytowanego zdarzenia, a bez edycji ostatnio zapisanego.
  function changeRotation(change: (rotation: Rotation) => Rotation) {
    changeSet((set) => correctRotation(set, change, editingEventId));
  }

  // Dodaje zawodnika do składu meczowego lub go z niego usuwa.
  function changeRoster(player: MatchPlayer) {
    if (player.isActive && playersInUse(match).has(player.id)) {
      return;
    }
    setMatch((current) => togglePlayer(current, player));

    if (chosenPlayer === player.id) {
      setSelectedPlayer(null);
    }
  }

  const choices = rosterChoices(match, teamData);
  const matchPlayers = choices.filter((player) => player.isActive);

  // Zanim użytkownik wybierze rodzaj akcji, zaznaczone jest to, co zwykle następuje
  // po ostatnim zdarzeniu. Liczymy to z historii, więc zgadza się też po cofnięciu.
  // Przy poprawianiu i dodawaniu zdarzenia wstecz niczego nie podpowiadamy.
  const canSuggest =
    chosenAction === null &&
    editingEventId === null &&
    !isLocked &&
    (!insertion || (hasDraft && !placeReplay.rallies.at(-1)?.hasPoint));
  const nextAction = canSuggest ? suggestedAction(currentSet.config, placeReplay) : null;
  const nextPlayer = nextAction && chosenPlayer === null ? findSuggestedPlayer(nextAction) : null;

  const selectedAction = chosenAction ?? nextAction;
  const selectedResult = nextAction
    ? (actionTypes.find(({ id }) => id === nextAction)?.defaultResult ?? null)
    : chosenResult;
  const selectedPlayer = chosenPlayer ?? nextPlayer;
  const isPlayerSuggested = isChosenSuggested || nextPlayer !== null;

  // Tylko osoba ze składu meczowego.
  function findSuggestedPlayer(actionId: ActionId): Id | null {
    const playerId = suggestedPlayer(actionId, currentSet, placeReplay);
    return matchPlayers.some(({ id }) => id === playerId) ? playerId : null;
  }

  const currentAction: ActionType | undefined = actionTypes.find(
    (action) => action.id === selectedAction
  );

  const currentResult = currentAction?.results.find(
    (result) => result.id === selectedResult
  );

  // Komu można przypisać zdarzenie przy obecnym wyborze akcji i wyniku.
  const assignee = getAssignee(currentAction, currentResult);

  // Zmiana rodzaju akcji zaznacza najczęstszy wynik, a bez wybranego zawodnika
  // także tego, kto według ustawienia zagrywa albo rozgrywa. Przy poprawianiu
  // zapisanego zdarzenia niczego nie podpowiada, żeby nie zmienić danych po cichu.
  // Czyści "Drużynę", jeśli nowa akcja wymaga konkretnego zawodnika.
  function chooseAction(actionId: ActionId) {
    const action = actionTypes.find((item) => item.id === actionId);
    const isEditing = editingEventId !== null;
    const isTeamWrong =
      selectedPlayer === 'team' && (assignee === 'team' || getAssignee(action) === 'player');
    const player = isPlayerSuggested || isTeamWrong ? null : selectedPlayer;
    const suggestion = player === null && !isEditing ? findSuggestedPlayer(actionId) : null;

    setSelectedAction(actionId);
    setSelectedResult(isEditing ? null : (action?.defaultResult ?? null));
    setSelectedPlayer(suggestion ?? player);
    setIsPlayerSuggested(suggestion !== null);
    // Strefa wybrana dla ataku nie przechodzi na przyjęcie ani na inną osobę.
    if (
      actionId !== selectedAction ||
      (selectedPlayer !== null && (suggestion ?? player) !== selectedPlayer)
    ) {
      setZone(null);
    }
  }

  // Kliknięcie osoby zaznaczonej przez aplikację potwierdza ją, a nie odznacza.
  function choosePlayer(player: SelectedPlayer) {
    const next = player === null && isPlayerSuggested ? selectedPlayer : player;
    setSelectedPlayer(next);
    setIsPlayerSuggested(false);
    // Strefa wybrana dla jednej osoby nie przechodzi na inną.
    if (selectedPlayer !== null && next !== selectedPlayer) {
      setZone(null);
    }
  }

  // Zapamiętuje też miejsca osób, których nie ma w dzisiejszym składzie.
  function changeOrder(shown: Id[]) {
    const missing = savedOrder.order.filter((id) => !shown.includes(id));
    const order = shown.length > 0 ? [...shown, ...missing] : [];
    stores.playerOrder.save(teamId, order);
    setSavedOrder({ teamId, order });
  }

  // Wynik dotyczący całej drużyny (np. "Błąd rotacji") sam wybiera "Drużynę".
  // Po zmianie na inny wynik ten automatyczny wybór znika.
  function chooseResult(resultId: string) {
    const result = currentAction?.results.find((item) => item.id === resultId);
    const nextAssignee = getAssignee(currentAction, result);

    // Wybór wyniku zatwierdza też podpowiedziany rodzaj akcji i zawodnika.
    setSelectedAction(selectedAction);
    setSelectedPlayer(selectedPlayer);
    setIsPlayerSuggested(isPlayerSuggested);
    setSelectedResult(resultId);

    if (nextAssignee === 'team') {
      setSelectedPlayer('team');
    } else if (
      selectedPlayer === 'team' &&
      (assignee === 'team' || nextAssignee === 'player')
    ) {
      setSelectedPlayer(null);
    }
  }

  // Czyści formularz i wraca do rejestrowania nowych zdarzeń.
  // Służy też jako "Anuluj": nie zmienia zapisanych zdarzeń.
  function resetForm() {
    setEditingEventId(null);
    setSelectedPlayer(null);
    setIsPlayerSuggested(false);
    setSelectedAction(null);
    setSelectedResult(null);
    setAttackType(null);
    setZone(null);
    setTimeChange(undefined);
    setInsertion(null);
  }

  // Wczytuje zapisane zdarzenie do panelu, żeby można było je poprawić.
  function editEvent(event: GameEvent) {
    resetForm();
    setEditingEventId(event.id);

    if (event.kind === 'event') {
      setSelectedPlayer(event.playerId);
      setSelectedAction(event.actionId);
      setSelectedResult(event.resultId);
      setAttackType(event.attackTypeId);
      setZone(event.attackZone ?? event.receptionZone ?? null);
    }
  }

  // Usuwa z historii zdarzenie albo ręczną korektę.
  function deleteEntry(entryId: Id) {
    const isEvent = replay.contexts.has(entryId);
    const removesSubstitution = currentSet.timeline.some(
      (entry) => entry.id === entryId && isSubstitution(entry)
    );
    const confirmed = window.confirm(
      isEvent
        ? 'Czy na pewno chcesz usunąć to zdarzenie?'
        : removesSubstitution
          ? 'Czy na pewno chcesz usunąć tę zmianę? Późniejsze ustawienie i podpowiedzi się przeliczą, a wynik i zdarzenia zostaną.'
          : 'Czy na pewno chcesz usunąć tę korektę?'
    );

    if (!confirmed) {
      return;
    }

    changeSet((set) => removeEntry(set, entryId));

    if (editingEventId === entryId || insertion) {
      resetForm();
    }
  }

  // Usuwa wszystkie wydarzenia jednej akcji. Uprzedza o korektach, które
  // zostaną, i o zmianie granic sąsiednich akcji.
  function deleteRally(rallyId: Id) {
    const plan = planRallyRemoval(currentSet, rallyId);
    if (!plan) {
      return;
    }

    const count = plan.eventIds.length;
    const question = [
      `Czy na pewno usunąć akcję ${plan.rallyNumber} ${
        count === 1 ? 'z 1 wydarzeniem' : `wraz ze wszystkimi ${count} wydarzeniami`
      }?`,
      ...(plan.correctionCount > 0
        ? [`Ręczne korekty z tej akcji zostaną w historii: ${plan.correctionCount}.`]
        : []),
      ...(plan.merge
        ? [
            `Akcja ${plan.merge.next} połączy się z akcją ${plan.merge.previous}, bo nie zaczyna się od zagrywki ani przyjęcia. Jej wydarzenia zostaną.`,
          ]
        : []),
    ].join('\n\n');

    if (window.confirm(question)) {
      changeSet((set) => removeRally(set, rallyId));
      if (insertion || (editingEventId !== null && plan.eventIds.includes(editingEventId))) {
        resetForm();
      }
    }
  }

  // Dodaje nagranie do bieżącego seta. Zwraca opis problemu albo null.
  function addYouTubeRecording(link: string, name: string): string | null {
    const videoId = parseYouTubeLink(link);
    if (!videoId) {
      return 'To nie wygląda na link do filmu z YouTube.';
    }
    return addYouTubeVideo(videoId, name);
  }

  // Nagranie zawsze dostaje własne ID, więc sety z tym samym filmem są niezależne.
  function addYouTubeVideo(videoId: string, name: string): string | null {

    const existing = currentSet.recordings.find(
      ({ source }) => source.kind === 'youtube' && source.videoId === videoId
    );
    if (existing && !existing.isRemoved) {
      return `To nagranie już jest w tym secie: „${existing.name}”.`;
    }

    // Dodanie kolejnego nagrania nie przerywa filmu, który jest teraz aktywny.
    if (video.activeRecording) {
      video.choose(video.activeRecording.id);
    }
    const newName = name.trim() || `Nagranie ${currentSet.recordings.length + 1}`;
    const recording = createRecording(newName, { kind: 'youtube', videoId });
    changeSet((set) =>
      existing
        ? renameRecording(restoreRecording(set, existing.id), existing.id, name)
        : addRecording(set, recording)
    );
    return null;
  }

  function deleteRecording(recording: Recording) {
    const note = isRecordingUsed(currentSet, recording.id)
      ? ' Czasy zdarzeń zostaną w historii, ale nie będzie można ich odtworzyć.'
      : '';
    if (window.confirm(`Czy na pewno chcesz usunąć nagranie „${recording.name}”?${note}`)) {
      changeSet((set) => removeRecording(set, recording.id));
      // Niezapisany jeszcze czas z tego nagrania nie miałby na co wskazywać.
      if (timeChange?.recordingId === recording.id) {
        setTimeChange(undefined);
      }
      setInsertion((current) =>
        current?.kind === 'rally'
          ? {
              ...current,
              draft: current.draft.map((event) =>
                event.video?.recordingId === recording.id ? { ...event, video: null } : event
              ),
            }
          : current
      );
    }
  }

  // Dodaje zdarzenie. Drugi punkt w tej samej akcji zatrzymuje film: to jedyny
  // wyjątek od zasady, że rejestracja go nie zatrzymuje.
  function registerNew(event: Parameters<typeof addEvent>[1]) {
    changeSet((set) => addEvent(set, event));

    const next = addEvent(currentSet, event);
    if (next !== currentSet && endsWithDoublePoint(replaySet(next)) && video.state.hasTime) {
      video.control((controller) => controller.pause());
    }
  }

  // Zapisuje punkt lub błąd przeciwnika albo poprawia edytowany wpis.
  function registerOpponentEvent(type: OpponentEventType) {
    const mark = video.currentMark(); // czas z chwili kliknięcia

    if (editingEventId !== null) {
      changeSet((set) => updateOpponentEvent(set, editingEventId, type, timeChange));
    } else if (insertion) {
      // Zapisuje jedno kliknięcie, więc o skutkach uprzedza okno z pytaniem.
      const event = { kind: 'opponent', video: mark, type } as const;
      const note = noteFor({ ...event, id: newId(), isFavorite: false });
      if (!note?.isWarning || window.confirm([note.title, ...note.lines].join('\n\n'))) {
        registerAtPlace(insertion, event);
      }
      return;
    } else {
      registerNew({ kind: 'opponent', video: mark, type });
    }
    resetForm();
  }

  const targetRally =
    insertion?.kind === 'event'
      ? replay.rallies.find(({ id }) => id === insertion.rallyId)
      : undefined;

  // Skutki dodania zdarzenia do wybranej akcji.
  function noteFor(event: GameEvent) {
    const plan =
      insertion && targetRally
        ? planInsertion(currentSet, insertion.place, [event], targetRally.id)
        : null;
    return plan && targetRally ? describeInsertion(plan, targetRally.number) : null;
  }

  function describeInsertionPanel(
    target: Exclude<Insertion, { kind: 'substitution' }>
  ): PanelInsertion {
    if (target.kind === 'event') {
      const number = targetRally?.number ?? 0;
      const note =
        currentAction && selectedPlayer !== null && selectedResult
          ? noteFor({
              kind: 'event',
              id: newId(),
              isFavorite: false,
              video: null,
              playerId: selectedPlayer,
              actionId: currentAction.id,
              resultId: selectedResult,
              attackTypeId: null,
            })
          : null;
      return {
        banner: (
          <InsertionBanner
            title={`Dodajesz do akcji ${number}`}
            description="Miejsce wybierzesz w historii. Czas z filmu nie zmienia kolejności."
            onCancel={cancelInsertion}
          />
        ),
        heading: 'Nowe zdarzenie',
        preview: note && <InsertionPreview note={note} />,
        registerLabel: note?.isWarning ? 'Dodaj mimo to' : `Dodaj do akcji ${number}`,
        problem: null,
        opponentProblem: null,
        commit: null,
      };
    }

    const plan = planInsertion(currentSet, target.place, draft, null);
    const canStart = (event: Parameters<typeof canStartRally>[2]) =>
      hasDraft || canStartRally(currentSet, target.place, event);
    return {
      banner: (
        <InsertionBanner
          title="Nowa akcja"
          description={
            hasDraft
              ? `Zdarzenia w szkicu: ${draft.length}. Nic nie jest jeszcze zapisane.`
              : 'Zacznij od zagrywki, przyjęcia albo punktu bez szczegółów.'
          }
          onUndo={hasDraft ? removeLastFromDraft : undefined}
          onCancel={cancelInsertion}
        />
      ),
      heading: hasDraft ? 'Kolejne zdarzenie' : 'Pierwsze zdarzenie',
      preview: plan && <InsertionPreview note={describeInsertion(plan, null)} />,
      registerLabel: 'Dodaj do szkicu',
      problem:
        currentAction && !canStart({ kind: 'event', actionId: currentAction.id })
          ? 'Nowa akcja musi zaczynać się od zagrywki lub przyjęcia. Inaczej połączy się z poprzednią.'
          : null,
      opponentProblem: canStart({ kind: 'opponent' })
        ? null
        : 'Bez szczegółów: najpierw zagrywka lub przyjęcie, bo w poprzedniej akcji nie padł punkt.',
      commit: plan
        ? { label: `Wstaw akcję (zdarzenia: ${draft.length})`, run: insertDraft }
        : null,
    };
  }

  // Od kiedy zadziała zmiana dodawana w wybranym miejscu.
  function describeSubstitutionPlace(place: Place): string {
    const next = replay.rallies.find(({ id }) => id === place);
    const last = placeReplay.rallies.at(-1);
    const start = next
      ? `Zadziała od akcji ${next.number}.`
      : last && last.number > 0 && !last.hasPoint
        ? 'W ostatniej akcji nie ma punktu, więc zmiana zadziała już od następnego zdarzenia.'
        : 'Zadziała od następnej akcji.';
    return `${start} Rotacja zostaje: P${placeReplay.rotation}.`;
  }

  // Zapisuje nowe zdarzenie albo zmiany w edytowanym, a potem czyści formularz.
  function registerEvent() {
    const mark = video.currentMark(); // czas z chwili kliknięcia

    if (selectedPlayer === null || !currentAction || !selectedResult) {
      return;
    }

    // Zabezpieczenie: wybór musi być zgodny z zasadą dla tej akcji i wyniku.
    const selectedKind = selectedPlayer === 'team' ? 'team' : 'player';
    if (assignee !== 'either' && assignee !== selectedKind) {
      return;
    }

    const eventData = {
      playerId: selectedPlayer,
      actionId: currentAction.id,
      resultId: selectedResult,
      attackTypeId: currentAction.id === 'attack' ? attackType : null,
      ...(currentAction.id === 'attack' && zone && { attackZone: zone }),
      ...(currentAction.id === 'reception' && zone && { receptionZone: zone }),
    };

    if (editingEventId !== null) {
      changeSet((set) => updateEvent(set, editingEventId, eventData, timeChange));
    } else if (insertion) {
      registerAtPlace(insertion, { kind: 'event', video: mark, ...eventData });
      return;
    } else {
      registerNew({ kind: 'event', video: mark, ...eventData });
    }

    resetForm();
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
    <PlayerNamesContext value={playerNames(match.players)}>
      <div className="app">
        <TopBar
          match={match}
          setNumber={currentSet.number}
          badge={
            syncState && (
              <SyncBadge status={syncState.status} title={syncState.problem ?? undefined} />
            )
          }
          onMenu={() => screens.open('menu')}
          onDetails={() => screens.open('details')}
        />

        {isMatchVisible && noticeBar}

        <main key={matchKey}>
          {(storedMatch.notice || storedMatch.saveFailed) && (
            <p className="storage-notice" role="alert">
              {storedMatch.saveFailed
                ? 'Nie udało się zapisać ostatnich zmian w przeglądarce. Nie zamykaj strony.'
                : storedMatch.notice}
            </p>
          )}

          <div className="match-setup">
            <RosterSetup
              choices={choices}
              archivedChoices={archivedChoices(match, teamData)}
              isTeamKnown={isTeamKnown(match, teamData)}
              lockedPlayers={
                new Set([
                  ...playersInUse(match),
                  // Zawodnik ze szkicu musi zostać w składzie do zapisania akcji.
                  ...draft.flatMap((event) =>
                    event.kind === 'event' && event.playerId !== 'team' ? [event.playerId] : []
                  ),
                ])
              }
              onTogglePlayer={changeRoster}
            />

            <SetBar
              key={currentSet.id}
              matchSystem={match.gameSystem}
              matchRunsRight={match.oppositeRunsRight ?? false}
              matchName={matchTitle(match)}
              wayBack={sync ? 'przez „Przegląd meczów”' : 'z kafelka w menu'}
              sets={match.sets}
              currentSet={currentSet}
              replay={replay}
              pointWarnings={pointWarnings}
              players={matchPlayers}
              canAddSet={canAddSet(match)}
              canRemoveSet={canRemoveSet(match, currentSet.id)}
              onSelectSet={selectSet}
              onAddSet={() => {
                setMatch(addSet);
                resetForm();
              }}
              onRemoveSet={() => {
                setMatch((current) => removeSet(current, currentSetId));
                resetForm();
              }}
              onConfigure={(config) => changeSet((set) => configureSet(set, config))}
              onFinish={(score, roles) => {
                if (!confirmLeavingDraft()) {
                  return;
                }
                changeSet((set) => setRoles(finishSet(set, score), roles));
                resetForm();
              }}
              onSaveRoles={(roles) => changeSet((set) => setRoles(set, roles))}
              onReopen={() => changeSet(reopenSet)}
              onFinishMatch={closeMatch}
            />
          </div>

          <div className="workspace">
            <section className="analysis-panel">
              <VideoPanel video={video} isVisible={isMatchVisible} />

              <PointWarningBar
                warnings={pointAlerts.alerts}
                editingEventId={editingEventId}
                isLocked={isLocked || hasDraft}
                onEdit={editEvent}
                onClose={pointAlerts.close}
              />

              <RecordingList
                key={currentSet.id}
                recordings={currentSet.recordings}
                matchRecordings={matchRecordings(match)}
                activeId={video.activeRecording?.id ?? null}
                onChoose={video.choose}
                onChooseInMatch={(setId, recordingId) => {
                  video.choose(recordingId, setId);
                  if (setId !== currentSet.id) {
                    selectSet(setId);
                  }
                }}
                onAdd={addYouTubeRecording}
                reusable={reusableRecordings(match, currentSet.id)}
                onReuse={({ source, name }) => {
                  if (source.kind === 'youtube') {
                    addYouTubeVideo(source.videoId, name);
                  }
                }}
                onRename={(recordingId, name) =>
                  changeSet((set) => renameRecording(set, recordingId, name))
                }
                onRemove={deleteRecording}
              />

              <EventHistory
                replay={replay}
                pointWarnings={pointWarnings}
                serveHints={findServeHints(
                  replay,
                  currentSet.config?.firstServe ?? null,
                  currentSet.config?.gameSystem === 'simplified_5_1'
                    ? currentSet.config.libero?.playerId
                    : null
                )}
                recordings={currentSet.recordings}
                editingEventId={editingEventId}
                insertion={insertion}
                draftReplay={hasDraft ? placeReplay : null}
                isLocked={isLocked || hasDraft}
                onInsertEvent={(rallyId) => {
                  const index = replay.rallies.findIndex(({ id }) => id === rallyId);
                  startInsertion({ kind: 'event', rallyId, place: defaultPlace(replay, index) });
                }}
                onChoosePlace={(place) =>
                  setInsertion((current) => (current ? { ...current, place } : null))
                }
                onInsertRally={(place) => startInsertion({ kind: 'rally', place, draft: [] })}
                canSubstitute={currentSet.config?.lineup != null}
                onInsertSubstitution={(place) => startInsertion({ kind: 'substitution', place })}
                onEditEvent={editEvent}
                onDeleteEntry={deleteEntry}
                onDeleteRally={deleteRally}
                onToggleFavorite={(eventId) =>
                  changeSet((set) => toggleFavorite(set, eventId))
                }
                onShowMoment={video.showMoment}
              />
            </section>

            <ActionPanel
              status={
                <SetStatus
                  replay={placeReplay}
                  rotation={editedContext?.rotation ?? placeReplay.rotation}
                  // Formularz zmiany ma własne boisko.
                  court={
                    insertion?.kind === 'substitution'
                      ? null
                      : (editedContext?.court ?? placeReplay.court)
                  }
                  liberoId={liberoId}
                  placeLabel={
                    editingEventId !== null
                      ? 'edytowane zdarzenie'
                      : insertion && (hasDraft ? 'szkic nowej akcji' : 'wybrane miejsce')
                  }
                  isLocked={isLocked || insertion !== null}
                  undoLabel={currentSet.undo.at(-1)?.label ?? null}
                  isUndoHidden={insertion !== null}
                  onCorrectScore={(team, delta) =>
                    changeSet((set) => correctScore(set, team, delta))
                  }
                  onPreviousRotation={() => changeRotation(previousRotation)}
                  onNextRotation={() => changeRotation(nextRotation)}
                  onUndo={undo}
                  onSubstitute={
                    isLocked || insertion || editingEventId !== null
                      ? null
                      : () => startInsertion({ kind: 'substitution', place: null })
                  }
                />
              }
              substitutionPrompt={
                question && (
                  <SubstitutionPrompt
                    key={`${question.playerId}:${question.rallyId}`}
                    set={currentSet}
                    question={question}
                    onSave={(substitution) => saveSubstitution(question.rallyId, substitution)}
                    onDismiss={() =>
                      setDismissedPrompts((current) => [
                        ...current,
                        `${currentSet.id}:${question.playerId}`,
                      ])
                    }
                  />
                )
              }
              substitutionForm={
                insertion?.kind === 'substitution' && (
                  <SubstitutionForm
                    key={currentSet.timeline.length}
                    set={currentSet}
                    replay={placeReplay}
                    players={matchPlayers}
                    description={describeSubstitutionPlace(insertion.place)}
                    onSave={(substitution, addNext) => {
                      saveSubstitution(insertion.place, substitution);
                      if (!addNext) {
                        resetForm();
                      }
                    }}
                    onCancel={resetForm}
                  />
                )
              }
              lockedMessage={
                isFinished
                  ? 'Set jest zakończony. Aby coś zmienić, otwórz go ponownie.'
                  : currentSet.config === null
                    ? 'Najpierw podaj konfigurację seta.'
                    : null
              }
              editedOpponentType={
                editedEvent?.kind === 'opponent' ? editedEvent.type : null
              }
              timeEditor={
                editedEvent && 'video' in editedEvent ? (
                  <EventTimeEditor
                    saved={editedEvent.video}
                    change={timeChange}
                    canSet={video.state.hasTime}
                    onSet={() => setTimeChange(video.currentMark() ?? undefined)}
                    onRemove={() => setTimeChange(null)}
                    onReset={() => setTimeChange(undefined)}
                  />
                ) : null
              }
              hasTimeChange={timeChange !== undefined}
              lastRallyHasPoint={placeReplay.rallies.at(-1)?.hasPoint ?? false}
              isVideoWaiting={video.activeRecording !== null && !video.state.hasTime}
              onOpponentEvent={registerOpponentEvent}
              currentAction={currentAction}
              assignee={assignee}
              isActive={isMatchVisible}
              playerGroups={playerGroups(
                matchPlayers,
                currentSet.config,
                savedOrder.order,
                placeSet.timeline
                  .filter(isSubstitution)
                  .filter(({ id }) => !placeReplay.substitutionProblems.has(id))
              )}
              isOrderCustom={savedOrder.order.length > 0}
              onChangeOrder={changeOrder}
              selectedPlayer={selectedPlayer}
              selectedAction={selectedAction}
              selectedResult={selectedResult}
              attackType={attackType}
              automaticAttackType={
                selectedAction === 'attack' ? previewAttackType(placeSet, editingEventId) : null
              }
              zone={zone}
              automaticZone={
                selectedPlayer === null
                  ? null
                  : selectedAction === 'attack'
                    ? previewAttackZone(placeSet, editingEventId, selectedPlayer)
                    : selectedAction === 'reception'
                      ? previewReceptionZone(placeSet, editingEventId, selectedPlayer)
                      : null
              }
              isEditing={editingEventId !== null}
              insertion={
                insertion && insertion.kind !== 'substitution'
                  ? describeInsertionPanel(insertion)
                  : null
              }
              onSelectPlayer={choosePlayer}
              onChooseAction={chooseAction}
              onSelectResult={chooseResult}
              onSelectAttackType={setAttackType}
              onSelectZone={setZone}
              onRegister={registerEvent}
              onCancelEdit={resetForm}
            />
          </div>
        </main>
      </div>
    </PlayerNamesContext>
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
          onOpenTeams={() => openFromMenu('teams')}
          backupStatus={canBackUp ? describeLastBackup(readLastBackup()) : null}
          onOpenStats={() => openFromMenu('stats')}
          onOpenAdvancedStats={() => {
            if (advancedStart.matchId !== null) {
              setAdvancedStart({ key: advancedStart.key + 1, matchId: null });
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
            setAdvancedStart({ key: advancedStart.key + 1, matchId: id });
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
          startMatchId={advancedStart.matchId}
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
