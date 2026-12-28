import { useEffect, useEffectEvent, useState } from 'react';
import type { PanelInsertion } from '../components/ActionPanel';
import type { Insertion } from '../components/EventHistory';
import { InsertionBanner, InsertionPreview } from '../components/InsertionPlace';
import { actionTypes } from '../data/mockData';
import type { ActionId, ActionType, AttackTypeId } from '../data/mockData';
import {
  addRecording,
  createRecording,
  isRecordingUsed,
  removeRecording,
  renameRecording,
  restoreRecording,
} from '../domain/recordings';
import { canStartRally, planInsertion, setAtPlace } from '../domain/insertion';
import { playersInUse } from '../domain/matchRoster';
import { endsWithDoublePoint, findPointWarnings } from '../domain/pointWarnings';
import { replaySet } from '../domain/replay';
import { setRoles } from '../domain/roles';
import { suggestedAction, suggestedPlayer } from '../domain/suggestions';
import { findSubstitutionQuestion } from '../domain/substitutions';
import { rosterChoices, togglePlayer } from '../domain/teams';
import { isSubstitution } from '../domain/timeline';
import type { Place } from '../domain/timeline';
import {
  addEvent,
  addSubstitution,
  correctRotation,
  insertEvents,
  planRallyRemoval,
  removeEntry,
  removeRally,
  undoLast,
  updateEvent,
  updateOpponentEvent,
  updateSet,
} from '../domain/setOperations';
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
import { getAssignee } from '../utils/assignment';
import { newId } from '../utils/ids';
import { describeInsertion } from '../utils/insertionText';
import { isTyping } from '../utils/keyboard';
import { useVideo } from '../video/useVideo';
import { parseYouTubeLink } from '../video/youtubeLink';
import { usePointAlerts } from './usePointAlerts';
import type { Id } from '../utils/ids';

// Rejestrowanie na ekranie meczu: co jest wybrane w panelu, edycja, dodawanie we
// wcześniejsze miejsce, nagrania i wszystkie zmiany bieżącego seta.
export function useRegistration({
  match,
  setMatch,
  teamData,
  playerOrder,
  matchKey,
  isMatchVisible,
}: {
  match: Match;
  setMatch: (change: Match | ((current: Match) => Match)) => void;
  teamData: TeamData;
  playerOrder: Stores['playerOrder'];
  matchKey: number;
  isMatchVisible: boolean;
}) {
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
  const [savedOrder, setSavedOrder] = useState({ teamId, order: playerOrder.load(teamId) });
  if (savedOrder.teamId !== teamId) {
    setSavedOrder({ teamId, order: playerOrder.load(teamId) });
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
    playerOrder.save(teamId, order);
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

  return {
    video, currentSet, currentSetId, replay, placeReplay, placeSet, pointWarnings, pointAlerts,
    isFinished, isLocked, editedEvent, editedContext, draft, hasDraft, insertion, setInsertion,
    liberoId, question, matchPlayers, choices, savedOrder, editingEventId, timeChange, setTimeChange,
    selectedPlayer, selectedAction, selectedResult, attackType, setAttackType, zone, setZone,
    currentAction, assignee, setDismissedPrompts,
    resetForm, confirmLeavingDraft, changeSet, undo, selectSet, startInsertion,
    saveSubstitution, changeRotation, changeRoster, choosePlayer, chooseAction, chooseResult,
    changeOrder, editEvent, deleteEntry, deleteRally, addYouTubeRecording, addYouTubeVideo,
    deleteRecording, registerOpponentEvent, registerEvent, describeInsertionPanel,
    describeSubstitutionPlace,
  };
}

export type Registration = ReturnType<typeof useRegistration>;
