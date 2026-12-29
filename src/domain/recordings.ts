// Operacje na nagraniach seta. Nie zmieniają historii, wyniku ani rotacji,
// dlatego działają też w zakończonym secie i nie trafiają do cofania.
import type { Match, MatchSet, Recording, RecordingSource, VideoMark } from '../types';
import type { Id } from '../utils/ids';

export function createRecording(name: string, source: RecordingSource): Recording {
  return { id: crypto.randomUUID(), name: name.trim(), source, isRemoved: false };
}

export function addRecording(set: MatchSet, recording: Recording): MatchSet {
  return { ...set, recordings: [...set.recordings, recording] };
}

export function renameRecording(set: MatchSet, recordingId: string, name: string): MatchSet {
  const trimmed = name.trim();
  if (!trimmed) {
    return set;
  }
  return {
    ...set,
    recordings: set.recordings.map((recording) =>
      recording.id === recordingId ? { ...recording, name: trimmed } : recording
    ),
  };
}

// Czy na nagranie wskazuje zdarzenie z historii albo takie, które może wrócić
// po cofnięciu operacji.
export function isRecordingUsed(set: MatchSet, recordingId: string): boolean {
  return [...set.timeline, ...set.undo.flatMap((step) => step.timeline.removed)].some(
    (entry) =>
      (entry.kind === 'event' || entry.kind === 'opponent') &&
      entry.video?.recordingId === recordingId
  );
}

// Używane nagranie zostaje w danych jako usunięte, żeby zdarzenia zachowały
// swoje czasy. Nieużywane, np. dodane przez pomyłkę, znika całkowicie.
export function removeRecording(set: MatchSet, recordingId: string): MatchSet {
  return {
    ...set,
    recordings: isRecordingUsed(set, recordingId)
      ? set.recordings.map((recording) =>
          recording.id === recordingId ? { ...recording, isRemoved: true } : recording
        )
      : set.recordings.filter((recording) => recording.id !== recordingId),
  };
}

// Przywraca usunięte nagranie, np. gdy użytkownik ponownie doda ten sam link.
// ID się nie zmienia, więc timestampy zdarzeń znów działają.
export function restoreRecording(set: MatchSet, recordingId: string): MatchSet {
  return {
    ...set,
    recordings: set.recordings.map((recording) =>
      recording.id === recordingId ? { ...recording, isRemoved: false } : recording
    ),
  };
}

// Nagranie, z którego pochodzi ostatnie zdarzenie z timestampem.
export function lastUsedRecordingId(set: MatchSet): string | null {
  const last = set.timeline.findLast(
    (entry) => (entry.kind === 'event' || entry.kind === 'opponent') && entry.video !== null
  );
  return last && 'video' in last ? (last.video?.recordingId ?? null) : null;
}

// Ostatni zapisany moment tego samego filmu w podanym secie, a gdy go nie ma, we
// wcześniejszych. Od niego zaczyna się film po odświeżeniu strony i w nowym secie.
export function lastMomentOf(sets: MatchSet[], setId: Id, { id, source }: Recording): number | null {
  const isSame = (recording: Recording) =>
    recording.id === id ||
    (source.kind === 'youtube' &&
      recording.source.kind === 'youtube' &&
      recording.source.videoId === source.videoId);

  for (const set of sets.slice(0, sets.findIndex((item) => item.id === setId) + 1).toReversed()) {
    const ids = new Set(set.recordings.filter(isSame).map((recording) => recording.id));
    const last = set.timeline.findLast(
      (entry) => 'video' in entry && entry.video !== null && ids.has(entry.video.recordingId)
    );
    if (last && 'video' in last && last.video) {
      return last.video.seconds;
    }
  }
  return null;
}

export interface MatchRecording {
  setId: Id;
  setNumber: number;
  recording: Recording;
}

// Zbiorcza lista nagrań meczu. Jest składana z setów, a nie zapisywana osobno.
export function matchRecordings(match: Match): MatchRecording[] {
  return match.sets.flatMap((set) =>
    set.recordings.map((recording) => ({ setId: set.id, setNumber: set.number, recording }))
  );
}

// Nagrania z najbliższego wcześniejszego seta, który jakieś ma, bez tych, które
// są już w bieżącym. Służą do dodania tego samego filmu bez wklejania linku.
export function reusableRecordings(match: Match, setId: Id): MatchRecording[] {
  const index = match.sets.findIndex((set) => set.id === setId);
  const available = (set: MatchSet) =>
    set.recordings.flatMap((recording) =>
      !recording.isRemoved && recording.source.kind === 'youtube'
        ? [{ recording, videoId: recording.source.videoId }]
        : []
    );
  const source = match.sets.slice(0, Math.max(index, 0)).findLast((set) => available(set).length > 0);
  if (!source) {
    return [];
  }
  const present = new Set(available(match.sets[index]).map(({ videoId }) => videoId));
  return available(source)
    .filter(({ videoId }) => !present.has(videoId))
    .map(({ recording }) => ({ setId: source.id, setNumber: source.number, recording }));
}

// Moment w nagraniu zaokrąglony do 0,1 s. null: czas jest nieznany.
export function createVideoMark(recordingId: string, seconds: number | null): VideoMark | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return null;
  }
  return { recordingId, seconds: Math.round(seconds * 10) / 10 };
}

// Kliknięcie czasu pokazuje film trochę wcześniej, żeby było widać, skąd wzięło się
// zagranie. Tak samo przy rejestrowaniu i u oglądających. Zapisany czas się nie zmienia.
export const LEAD_SECONDS = 5;

export const withLead = (seconds: number) => Math.max(seconds - LEAD_SECONDS, 0);
