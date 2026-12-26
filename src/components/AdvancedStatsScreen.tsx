import { useState } from 'react';
import type { ListConnection } from '../app/useMatchList';
import { useStatMatches } from '../app/useStatMatches';
import type { MatchEntry, MatchSync } from '../database/matchSync';
import { matchTitle } from '../storage/matchFile';
import type { Match } from '../types';
import { formatDate } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { sortEntries } from '../utils/matchListText';
import { FIRST_VIEW } from '../utils/statView';
import AdvancedStatsView from './AdvancedStatsView';
import StatMatchPicker from './StatMatchPicker';

interface AdvancedStatsScreenProps {
  entries: MatchEntry[]; // bez logowania tylko bieżący mecz
  connection: ListConnection;
  match: Match | null; // bieżący
  read: MatchSync['read'] | null; // null: bez logowania
  startMatchId: Id | null; // otwarto przy tym meczu; null: wszystkie
  isVisible: boolean;
  onRetry: () => void;
  onMenu: () => void;
}

const NOTES: Partial<Record<ListConnection, string>> = {
  offline: 'Nie ma połączenia z bazą, więc widać tylko mecze zapisane w tej przeglądarce.',
  failed: 'Nie udało się pobrać listy z bazy, więc widać tylko mecze zapisane w tej przeglądarce.',
  signedOut: 'Logowanie wygasło, więc widać tylko mecze zapisane w tej przeglądarce.',
};

// Statystyki zaawansowane: wybór drużyny i meczów, pobranie ich i widok.
function AdvancedStatsScreen({
  entries,
  connection,
  match,
  read,
  startMatchId,
  isVisible,
  onRetry,
  onMenu,
}: AdvancedStatsScreenProps) {
  const [chosenTeamId, setChosenTeamId] = useState<Id | null>(null);
  // null: wszystkie mecze drużyny, także te, które dojdą później.
  const [chosenIds, setChosenIds] = useState<Id[] | null>(startMatchId ? [startMatchId] : null);
  const [isPicking, setIsPicking] = useState(false);
  // Tutaj, a nie w widoku, żeby pobieranie meczów i wyjście z ekranu nic nie zmieniły.
  const [viewState, setViewState] = useState(FIRST_VIEW);

  const teams = [...new Map(entries.map(({ team }) => [team.id, team])).values()].toSorted(
    (a, b) => a.name.localeCompare(b.name, 'pl')
  );
  const start = entries.find(({ id }) => id === startMatchId);
  const teamId =
    teams.find(({ id }) => id === chosenTeamId)?.id ??
    start?.team.id ??
    teams.find(({ id }) => id === match?.team.id)?.id ??
    teams.at(0)?.id;

  // Od najnowszych, a mecze bez daty na końcu.
  const sorted = sortEntries(entries.filter(({ team }) => team.id === teamId));
  const teamEntries = [
    ...sorted.filter(({ date }) => date !== null),
    ...sorted.filter(({ date }) => date === null),
  ];
  const picked = teamEntries.filter(({ id }) => chosenIds?.includes(id) ?? true);
  // Gdy wybrane mecze usunięto, wracają wszystkie.
  const shown = picked.length > 0 ? picked : teamEntries;

  const { matches, problems, waiting, retry } = useStatMatches(read, match, isVisible ? shown : []);
  // Ta sama tablica, dopóki nie zmieni się któryś z meczów: od niej zależy liczenie.
  const [ready, setReady] = useState(matches);
  const isSame = ready.length === matches.length && ready.every((item, i) => item === matches[i]);
  if (!isSame && isVisible) {
    setReady(matches);
  }

  if (!isVisible) {
    return null;
  }

  const isAll = shown.length === teamEntries.length;
  const only = shown.length === 1 ? shown[0] : null;
  const pickLabel =
    only && teamEntries.length > 1
      ? `${only.opponent ?? 'Bez przeciwnika'}${only.date ? `, ${formatDate(only.date)}` : ''}`
      : isAll
        ? `wszystkie (${shown.length})`
        : `${shown.length} z ${teamEntries.length}`;
  const note = NOTES[connection];

  return (
    <div className="app teams-screen stats-screen">
      <header className="topbar">
        <button className="secondary-button" onClick={onMenu}>
          Menu
        </button>
        <strong className="app-name">VBStat</strong>
        <h1>Statystyki zaawansowane</h1>
      </header>
      {read && note && (
        <p className="team-note match-list-note" role="status">
          {note}
          {connection !== 'signedOut' && (
            <button className="secondary-button" onClick={onRetry}>
              Spróbuj ponownie
            </button>
          )}
        </p>
      )}
      {read && connection === 'loading' ? (
        <p className="team-hint" role="status">
          Pobieranie listy meczów…
        </p>
      ) : entries.length === 0 ? (
        <p className="team-note">Nie ma jeszcze żadnego meczu.</p>
      ) : (
        <>
          <div className="adv-source">
            {teams.length > 1 ? (
              <label>
                Drużyna
                <select
                  value={teamId}
                  onChange={(e) => {
                    setChosenTeamId(e.target.value as Id);
                    setChosenIds(null);
                    setIsPicking(false);
                  }}
                >
                  {teams.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              read && <strong>{teams[0].name}</strong>
            )}
            {read ? (
              <button
                className="secondary-button"
                aria-expanded={isPicking}
                onClick={() => setIsPicking(!isPicking)}
              >
                Mecze: {pickLabel}
              </button>
            ) : (
              <span>{matchTitle(entries[0])}</span>
            )}
          </div>
          {isPicking && (
            <StatMatchPicker
              entries={teamEntries}
              chosen={shown.map(({ id }) => id)}
              onApply={(ids) => {
                setChosenIds(ids.length === teamEntries.length ? null : ids);
                setIsPicking(false);
              }}
              onCancel={() => setIsPicking(false)}
            />
          )}
          {problems.length > 0 && (
            <p className="team-warning match-list-note" role="alert">
              <span>
                Statystyki nie obejmują meczów, których nie udało się pobrać:{' '}
                {problems.map(({ entry }) => matchTitle(entry)).join('; ')}. {problems[0].text}
              </span>
              <button className="secondary-button" onClick={retry}>
                Spróbuj ponownie
              </button>
            </p>
          )}
          {waiting > 0 ? (
            <p className="team-hint" role="status">
              Pobieranie meczów: {shown.length - waiting} z {shown.length}…
            </p>
          ) : (
            ready.length > 0 && <AdvancedStatsView matches={ready} state={viewState} onChange={setViewState} />
          )}
        </>
      )}
    </div>
  );
}

export default AdvancedStatsScreen;
