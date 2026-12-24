import { useEffect, useEffectEvent, useRef, useState } from 'react';
import ActionPanel from '../components/ActionPanel';
import type { PanelInsertion } from '../components/ActionPanel';
import EventHistory from '../components/EventHistory';
import type { Insertion } from '../components/EventHistory';
import { InsertionBanner, InsertionPreview } from '../components/InsertionPlace';
import MainMenu from '../components/MainMenu';
import MatchFileButtons from '../components/MatchFileButtons';
import PointWarningBar from '../components/PointWarningBar';
import RecordingList from '../components/RecordingList';
import RosterSetup from '../components/RosterSetup';
import SetBar from '../components/SetBar';
import EventTimeEditor from '../components/EventTimeEditor';
import SetStatus from '../components/SetStatus';
import TeamsScreen from '../components/TeamsScreen';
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
import { endsWithDoublePoint, findPointWarnings } from '../domain/pointWarnings';
import { replaySet } from '../domain/replay';
import { findServeHints } from '../domain/serveHints';
import { rosterChoices, teamPlayers, togglePlayer } from '../domain/teams';
import { nextRotation, previousRotation } from '../domain/rotation';
import {
  addEvent,
  addSet,
  canAddSet,
  canRemoveSet,
  configureSet,
  correctRotation,
  correctScore,
  createMatch,
  finishSet,
  insertEvents,
  isEmptyMatch,
  planRallyRemoval,
  previewAttackType,
  playersInLineups,
  removeEntry,
  removeRally,
  removeSet,
  reopenSet,
  toggleFavorite,
  undoLast,
  updateEvent,
  updateOpponentEvent,
  updateSet,
} from '../domain/setOperations';
import { describeMatch, exportMatch, readMatchFile } from '../storage/matchFile';
import {
  loadMatch,
  loadPreviousMatch,
  parseMatch,
  saveMatch,
  savePreviousMatch,
  STORAGE_KEY,
} from '../storage/matchStorage';
import type {
  GameEvent,
  Match,
  MatchPlayer,
  MatchSet,
  OpponentEventType,
  Recording,
  Rotation,
  SelectedPlayer,
  TeamData,
  VideoMark,
} from '../types';
import { getAssignee } from '../utils/assignment';
import { newId } from '../utils/ids';
import { describeInsertion } from '../utils/insertionText';
import { isTyping } from '../utils/keyboard';
import { playerNames, PlayerNamesContext } from '../utils/playerNames';
import { useVideo } from '../video/useVideo';
import { parseYouTubeLink } from '../video/youtubeLink';
import { usePointAlerts } from './usePointAlerts';
import { useScreen } from './useScreen';
import { useTeamData } from './useTeamData';
import type { Id } from '../utils/ids';
import '../styles/App.css';

// Pierwszy mecz, gdy w przeglądarce nie ma żadnego: pierwsza niezarchiwizowana
// drużyna z listy i ośmiu jej zawodników.
function createFirstMatch(data: TeamData): Match {
  const { id, name } = data.teams.find(({ isArchived }) => !isArchived) ?? data.teams[0];
  const players = teamPlayers(data, id, null).slice(0, 8);
  return createMatch({ id, name }, players.map((player) => ({ ...player, isActive: true })));
}

