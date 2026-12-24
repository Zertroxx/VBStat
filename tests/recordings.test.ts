// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addRecording,
  createRecording,
  createVideoMark,
  matchRecordings,
  removeRecording,
  renameRecording,
} from '../src/domain/recordings';
import { replaySet } from '../src/domain/replay';
import {
  addEvent,
  addSet,
  canRemoveSet,
  configureSet,
  finishSet,
  removeEntry,
  reopenSet,
  undoLast,
  updateEvent,
  updateOpponentEvent,
  updateSet,
} from '../src/domain/setOperations';
import {
  BACKUP_KEY,
  FORMAT_VERSION,
  loadMatch,
  parseMatch,
  saveMatch,
  upgradeBackupKey,
} from '../src/storage/matchStorage';
import type { MatchSet, VideoMark } from '../src/types';
import { formatTime } from '../src/utils/eventDisplay';
import { config, events, matchOf, newMatch, newSet, P, scoreOf } from './helpers';

beforeEach(() => localStorage.clear());

const film = createRecording(' Część 1 ', { kind: 'youtube', videoId: 'abcdefghijk' });
const file = createRecording('set1.mp4', { kind: 'local' });
const withFilms = () => addRecording(addRecording(newSet(), film), file);

const ace = (set: MatchSet, video: VideoMark | null) =>
  addEvent(set, {
    kind: 'event',
    video,
    playerId: P(1),
    actionId: 'serve',
    resultId: 'ace',
    attackTypeId: null,
    defenseTypeId: null,
  });
const opponentPoint = (set: MatchSet, video: VideoMark | null) =>
  addEvent(set, { kind: 'opponent', video, type: 'opponent_point' });

describe('nagrania seta', () => {
  it('set może mieć wiele nagrań z własnymi ID i nazwami', () => {
    const set = renameRecording(withFilms(), file.id, 'Końcówka');
    expect(set.recordings.map((item) => item.name)).toEqual(['Część 1', 'Końcówka']);
    expect(film.id).not.toBe(file.id);
    expect(renameRecording(set, file.id, '  ')).toBe(set);
  });

  it('nieużywane nagranie znika, a używane zostaje oznaczone jako usunięte', () => {
    const mark = createVideoMark(film.id, 66);
    const set = removeRecording(removeRecording(ace(withFilms(), mark), film.id), file.id);
    expect(set.recordings).toEqual([{ ...film, isRemoved: true }]);
    expect(events(set)[0].video).toEqual(mark);
    expect(formatTime(events(set)[0].video!.seconds)).toBe('01:06');
  });

  it('zdarzenie przywrócone cofnięciem nadal ma swoje nagranie', () => {
    let set = ace(withFilms(), createVideoMark(film.id, 5));
    set = removeRecording(removeEntry(set, events(set)[0].id), film.id);
    set = undoLast(set);
    expect(events(set)[0].video?.recordingId).toBe(film.id);
    expect(set.recordings.find((item) => item.id === film.id)?.isRemoved).toBe(true);
  });

  it('cofanie operacji nie zmienia listy nagrań', () => {
    const set = addRecording(ace(newSet(), null), film);
    expect(undoLast(set).recordings).toEqual([film]);
  });

  it('zakończony set: nagrania można zmieniać, a po otwarciu także zdarzenia', () => {
    const mark = createVideoMark(film.id, 12.3);
    let set = finishSet(ace(withFilms(), mark), { us: 25, opponent: 20 });
    set = renameRecording(set, film.id, 'Nowa nazwa');
    expect(set.recordings[0].name).toBe('Nowa nazwa');
    expect(events(set)[0].video).toEqual(mark);

    set = opponentPoint(reopenSet(set), createVideoMark(file.id, 20));
    expect(events(set).map((event) => event.video?.recordingId)).toEqual([film.id, file.id]);
  });

  it('mecz zbiera nagrania ze wszystkich setów', () => {
    const empty = newMatch([1]);
    const firstId = empty.currentSetId;
    let match = updateSet(empty, firstId, (set) =>
      finishSet(addRecording(configureSet(set, config()), film), { us: 25, opponent: 0 })
    );
    match = addSet(match);
    const secondId = match.currentSetId;
    match = updateSet(match, secondId, (set) => addRecording(set, file));
    expect(matchRecordings(match)).toEqual([
      { setId: firstId, setNumber: 1, recording: film },
      { setId: secondId, setNumber: 2, recording: file },
    ]);
    // Set z nagraniem nie jest pusty.
    expect(canRemoveSet(match, secondId)).toBe(false);
    const removed = updateSet(match, secondId, (set) => removeRecording(set, file.id));
    expect(canRemoveSet(removed, secondId)).toBe(true);
  });
});

