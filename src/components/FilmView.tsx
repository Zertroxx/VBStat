import { useRef, useState } from 'react';
import { actionTypes } from '../data/mockData';
import type { ActionId } from '../data/mockData';
import { replaySet } from '../domain/replay';
import type { GameEvent, Match, VideoMark } from '../types';
import { describeEvent, formatScore, formatTime } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { playerNames } from '../utils/playerNames';
import { isWatchable } from '../utils/film';
import type { VideoController } from '../video/videoController';
import SetChart from './SetChart';
import YouTubePlayer from './YouTubePlayer';
import '../styles/film.css';

// Film rusza trochę wcześniej, żeby było widać, skąd wzięło się zagranie.
export const LEAD_SECONDS = 2;

// Rodzaj akcji albo punkty z niej: 'won' zdobyte, 'lost' stracone.
type ActionFilter = ActionId | 'won' | 'lost' | null;

// Film z listą akcji. Kliknięcie akcji włącza film od tego momentu, a lista
// zostaje w tym samym miejscu.
function FilmView({ match, hiddenPlayers }: { match: Match; hiddenPlayers: Id[] }) {
  // Zaczynamy od pierwszego seta z nagraniem.
  const [setId, setSetId] = useState(
    () => (match.sets.find(({ recordings }) => recordings.some(isWatchable)) ?? match.sets[0]).id
  );
  const [recordingId, setRecordingId] = useState<string | null>(null); // null: pierwsze w secie
  const [playerId, setPlayerId] = useState<Id | 'team' | null>(null); // null: wszyscy
  const [actionFilter, setActionFilter] = useState<ActionFilter>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [playedId, setPlayedId] = useState<Id | null>(null);
  // Akcja pokazana z wykresu: podświetlona na liście, ale film jej nie gra.
  const [pointedId, setPointedId] = useState<Id | null>(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false); // tylko na małym ekranie
  const [error, setError] = useState<string | null>(null);
  const attached = useRef<{ recordingId: string; controller: VideoController } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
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

  function matchesAction(event: GameEvent): boolean {
    if (actionFilter === null) {
      return true;
    }
    if (actionFilter === 'won' || actionFilter === 'lost') {
      return contexts.get(event.id)?.point === (actionFilter === 'won' ? 'us' : 'opponent');
    }
    return (
      event.kind === 'event' &&
      event.actionId === actionFilter &&
      (resultId === null || event.resultId === resultId)
    );
  }

  const shown = rallies.flatMap((rally) => {
    const events = rally.entries.filter(
      (entry): entry is GameEvent =>
        (entry.kind === 'event' || entry.kind === 'opponent') &&
        (!onlyFavorites || entry.isFavorite) &&
        (playerId === null || (entry.kind === 'event' && entry.playerId === playerId)) &&
        matchesAction(entry)
    );
    return events.length > 0 ? [{ rally, events }] : [];
  });

  const results = actionTypes.find(({ id }) => id === actionFilter)?.results ?? [];
  const isWatched = ({ video }: GameEvent) =>
    video !== null && recordings.some(({ id }) => id === video.recordingId);
  // Do „Poprzedniej” i „Następnej”: tylko akcje z listy, które mają film.
  const listed = shown.flatMap(({ events }) => events);
  const playable = listed.filter(isWatched);
  const chosenId = pointedId ?? playedId;
  const position = playable.findIndex(({ id }) => id === chosenId);

  // Akcja pokazana z wykresu może nie mieć filmu, więc sąsiadów szukamy na liście.
  function neighbour(step: 1 | -1): GameEvent | undefined {
    const from = listed.findIndex(({ id }) => id === chosenId);
    if (from < 0) {
      return step === 1 ? playable[0] : undefined;
    }
    return (step === 1 ? listed.slice(from + 1) : listed.slice(0, from).toReversed()).find(isWatched);
  }
  const previous = neighbour(-1);
  const next = neighbour(1);

  // Kropki: przy włączonym filtrze wszystkie pasujące akcje, bez niego tylko wybrana.
  const isFiltered = playerId !== null || actionFilter !== null || onlyFavorites;
  const dots = shown.flatMap(({ rally, events }) => {
    const isChosen = events.some(({ id }) => id === chosenId);
    return isFiltered || isChosen ? [{ rallyId: rally.id, isChosen }] : [];
  });

  function reveal(eventId: Id) {
    const list = listRef.current;
    const row = list?.querySelector(`[data-event="${eventId}"]`);
    if (!list || !row) {
      return;
    }
    // Na laptopie przewija się sama lista, a na telefonie cała strona.
    if (list.scrollHeight > list.clientHeight) {
      list.scrollTop +=
        row.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientHeight / 3;
    } else {
      row.scrollIntoView?.({ block: 'end' });
    }
  }

  function point(rallyId: Id) {
    const event = shown.find(({ rally }) => rally.id === rallyId)?.events[0];
    if (event) {
      setPointedId(event.id);
      reveal(event.id);
    }
  }

  function step(event: GameEvent | undefined) {
    if (event?.video) {
      play(event, event.video);
      reveal(event.id);
    }
  }

  const filterNames = [
    playerId && label(playerId),
    actionFilter === 'won' && 'Punkty zdobyte',
    actionFilter === 'lost' && 'Punkty stracone',
    actionTypes.find(({ id }) => id === actionFilter)?.label,
    results.find(({ id }) => id === resultId)?.label,
    onlyFavorites && 'Wyróżnione',
  ].filter(Boolean);

  function play(event: GameEvent, mark: VideoMark) {
    setPlayedId(event.id);
    setPointedId(null);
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
    setPointedId(null);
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

        <SetChart set={set} title={`Set ${set.number}`} dots={dots} onDot={point} />

        <div className="film-filters">
          {error && <p role="alert">{error}</p>}
          <div className="film-steps">
            <button
              className="choice-button"
              aria-label="Poprzednia akcja"
              disabled={!previous}
              onClick={() => step(previous)}
            >
              ‹ Poprzednia
            </button>
            <span>
              {position >= 0 ? `${position + 1} z ${playable.length}` : `Z filmem: ${playable.length}`}
            </span>
            <button
              className="choice-button"
              aria-label="Następna akcja"
              disabled={!next}
              onClick={() => step(next)}
            >
              Następna ›
            </button>
          </div>
          <button
            className="choice-button film-filter-toggle"
            aria-expanded={isFilterOpen}
            onClick={() => setIsFilterOpen(!isFilterOpen)}
          >
            {isFilterOpen ? '▴' : '▾'} Filtry: {filterNames.join(', ') || 'brak'}
          </button>
          <div className={`film-filter-grid ${isFilterOpen ? 'open' : ''}`}>
            <select aria-label="Set" value={setId} onChange={(e) => changeSet(e.target.value as Id)}>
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
            <select
              aria-label="Rodzaj akcji"
              value={actionFilter ?? ''}
              onChange={(e) => {
                setActionFilter((e.target.value || null) as ActionFilter);
                setResultId(null);
              }}
            >
              <option value="">Każdy rodzaj akcji</option>
              {actionTypes.map((action) => (
                <option key={action.id} value={action.id}>
                  {action.label}
                </option>
              ))}
              <option value="won">Punkty zdobyte</option>
              <option value="lost">Punkty stracone</option>
            </select>
            <select
              aria-label="Wynik akcji"
              value={resultId ?? ''}
              disabled={results.length === 0}
              onChange={(e) => setResultId(e.target.value || null)}
            >
              <option value="">Każdy wynik</option>
              {results.map((result) => (
                <option key={result.id} value={result.id}>
                  {result.label}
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
            <button
              className="choice-button"
              disabled={!isFiltered}
              onClick={() => {
                setPlayerId(null);
                setActionFilter(null);
                setResultId(null);
                setOnlyFavorites(false);
              }}
            >
              Wyczyść filtry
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

      <div className="film-actions" ref={listRef}>
        {shown.length === 0 && (
          <p>
            {onlyFavorites && actionFilter === null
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
                  data-event={event.id}
                  className={`film-event ${event.id === chosenId ? (pointedId ? 'pointed' : 'selected') : ''}`}
                  aria-current={event.id === chosenId || undefined}
                  onClick={() => play(event, video)}
                >
                  {content}
                </button>
              ) : (
                <div
                  key={event.id}
                  data-event={event.id}
                  className={`film-event ${event.id === pointedId ? 'pointed' : ''}`}
                >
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