// Główny komponent: przechowuje wspólny stan i przekazuje go do paneli.
function App() {
  // Zapis z przeglądarki, odczytany raz przy starcie aplikacji.
  const [loaded] = useState(loadMatch);
  const [canSave, setCanSave] = useState(loaded.canSave);
  const [storageNotice, setStorageNotice] = useState(loaded.notice);
  const [saveFailed, setSaveFailed] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(() => loadPreviousMatch() !== null);
  const [fileNotice, setFileNotice] = useState<{ text: string; failed: boolean } | null>(null);
  // Zmienia się po wczytaniu innego meczu, żeby formularze zaczęły od nowa.
  const [matchKey, setMatchKey] = useState(0);

  const screens = useScreen();
  const isMatchVisible = screens.screen === 'match';

  const teams = useTeamData();
  const teamData = teams.data;
  const [match, setMatch] = useState<Match>(() => loaded.match ?? createFirstMatch(teamData));
  const [selectedPlayer, setSelectedPlayer] = useState<SelectedPlayer>(null);
  const [selectedAction, setSelectedAction] = useState<ActionId | null>(null);
  const [selectedResult, setSelectedResult] = useState<string | null>(null);
  // Rodzaj ataku wybrany ręcznie. null: ustala go poprzednia wystawa.
  const [attackType, setAttackType] = useState<AttackTypeId | null>(null);
  const [editingEventId, setEditingEventId] = useState<Id | null>(null);
  // Nowy czas edytowanego zdarzenia, zapisywany dopiero z całą edycją.
  // undefined: bez zmiany, null: usunięcie czasu.
  const [timeChange, setTimeChange] = useState<VideoMark | null | undefined>(undefined);

  // Dodawanie we wcześniejsze miejsce. null: zwykła rejestracja lub edycja.
  const [insertion, setInsertion] = useState<Insertion | null>(null);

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

  // Zapisuje mecz po każdej zmianie.
  const latestMatch = useRef(match);
  useEffect(() => {
    latestMatch.current = match;
    if (canSave) {
      // Wynik zapisu znamy dopiero po próbie, dlatego stan ustawiamy tutaj.
      // oxlint-disable-next-line react/set-state-in-effect
      setSaveFailed(!saveMatch(match));
    }
  }, [match, canSave]);

  // Gdy mecz zmieni się w innej karcie przeglądarki, wczytuje nowszy stan,
  // żeby ta karta nie nadpisała go starszym.
  useEffect(() => {
    function handleStorage(change: StorageEvent) {
      if (change.key !== STORAGE_KEY || change.newValue === null) {
        return;
      }

      const update = parseMatch(change.newValue);
      setCanSave(update.canSave);
      setStorageNotice(update.notice);

      if (update.match) {
        setMatch(update.match);
        resetForm();
      }
    }

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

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
  }, [currentSetId, hasDraft, isMatchVisible]);

  // Zastępuje bieżący mecz innym. Najpierw odkłada jego kopię, a jeśli to się
  // nie uda, niczego nie zmienia.
  function replaceMatch(next: Match, message: string) {
    const current = latestMatch.current;
    const isWorthKeeping = !isEmptyMatch(current);
    if (isWorthKeeping) {
      if (!savePreviousMatch(current)) {
        setFileNotice({
          text: 'Nie udało się zachować kopii obecnego meczu, więc nic nie zmieniono. Najpierw wyeksportuj go do pliku.',
          failed: true,
        });
        return;
      }
      setHasPrevious(true);
    }

    setMatch(next);
    video.reset(next.sets);
    resetForm();
    setMatchKey((key) => key + 1);
    setFileNotice({
      text: isWorthKeeping
        ? `${message} Do tego sprzed zmiany wrócisz przyciskiem „Przywróć poprzedni mecz”.`
        : message,
      failed: false,
    });
  }

  async function importMatch(file: File) {
    if (!confirmLeavingDraft()) {
      return;
    }
    const result = await readMatchFile(file);
    if ('problem' in result) {
      setFileNotice({ text: result.problem, failed: true });
      return;
    }

    const current = latestMatch.current;
    const question = [
      `Wczytać mecz z pliku „${file.name}”?`,
      `W pliku: ${describeMatch(result.match)}${result.exportedAt ? `. Zapisano: ${result.exportedAt}` : ''}.`,
      ...(result.skipped > 0
        ? [`Uwaga: część pliku jest uszkodzona. Pominięte elementy: ${result.skipped}.`]
        : []),
      ...(isEmptyMatch(current)
        ? []
        : [
            `Zastąpi on obecny mecz: ${describeMatch(current)}. Kopia obecnego meczu zostanie w tej przeglądarce${
              hasPrevious ? ' w miejsce wcześniejszej kopii' : ''
            }.`,
          ]),
    ].join('\n\n');

    if (window.confirm(question)) {
      replaceMatch(result.match, 'Wczytano mecz z pliku.');
    }
  }

  // Zamienia miejscami bieżący mecz i kopię, więc można wrócić także z powrotem.
  function restorePrevious() {
    if (!confirmLeavingDraft()) {
      return;
    }
    const previous = loadPreviousMatch();
    if (!previous) {
      setHasPrevious(false);
      setFileNotice({ text: 'Nie udało się odczytać kopii poprzedniego meczu.', failed: true });
      return;
    }
    if (
      window.confirm(
        `Przywrócić poprzedni mecz: ${describeMatch(previous)}?\n\nObecny mecz: ${describeMatch(latestMatch.current)}. Zostanie zachowany jako kopia.`
      )
    ) {
      replaceMatch(previous, 'Przywrócono poprzedni mecz.');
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
    setMatch((current) => togglePlayer(current, player));

    if (selectedPlayer === player.id) {
      setSelectedPlayer(null);
    }
  }

  const choices = rosterChoices(match, teamData);
  const matchPlayers = choices.filter((player) => player.isActive);

  const currentAction: ActionType | undefined = actionTypes.find(
    (action) => action.id === selectedAction
  );

  const currentResult = currentAction?.results.find(
    (result) => result.id === selectedResult
  );

  // Komu można przypisać zdarzenie przy obecnym wyborze akcji i wyniku.
  const assignee = getAssignee(currentAction, currentResult);

  // Zmiana rodzaju akcji czyści wybrany wcześniej wynik.
  // Czyści też "Drużynę", jeśli nowa akcja wymaga konkretnego zawodnika.
  function chooseAction(actionId: ActionId) {
    const action = actionTypes.find((item) => item.id === actionId);

    setSelectedAction(actionId);
    setSelectedResult(null);

    if (
      selectedPlayer === 'team' &&
      (assignee === 'team' || getAssignee(action) === 'player')
    ) {
      setSelectedPlayer(null);
    }
  }

  // Wynik dotyczący całej drużyny (np. "Błąd rotacji") sam wybiera "Drużynę".
  // Po zmianie na inny wynik ten automatyczny wybór znika.
  function chooseResult(resultId: string) {
    const result = currentAction?.results.find((item) => item.id === resultId);
    const nextAssignee = getAssignee(currentAction, result);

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
    setSelectedAction(null);
    setSelectedResult(null);
    setAttackType(null);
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
    }
  }

  // Usuwa z historii zdarzenie albo ręczną korektę.
  function deleteEntry(entryId: Id) {
    const isEvent = replay.contexts.has(entryId);
    const confirmed = window.confirm(
      isEvent
        ? 'Czy na pewno chcesz usunąć to zdarzenie?'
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

  function describeInsertionPanel(target: Insertion): PanelInsertion {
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

  const matchScreen = (
    <PlayerNamesContext value={playerNames(match.players)}>
      <div className="app">
        <TopBar
          match={match}
          setNumber={currentSet.number}
          onMenu={() => screens.open('menu')}
        >
          <MatchFileButtons
            canReplace={canSave}
            hasPrevious={hasPrevious}
            onExport={() => exportMatch(match)}
            onImport={importMatch}
            onRestore={restorePrevious}
          />
        </TopBar>

        {fileNotice && (
          <p
            className={`file-notice ${fileNotice.failed ? 'failed' : ''}`}
            role={fileNotice.failed ? 'alert' : 'status'}
          >
            {fileNotice.text}
            <button className="link-button" onClick={() => setFileNotice(null)}>
              Zamknij
            </button>
          </p>
        )}

        <main key={matchKey}>
          {(storageNotice || saveFailed) && (
            <p className="storage-notice" role="alert">
              {saveFailed
                ? 'Nie udało się zapisać ostatnich zmian w przeglądarce. Nie zamykaj strony.'
                : storageNotice}
            </p>
          )}

          <div className="match-setup">
            <RosterSetup
              choices={choices}
              lockedPlayers={
                new Set([
                  ...playersInLineups(match),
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
              onFinish={(score) => {
                if (!confirmLeavingDraft()) {
                  return;
                }
                changeSet((set) => finishSet(set, score));
                resetForm();
              }}
              onReopen={() => changeSet(reopenSet)}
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
                serveHints={findServeHints(replay, currentSet.config?.firstServe ?? null)}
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
                  court={editedContext?.court ?? placeReplay.court}
                  liberoId={currentSet.config?.libero?.playerId ?? null}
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
                />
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
              matchPlayers={matchPlayers}
              selectedPlayer={selectedPlayer}
              selectedAction={selectedAction}
              selectedResult={selectedResult}
              attackType={attackType}
              automaticAttackType={
                selectedAction === 'attack' ? previewAttackType(placeSet, editingEventId) : null
              }
              isEditing={editingEventId !== null}
              insertion={insertion && describeInsertionPanel(insertion)}
              onSelectPlayer={setSelectedPlayer}
              onChooseAction={chooseAction}
              onSelectResult={chooseResult}
              onSelectAttackType={setAttackType}
              onRegister={registerEvent}
              onCancelEdit={resetForm}
            />
          </div>
        </main>
      </div>
    </PlayerNamesContext>
  );

  // Raz otwarty ekran zostaje w tle, tylko niewidoczny. Dzięki temu film, szkic
  // akcji i niezapisane formularze są po powrocie takie same.
  return (
    <>
      {screens.screen === 'menu' && (
        <MainMenu
          match={match}
          setNumber={currentSet.number}
          teamCount={teamData.teams.filter(({ isArchived }) => !isArchived).length}
          onOpenMatch={() => screens.open('match')}
          onOpenTeams={() => screens.open('teams')}
        />
      )}
      {screens.wasOpened('match') && <div hidden={!isMatchVisible}>{matchScreen}</div>}
      {screens.wasOpened('teams') && (
        <div hidden={screens.screen !== 'teams'}>
          <TeamsScreen
            data={teamData}
            canEdit={teams.canSave}
            notice={teams.notice}
            match={match}
            loadPreviousMatch={loadPreviousMatch}
            onChange={teams.change}
            onMenu={() => screens.open('menu')}
          />
        </div>
      )}
    </>
  );
}

export default App;
