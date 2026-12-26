import { useState } from 'react';
import type { ListConnection } from '../app/useMatchList';
import { useStatMatches } from '../app/useStatMatches';
import type { MatchEntry, MatchSync } from '../database/matchSync';
import { matchTitle } from '../storage/matchFile';
import type { Match } from '../types';
import type { Id } from '../utils/ids';
import { chooseEntries, datedFirst, sortEntries } from '../utils/matchListText';
import { FIRST_VIEW } from '../utils/statView';
import ChosenStats from './ChosenStats';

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

const changedAt = (entry: MatchEntry) => entry.changedAt;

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

  const teamEntries = datedFirst(sortEntries(entries.filter(({ team }) => team.id === teamId)));
  const shown = chooseEntries(teamEntries, chosenIds);
  const loaded = useStatMatches(read, match, isVisible ? shown : [], changedAt);

  if (!isVisible) {
    return null;
  }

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
        <ChosenStats
          key={teamId}
          source={
            teams.length > 1 ? (
              <label>
                Drużyna
                <select
                  value={teamId}
                  onChange={(e) => {
                    setChosenTeamId(e.target.value as Id);
                    setChosenIds(null);
                  }}
                >
                  {teams.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            ) : read ? (
              <strong>{teams[0].name}</strong>
            ) : (
              <span>{matchTitle(entries[0])}</span>
            )
          }
          entries={teamEntries}
          shown={shown}
          canPick={read !== null}
          loaded={loaded}
          state={viewState}
          onPick={setChosenIds}
          onRetry={loaded.retry}
          onChange={setViewState}
        />
      )}
    </div>
  );
}

export default AdvancedStatsScreen;
