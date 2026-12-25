import { useRef, useState } from 'react';
import YouTubePlayer from '../components/YouTubePlayer';
import { replaySet } from '../domain/replay';
import type { GameEvent, Match, Recording, VideoMark } from '../types';
import { describeEvent, formatScore, formatTime } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { playerNames } from '../utils/playerNames';
import type { VideoController } from '../video/videoController';

// Film rusza trochę wcześniej, żeby było widać, skąd wzięło się zagranie.
export const LEAD_SECONDS = 2;

type WatchableRecording = Recording & { source: { kind: 'youtube'; videoId: string } };

const isWatchable = (recording: Recording): recording is WatchableRecording =>
  !recording.isRemoved && recording.source.kind === 'youtube';

// Film z listą akcji. Kliknięcie akcji włącza film od tego momentu, a lista
// zostaje w tym samym miejscu.
function FilmView({ match, hiddenPlayers }: { match: Match; hiddenPlayers: Id[] }) {
  // Zaczynamy od pierwszego seta z nagraniem.
  const [setId, setSetId] = useState(
    () => (match.sets.find(({ recordings }) => recordings.some(isWatchable)) ?? match.sets[0]).id
  );
  const [recordingId, setRecordingId] = useState<string | null>(null); // null: pierwsze w secie
  const [playerId, setPlayerId] = useState<Id | 'team' | null>(null); // null: wszyscy
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [playedId, setPlayedId] = useState<Id | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attached = useRef<{ recordingId: string; controller: VideoController } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  // Od czego zacząć, gdy na ekranie pojawi się inne nagranie. null: od początku.
  const requested = useRef<VideoMark | null>(null);

  const set = match.sets.find(({ id }) => id === setId)!;
  const recordings = set.recordings.filter(isWatchable);
  const active = recordings.find(({ id }) => id === recordingId) ?? recordings[0];

  const nameOf = playerNames(match.players);
  const numberOf = (id: Id | 'team') =>
    id === 'team' || hiddenPlayers.includes(id)
      ? null
      : (match.players.find((player) => player.id === id)?.number ?? null);
  const label = (id: Id | 'team') => [numberOf(id), nameOf(id)].filter((part) => part !== null).join(' ');

  // Osoby z zapisaną akcją w tym meczu, według numeru. Ukryte i drużyna na końcu.
  const people = [
    ...new Set(
      match.sets.flatMap(({ timeline }) =>
        timeline.flatMap((entry) => (entry.kind === 'event' ? [entry.playerId] : []))
      )
    ),
  ].toSorted(
    (a, b) =>
      (numberOf(a) ?? 100) - (numberOf(b) ?? 100) ||
      Number(a === 'team') - Number(b === 'team') ||
      nameOf(a).localeCompare(nameOf(b), 'pl')
  );

  const { rallies, contexts } = replaySet(set);
  const shown = rallies.flatMap((rally) => {
    const events = rally.entries.filter(
      (entry): entry is GameEvent =>
        (entry.kind === 'event' || entry.kind === 'opponent') &&
        (!onlyFavorites || entry.isFavorite) &&
        (playerId === null || (entry.kind === 'event' && entry.playerId === playerId))
    );
    return events.length > 0 ? [{ rally, events }] : [];
  });

  function play(event: GameEvent, mark: VideoMark) {
    setPlayedId(event.id);
    // Tylko w poziomie na telefonie film mógł zniknąć z ekranu.
    frameRef.current?.scrollIntoView?.({ block: 'nearest' });
    const start = { ...mark, seconds: Math.max(mark.seconds - LEAD_SECONDS, 0) };
    if (attached.current?.recordingId === mark.recordingId) {
      requested.current = null;
      attached.current.controller.playFrom(start.seconds);
    } else {
      requested.current = start;
      setRecordingId(mark.recordingId);
    }
  }

  function changeSet(next: Id) {
    requested.current = null;
    setSetId(next);
    setRecordingId(null);
    setPlayedId(null);
    setError(null);
  }

  return (
    <div className="viewer-film">
      <div className="film-top">
        <div className="film-frame" ref={frameRef}>
          {active ? (
            <YouTubePlayer
              key={active.id}
              recordingId={active.id}
              videoId={active.source.videoId}
              onAttach={(id, controller) => {
                attached.current = { recordingId: id, controller };
                if (requested.current?.recordingId === id) {
                  controller.playFrom(requested.current.seconds);
                }
              }}
              onDetach={() => {
                attached.current = null;
              }}
              onStateChange={(state) => setError(state.error)}
            />
          ) : (
            <p className="film-missing">Ten set nie ma nagrania.</p>
          )}
        </div>

        <div className="film-filters">
          {error && <p role="alert">{error}</p>}
          <div>
            <select
              className="film-set"
              aria-label="Set"
              value={setId}
              onChange={(e) => changeSet(e.target.value as Id)}
            >
              {match.sets.map((item) => (
                <option key={item.id} value={item.id}>
                  Set {item.number}
                </option>
              ))}
            </select>
            <select
              aria-label="Zawodnik"
              value={playerId ?? ''}
              onChange={(e) => setPlayerId((e.target.value || null) as Id | 'team' | null)}
            >
              <option value="">Wszyscy</option>
              {people.map((id) => (
                <option key={id} value={id}>
                  {label(id)}
                </option>
              ))}
            </select>
            <button
              className={`choice-button ${onlyFavorites ? 'selected' : ''}`}
              aria-pressed={onlyFavorites}
              onClick={() => setOnlyFavorites(!onlyFavorites)}
            >
              <span className="film-star" aria-hidden="true">
                ★
              </span>{' '}
              Wyróżnione
            </button>
          </div>
          {recordings.length > 1 && (
            <div role="group" aria-label="Nagranie">
              {recordings.map(({ id }, index) => (
                <button
                  key={id}
                  className={`choice-button ${id === active.id ? 'selected' : ''}`}
                  aria-pressed={id === active.id}
                  onClick={() => {
                  requested.current = null;
                  setRecordingId(id);
                }}
                >
                  Film {index + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="film-actions">
        {shown.length === 0 && (
          <p>
            {onlyFavorites
              ? 'Nie ma tu wyróżnionych akcji. Oznacza je gwiazdką osoba, która prowadzi statystyki.'
              : 'Nie ma tu takich akcji.'}
          </p>
        )}
        {shown.map(({ rally, events }) => (
          <section key={rally.id} aria-label={`Akcja ${rally.number}`}>
            <h3>
              <span>{rally.number === 0 ? 'Przed pierwszą akcją' : `Akcja ${rally.number}`}</span>
              <span>{formatScore(rally.scoreAfter)}</span>
            </h3>
            {events.map((event) => {
              const { video } = event;
              const index = recordings.findIndex(({ id }) => id === video?.recordingId);
              const text = describeEvent(event, nameOf, contexts.get(event.id)?.attackType);
              const content = (
                <>
                  <span className="film-time">
                    {video ? formatTime(video.seconds) : '–'}
                    {index >= 0 && recordings.length > 1 && <small>film {index + 1}</small>}
                  </span>
                  <span>
                    {event.kind === 'event' ? text.action : text.result}
                    {event.kind === 'event' && (
                      <small>
                        {label(event.playerId)} · {text.result}
                      </small>
                    )}
                  </span>
                  {event.isFavorite && (
                    <span className="film-star" role="img" aria-label="Wyróżniona">
                      ★
                    </span>
                  )}
                </>
              );
              return video && index >= 0 ? (
                <button
                  key={event.id}
                  className={`film-event ${event.id === playedId ? 'selected' : ''}`}
                  aria-current={event.id === playedId || undefined}
                  onClick={() => play(event, video)}
                >
                  {content}
                </button>
              ) : (
                <div key={event.id} className="film-event">
                  {content}
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}

export default FilmView;
