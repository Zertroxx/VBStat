// Które nagrania da się oglądać na ekranie filmu: na razie tylko z YouTube.
import type { Match, Recording } from '../types';

type WatchableRecording = Recording & { source: { kind: 'youtube'; videoId: string } };

export const isWatchable = (recording: Recording): recording is WatchableRecording =>
  !recording.isRemoved && recording.source.kind === 'youtube';

export const hasFilm = (match: Match) =>
  match.sets.some(({ recordings }) => recordings.some(isWatchable));