describe('timestampy', () => {
  it('mają dokładność 0,1 s, a nieznany czas to null', () => {
    expect(createVideoMark('a', 66.04)).toEqual({ recordingId: 'a', seconds: 66 });
    expect(createVideoMark('a', 66.26)).toEqual({ recordingId: 'a', seconds: 66.3 });
    expect(createVideoMark('a', 0)).toEqual({ recordingId: 'a', seconds: 0 });
    for (const seconds of [null, Number.NaN, Infinity, -1]) {
      expect(createVideoMark('a', seconds)).toBeNull();
    }
  });

  it('edycja nie zmienia timestampu zdarzenia ani punktu przeciwnika', () => {
    const first = createVideoMark(film.id, 10);
    const second = createVideoMark(file.id, 20.5);
    let set = opponentPoint(ace(withFilms(), first), second);
    const [event, point] = events(set);
    set = updateEvent(set, event.id, {
      playerId: P(2),
      actionId: 'attack',
      resultId: 'error',
      attackTypeId: 'after_set',
      defenseTypeId: null,
    });
    set = updateOpponentEvent(set, point.id, 'opponent_error');
    expect(events(set).map((item) => item.video)).toEqual([first, second]);
  });

  it('nie wpływają na wynik, rotacje ani podział na akcje', () => {
    const plain = opponentPoint(ace(withFilms(), null), null);
    // Drugi czas jest wcześniejszy: liczy się kolejność zapisu, nie czas.
    const marked = opponentPoint(
      ace(withFilms(), createVideoMark(film.id, 100)),
      createVideoMark(film.id, 5)
    );
    const summary = (set: MatchSet) => {
      const { score, rotation, rallies } = replaySet(set);
      return { score, rotation, rallies: rallies.map((rally) => rally.entries.length) };
    };
    expect(summary(marked)).toEqual(summary(plain));
  });
});

describe('zapis nagrań', () => {
  it('zapisuje i odczytuje nagrania, timestampy i cofanie', () => {
    const set = opponentPoint(ace(withFilms(), createVideoMark(film.id, 66.3)), null);
    const match = matchOf([removeRecording(set, film.id)], [1, 2]);
    saveMatch(match);
    expect(loadMatch()).toEqual({ match, canSave: true, notice: null });
  });

  it('przenosi zapis w wersji 2 razem z cofaniem i zostawia kopię', () => {
    // Prawdziwy kształt wersji 2: czas 0, bez listy nagrań, usunięte
    // zdarzenie przechowywane w kroku cofania.
    const event = (id: number) => ({
      kind: 'event',
      id,
      timeSeconds: 0,
      playerId: 1,
      actionId: 'serve',
      resultId: 'ace',
      attackTypeId: null,
      isFavorite: false,
    });
    const oldConfig = {
      startRotation: 1,
      firstServe: 'us',
      lineup: { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6 },
      libero: null,
    };
    const step = (label: string, timeline: object) => ({
      label,
      config: oldConfig,
      status: 'in_progress',
      officialScore: null,
      timeline,
    });
    const raw = JSON.stringify({
      formatVersion: 2,
      match: {
        activePlayers: [1, 2],
        currentSetId: 1,
        sets: [
          {
            id: 1,
            number: 1,
            config: oldConfig,
            status: 'in_progress',
            officialScore: null,
            timeline: [
              event(1),
              { kind: 'opponent', id: 3, timeSeconds: 0, type: 'opponent_point', isFavorite: true },
              { kind: 'score', id: 4, team: 'us', delta: 1 },
            ],
            undo: [step('usunięcie zdarzenia', { start: 1, added: 0, removed: [event(2)] })],
          },
        ],
      },
    });

    const { match, canSave, notice } = parseMatch(raw);
    expect({ canSave, notice }).toEqual({ canSave: true, notice: null });
    const set = match!.sets[0];
    expect(set.recordings).toEqual([]);
    expect(events(set).map((item) => item.video)).toEqual([null, null]);
    expect(JSON.stringify(match)).not.toContain('timeSeconds');
    expect(scoreOf(set)).toEqual({ us: 2, opponent: 1 });

    const restored = undoLast(set);
    expect(events(restored).map((item) => item.kind)).toEqual(['event', 'event', 'opponent']);
    expect([events(restored)[0].id, events(restored)[2].id]).toEqual(
      events(set).map((item) => item.id)
    );
    expect(events(restored)[1].video).toBeNull();

    expect(localStorage.getItem(upgradeBackupKey(2))).toBe(raw);
    expect(localStorage.getItem(BACKUP_KEY)).toBeNull();
  });

  it('pomija uszkodzone nagranie, ale zachowuje zdarzenia i ich czasy', () => {
    const match = matchOf([ace(withFilms(), createVideoMark(film.id, 7))], [1, 2]);
    const broken = structuredClone(match) as unknown as { sets: { recordings: unknown[] }[] };
    broken.sets[0].recordings[0] = { id: film.id };
    const raw = JSON.stringify({ formatVersion: FORMAT_VERSION, match: broken });
    const result = parseMatch(raw);
    expect(result.match?.sets[0].recordings).toEqual([file]);
    expect(result.match?.sets[0].timeline).toEqual(match.sets[0].timeline);
    expect(result.notice).toContain('Pominięto');
    expect(localStorage.getItem(BACKUP_KEY)).toBe(raw);
  });
});
