import ActionPanel from './ActionPanel';
import EventHistory from './EventHistory';
import PointWarningBar from './PointWarningBar';
import RecordingList from './RecordingList';
import RosterSetup from './RosterSetup';
import SetBar from './SetBar';
import EventTimeEditor from './EventTimeEditor';
import SetStatus from './SetStatus';
import SubstitutionForm from './SubstitutionForm';
import SubstitutionPrompt from './SubstitutionPrompt';
import SyncBadge from './SyncBadge';
import TopBar from './TopBar';
import VideoPanel from './VideoPanel';
import { matchRecordings, renameRecording, reusableRecordings } from '../domain/recordings';
import { defaultPlace } from '../domain/insertion';
import { archivedChoices, isTeamKnown, playersInUse } from '../domain/matchRoster';
import { setRoles } from '../domain/roles';
import { playerGroups } from '../domain/suggestions';
import { findServeHints } from '../domain/serveHints';
import { isSubstitution } from '../domain/timeline';
import { nextRotation, previousRotation } from '../domain/rotation';
import {
  addSet,
  canAddSet,
  canRemoveSet,
  configureSet,
  correctScore,
  finishSet,
  previewAttackType,
  previewAttackZone,
  previewReceptionZone,
  removeSet,
  reopenSet,
  toggleFavorite,
} from '../domain/setOperations';
import { matchTitle } from '../storage/matchFile';
import { playerNames, PlayerNamesContext } from '../utils/playerNames';
import type { ReactNode } from 'react';
import type { SyncState } from '../database/matchSync';
import type { Registration } from '../app/useRegistration';
import type { Match, TeamData } from '../types';

// Ekran rejestrowania meczu. Tylko układa części: stan i zmiany są w useRegistration.
interface MatchScreenProps {
  registration: Registration;
  match: Match;
  setMatch: (change: Match | ((current: Match) => Match)) => void;
  teamData: TeamData;
  syncState: SyncState | null;
  isShared: boolean; // dane z bazy
  isMatchVisible: boolean;
  matchKey: number; // zmienia się po wczytaniu innego meczu
  notice: ReactNode; // komunikat o pliku lub zmianie meczu
  storageNotice: string | null; // problem z zapisem w przeglądarce
  onMenu: () => void;
  onDetails: () => void;
  onFinishMatch: () => void;
}

function MatchScreen({
  registration,
  match,
  setMatch,
  teamData,
  syncState,
  isShared,
  isMatchVisible,
  matchKey,
  notice,
  storageNotice,
  onMenu,
  onDetails,
  onFinishMatch,
}: MatchScreenProps) {
  const {
    video,
    currentSet,
    currentSetId,
    replay,
    placeReplay,
    placeSet,
    pointWarnings,
    pointAlerts,
    isFinished,
    isLocked,
    editedEvent,
    editedContext,
    draft,
    hasDraft,
    insertion,
    setInsertion,
    liberoId,
    question,
    matchPlayers,
    choices,
    savedOrder,
    editingEventId,
    timeChange,
    setTimeChange,
    selectedPlayer,
    selectedAction,
    selectedResult,
    attackType,
    setAttackType,
    zone,
    setZone,
    currentAction,
    assignee,
    setDismissedPrompts,
    resetForm,
    confirmLeavingDraft,
    changeSet,
    undo,
    selectSet,
    startInsertion,
    saveSubstitution,
    changeRotation,
    changeRoster,
    choosePlayer,
    chooseAction,
    chooseResult,
    changeOrder,
    editEvent,
    deleteEntry,
    deleteRally,
    addYouTubeRecording,
    addYouTubeVideo,
    deleteRecording,
    registerOpponentEvent,
    registerEvent,
    describeInsertionPanel,
    describeSubstitutionPlace,
  } = registration;

  return (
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
        onMenu={onMenu}
        onDetails={onDetails}
      />

      {isMatchVisible && notice}

      <main key={matchKey}>
        {storageNotice && (
          <p className="storage-notice" role="alert">
            {storageNotice}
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
            wayBack={isShared ? 'przez „Przegląd meczów”' : 'z kafelka w menu'}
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
            onFinishMatch={onFinishMatch}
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
}

export default MatchScreen;
