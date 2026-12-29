import { Fragment, useMemo, useRef, useState } from 'react';
import { actionTypes, attackTypes } from '../data/mockData';
import { filmSets, inScope, matchesFilter, specialFilters } from '../domain/filmFilter';
import { withLead } from '../domain/recordings';
import type { SettingFilter } from '../domain/settingSpread';
import type { ReceptionFilter } from '../domain/receptions';
import type { ActionFilter, FilmFilter, FilmSet, PersonFilter } from '../domain/filmFilter';
import type { GameEvent, Match } from '../types';
import {
  describeEvent,
  formatActions,
  formatScore,
  formatTime,
  opponentText,
  formatDate,
} from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { playerNames } from '../utils/playerNames';
import { isWatchable } from '../utils/film';
import { receptionTitle, settingTitle } from '../utils/statSections';
import type { VideoController } from '../video/videoController';
import SetChart from './SetChart';
import YouTubePlayer from './YouTubePlayer';
import '../styles/film.css';

const OURS = 'Tylko nasze akcje';

const setTitle = ({ match, set }: FilmSet) =>
  `${match.date ? `${formatDate(match.date).slice(0, 5)} ` : ''}${opponentText(match.opponent)} · set ${set.number}`;

interface FilmViewProps {
  matches: Match[]; // jeden albo kilka tej samej drużyny
  hiddenPlayers: Id[];
  start?: FilmFilter; // z liczby w statystykach; bez tego pierwszy set z nagraniem
}

// Film z listą akcji. Kliknięcie akcji włącza film od tego momentu, a lista
// zostaje w tym samym miejscu.
function FilmView({ matches, hiddenPlayers, start }: FilmViewProps) {
  const sets = useMemo(() => filmSets(matches), [matches]);
  const [scopeId, setScopeId] = useState<Id | null>(
    // null: wszystkie sety
    () =>
      start
        ? start.scopeId
        : (sets.find(({ set }) => set.recordings.some(isWatchable)) ?? sets[0]).set.id
  );
  const [videoId, setVideoId] = useState<string | null>(null); // null: pierwszy film w secie
  const [person, setPerson] = useState<PersonFilter>(start?.person ?? null);
  const [action, setAction] = useState<ActionFilter>(start?.action ?? null);
  const [resultIds, setResultIds] = useState<string[]>(start?.resultIds ?? []);
  // Pochodzi tylko ze statystyk podstawowych. Tak samo można go tylko zdjąć.
  const [attackType, setAttackType] = useState(start?.attackType ?? null);
  // Pochodzi tylko z rozkładu wystaw. Można go zdjąć, ale nie ustawić.
  const [setting, setSetting] = useState<SettingFilter | null>(start?.setting ?? null);
  // Tak samo strefa i rotacja przyjęcia.
  const [reception, setReception] = useState<ReceptionFilter | null>(start?.reception ?? null);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [playedId, setPlayedId] = useState<Id | null>(null);
  // Akcja pokazana z wykresu: podświetlona na liście, ale film jej nie gra.
  const [pointedId, setPointedId] = useState<Id | null>(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false); // tylko na małym ekranie
  const [error, setError] = useState<string | null>(null);
  // Po filmie, a nie po nagraniu: sety często mają ten sam film i wtedy nie trzeba
  // go wczytywać od nowa.
  const attached = useRef<{ videoId: string; controller: VideoController } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Od czego zacząć, gdy na ekranie pojawi się inny film. null: od początku.
  const requested = useRef<{ videoId: string; seconds: number } | null>(null);

  const isMany = matches.length > 1;
  // Każda osoba raz, z danymi z najnowszego meczu.
  const players = [
    ...new Map(
      matches
        .flatMap((match) => match.players)
        .toReversed()
        .map((player) => [player.id, player])
    ).values(),
  ];
  const nameOf = playerNames(players);
  const numberOf = (id: Id | 'team') =>
    id === 'team' || hiddenPlayers.includes(id)
      ? null
      : (players.find((player) => player.id === id)?.number ?? null);
  const label = (id: Id | 'team') => {
    const number = numberOf(id);
    return number === null ? nameOf(id) : `#${number} ${nameOf(id)}`;
  };
  const personLabel = (id: NonNullable<PersonFilter>) => (id === 'ours' ? OURS : label(id));

  // Osoby z zapisaną akcją, według numeru. Ukryte i drużyna na końcu.
  const people = [
    ...new Set(
      sets.flatMap(({ set }) =>
        set.timeline.flatMap((entry) => (entry.kind === 'event' ? [entry.playerId] : []))
      )
    ),
  ].toSorted(
    (a, b) =>
      (numberOf(a) ?? 100) - (numberOf(b) ?? 100) ||
      Number(a === 'team') - Number(b === 'team') ||
      nameOf(a).localeCompare(nameOf(b), 'pl')
  );

  const shown = sets
    .filter((item) => inScope(item, scopeId))
    .flatMap((from) => {
      const rallies = from.replay.rallies.flatMap((rally) => {
        const events = rally.entries.filter(
          (entry): entry is GameEvent =>
            (entry.kind === 'event' || entry.kind === 'opponent') &&
            (!onlyFavorites || entry.isFavorite) &&
            matchesFilter(entry, from, {
              person,
              action,
              resultIds,
              attackType,
              setting,
              reception,
            })
        );
        return events.length > 0 ? [{ rally, events }] : [];
      });
      const recordings = from.set.recordings.filter(isWatchable);
      return rallies.length > 0 ? [{ from, rallies, recordings }] : [];
    });

  const results = actionTypes.find(({ id }) => id === action)?.results ?? [];
  const resultLabel = results
    .filter(({ id }) => resultIds.includes(id))
    .map((item) => item.label)
    .join(' + ');
  const settingLabel =
    setting && settingTitle(setting, setting.playerId === null ? 'każdego' : label(setting.playerId));
  const attackTypeLabel = attackTypes.find(({ id }) => id === attackType)?.label;
  const receptionLabel = reception && receptionTitle(reception);
  // Do „Poprzedniej” i „Następnej”: tylko akcje z listy, które mają film.
  const listed = shown.flatMap(({ rallies, recordings }) =>
    rallies.flatMap(({ events }) => events.map((event) => ({ event, recordings })))
  );
  const isWatched = ({ event: { video }, recordings }: (typeof listed)[number]) =>
    video !== null && recordings.some(({ id }) => id === video.recordingId);
  const playable = listed.filter(isWatched);
  const chosenId = pointedId ?? playedId;
  const position = playable.findIndex(({ event }) => event.id === chosenId);

  // Wykres i film należą do seta wybranej akcji, także gdy filtr już jej nie obejmuje.
  const current =
    sets.find(({ set }) => chosenId !== null && set.timeline.some(({ id }) => id === chosenId)) ??
    sets.find(({ set }) => set.id === scopeId) ??
    shown[0]?.from ??
    sets.find((item) => inScope(item, scopeId))!;
  const { set } = current;
  const recordings = set.recordings.filter(isWatchable);
  const active = recordings.find(({ source }) => source.videoId === videoId) ?? recordings[0];

  // Akcja pokazana z wykresu może nie mieć filmu, więc sąsiadów szukamy na liście.
  function neighbour(by: 1 | -1) {
    const from = listed.findIndex(({ event }) => event.id === chosenId);
    if (from < 0) {
      return by === 1 ? playable[0] : undefined;
    }
    return (by === 1 ? listed.slice(from + 1) : listed.slice(0, from).toReversed()).find(isWatched);
  }
  const previous = neighbour(-1);
  const next = neighbour(1);

  // Kropki: przy włączonym filtrze wszystkie pasujące akcje, bez niego tylko wybrana.
  const isFiltered = person !== null || action !== null || onlyFavorites;
  const inChart = shown.find(({ from }) => from === current)?.rallies ?? [];
  const dots = inChart.flatMap(({ rally, events }) => {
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
    const event = inChart.find(({ rally }) => rally.id === rallyId)?.events[0];
    if (event) {
      setPointedId(event.id);
      reveal(event.id);
    }
  }

  function step(item: (typeof listed)[number] | undefined) {
    if (item) {
      play(item.event, item.recordings);
      reveal(item.event.id);
    }
  }

  const matchName = (id: Id) => {
    const match = matches.find((item) => item.id === id)!;
    return `${match.date ? `${formatDate(match.date).slice(0, 5)} ` : ''}${opponentText(match.opponent)}`;
  };
  const allSets = isMany ? 'Wybrane mecze' : 'Cały mecz';
  const scopeLabel =
    scopeId === null
      ? allSets
      : matches.some(({ id }) => id === scopeId)
        ? matchName(scopeId)
        : isMany
          ? setTitle(sets.find((item) => item.set.id === scopeId)!)
          : null; // przy jednym meczu set jest w tytule wykresu

  const filterNames = [
    scopeLabel,
    person && personLabel(person),
    specialFilters.find(({ id }) => id === action)?.label,
    actionTypes.find(({ id }) => id === action)?.label,
    resultLabel,
    attackTypeLabel,
    settingLabel,
    receptionLabel,
    onlyFavorites && 'Wyróżnione',
  ].filter(Boolean);

  function play(event: GameEvent, from: typeof recordings) {
    const recording = from.find(({ id }) => id === event.video?.recordingId);
    if (!event.video || !recording) {
      return;
    }
    const film = {
      videoId: recording.source.videoId,
      seconds: withLead(event.video.seconds),
    };
    setPlayedId(event.id);
    setPointedId(null);
    setVideoId(film.videoId);
    // Tylko w poziomie na telefonie film mógł zniknąć z ekranu.
    frameRef.current?.scrollIntoView?.({ block: 'nearest' });
    if (attached.current?.videoId === film.videoId) {
      requested.current = null;
      attached.current.controller.playFrom(film.seconds);
    } else {
      requested.current = film;
    }
  }

  function changeScope(nextId: Id | null) {
    requested.current = null;
    setScopeId(nextId);
    setVideoId(null);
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
              key={active.source.videoId}
              recordingId={active.source.videoId}
              videoId={active.source.videoId}
              onAttach={(id, controller) => {
                attached.current = { videoId: id, controller };
                if (requested.current?.videoId === id) {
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

        <SetChart set={set} title={isMany ? setTitle(current) : `Set ${set.number}`} dots={dots} onDot={point} />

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
            <select
              aria-label={isMany ? 'Mecz i set' : 'Set'}
              value={scopeId ?? ''}
              onChange={(e) => changeScope((e.target.value || null) as Id | null)}
            >
              <option value="">{allSets}</option>
              {matches.map((match) => (
                <Fragment key={match.id}>
                  {(isMany || match.id === scopeId) && (
                    <option value={match.id}>{matchName(match.id)}</option>
                  )}
                  {match.sets.map((item) => (
                    <option key={item.id} value={item.id}>
                      {isMany ? `${matchName(match.id)}, set ${item.number}` : `Set ${item.number}`}
                    </option>
                  ))}
                </Fragment>
              ))}
            </select>
            <select
              aria-label="Zawodnik"
              value={person ?? ''}
              onChange={(e) => setPerson((e.target.value || null) as PersonFilter)}
            >
              <option value="">Wszyscy</option>
              <option value="ours">{OURS}</option>
              {people.map((id) => (
                <option key={id} value={id}>
                  {label(id)}
                </option>
              ))}
            </select>
            <select
              aria-label="Rodzaj akcji"
              value={action ?? ''}
              onChange={(e) => {
                setAction((e.target.value || null) as ActionFilter);
                setResultIds([]);
                setAttackType(null);
                setSetting(null);
                setReception(null);
              }}
            >
              <option value="">Każdy rodzaj akcji</option>
              {actionTypes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
              {specialFilters.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Wynik akcji"
              value={resultIds.join(',')}
              disabled={results.length === 0}
              onChange={(e) => setResultIds(e.target.value ? e.target.value.split(',') : [])}
            >
              <option value="">Każdy wynik</option>
              {/* Kilka wyników naraz pochodzi tylko ze statystyk, np. przyjęcia pozytywne. */}
              {resultIds.length > 1 && <option value={resultIds.join(',')}>{resultLabel}</option>}
              {results.map((result) => (
                <option key={result.id} value={result.id}>
                  {result.label}
                </option>
              ))}
            </select>
            {attackTypeLabel && (
              <button
                className="choice-button selected film-setting"
                aria-label={`Usuń filtr: ${attackTypeLabel}`}
                onClick={() => setAttackType(null)}
              >
                {attackTypeLabel} <span aria-hidden="true">✕</span>
              </button>
            )}
            {settingLabel && (
              <button
                className="choice-button selected film-setting"
                aria-label={`Usuń filtr: ${settingLabel}`}
                onClick={() => setSetting(null)}
              >
                {settingLabel} <span aria-hidden="true">✕</span>
              </button>
            )}
            {receptionLabel && (
              <button
                className="choice-button selected film-setting"
                aria-label={`Usuń filtr: ${receptionLabel}`}
                onClick={() => setReception(null)}
              >
                {receptionLabel} <span aria-hidden="true">✕</span>
              </button>
            )}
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
                setPerson(null);
                setAction(null);
                setResultIds([]);
                setAttackType(null);
                setSetting(null);
                setReception(null);
                setOnlyFavorites(false);
              }}
            >
              Wyczyść filtry
            </button>
          </div>
          {recordings.length > 1 && (
            <div role="group" aria-label="Nagranie">
              {recordings.map(({ id, source }, index) => (
                <button
                  key={id}
                  className={`choice-button ${id === active.id ? 'selected' : ''}`}
                  aria-pressed={id === active.id}
                  onClick={() => {
                    requested.current = null;
                    setVideoId(source.videoId);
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
            {onlyFavorites && action === null
              ? 'Nie ma tu wyróżnionych akcji. Oznacza je gwiazdką osoba, która prowadzi statystyki.'
              : 'Nie ma tu takich akcji.'}
          </p>
        )}
        {shown.map(({ from, rallies, recordings: films }) => (
          <Fragment key={from.set.id}>
            {(scopeId === null || scopeId === from.match.id) && (
              <h2>
                <span>{isMany ? setTitle(from) : `Set ${from.set.number}`}</span>
                <span>{formatActions(rallies.reduce((sum, { events }) => sum + events.length, 0))}</span>
              </h2>
            )}
        {rallies.map(({ rally, events }) => (
          <section key={rally.id} aria-label={`Akcja ${rally.number}`}>
            <h3>
              <span>{rally.number === 0 ? 'Przed pierwszą akcją' : `Akcja ${rally.number}`}</span>
              <span>{formatScore(rally.scoreAfter)}</span>
            </h3>
            {events.map((event) => {
              const { video } = event;
              const index = films.findIndex(({ id }) => id === video?.recordingId);
              const text = describeEvent(event, nameOf, from.replay.contexts.get(event.id)?.attackType);
              const content = (
                <>
                  <span className="film-time">
                    {video ? formatTime(video.seconds) : '–'}
                    {index >= 0 && films.length > 1 && <small>film {index + 1}</small>}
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
                  onClick={() => play(event, films)}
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
          </Fragment>
        ))}
      </div>
    </div>
  );
}

export default FilmView;
