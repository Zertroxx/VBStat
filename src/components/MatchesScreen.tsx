import { useState } from 'react';
import type { ReactNode } from 'react';
import type { ListConnection } from '../app/useMatchList';
import type { SharingControls } from '../app/useSharing';
import type { MatchEntry, Outcome } from '../database/matchSync';
import { matchTitle } from '../storage/matchFile';
import { hiddenReason } from '../domain/sharing';
import type { HiddenReason } from '../domain/sharing';
import { dateText } from '../utils/eventDisplay';
import type { Competition } from '../types';
import type { Id } from '../utils/ids';
import { describeListedSets, entryStatus, sortEntries } from '../utils/matchListText';
import { describeMoment } from '../utils/matchText';

const CONNECTION_NOTES: Partial<Record<ListConnection, string>> = {
  offline:
    'Nie ma połączenia z bazą, więc widać tylko mecze zapisane w tej przeglądarce. Pozostałe wrócą razem z internetem.',
  failed:
    'Nie udało się pobrać listy z bazy, więc widać tylko mecze zapisane w tej przeglądarce.',
  signedOut:
    'Logowanie wygasło, więc widać tylko mecze zapisane w tej przeglądarce. Zaloguj się ponownie, żeby zobaczyć pozostałe.',
};

const HIDDEN_NOTES: Record<HiddenReason, string> = {
  noLink: 'Niewidoczny: drużyna nie ma linku',
  noDate: 'Niewidoczny: brak daty',
  outOfRange: 'Niewidoczny: poza zakresem linku',
};

interface MatchesScreenProps {
  entries: MatchEntry[];
  connection: ListConnection;
  sharing: SharingControls;
  competitions: Competition[];
  canRemove: boolean; // tylko admin
  canStart: boolean; // jest drużyna, dla której można rozpocząć mecz
  notice: ReactNode;
  warning: ReactNode; // pytanie o szkic, zamiast listy
  onOpen: (id: Id) => Promise<string | null>; // tekst problemu albo null
  onStats: (id: Id) => Promise<string | null>;
  onAdvancedStats: (id: Id) => void;
  onExport: (id: Id) => Promise<string | null>;
  onRemove: (id: Id) => Promise<Outcome>;
  onNew: () => void;
  onRetry: () => void;
  onMenu: () => void;
}

// Wszystkie mecze zalogowanej osoby: otwieranie, statystyki, nowy mecz i usuwanie.
function MatchesScreen({
  entries,
  connection,
  sharing,
  competitions,
  canRemove,
  canStart,
  notice,
  warning,
  onOpen,
  onStats,
  onAdvancedStats,
  onExport,
  onRemove,
  onNew,
  onRetry,
  onMenu,
}: MatchesScreenProps) {
  const [chosenTeamId, setChosenTeamId] = useState<Id | null>(null);
  const [removed, setRemoved] = useState<MatchEntry | null>(null); // pytanie o usunięcie
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);

  const teams = [...new Map(entries.map(({ team }) => [team.id, team])).values()].toSorted(
    (a, b) => a.name.localeCompare(b.name, 'pl')
  );
  // Po usunięciu ostatniego meczu wybranej drużyny wraca pełna lista.
  const teamId = teams.some(({ id }) => id === chosenTeamId) ? chosenTeamId : null;
  const ofTeam = entries.filter(({ team }) => teamId === null || team.id === teamId);
  // Filtr pojawia się, gdy któryś mecz ma rozgrywki. null: wszystkie.
  const [chosenCompetition, setChosenCompetition] = useState<string | null>(null);
  const nameOf = (id: Id) => competitions.find((item) => item.id === id)?.name ?? 'Nieznane rozgrywki';
  const inUse = [...new Set(ofTeam.flatMap(({ competitionId }) => competitionId ?? []))].toSorted(
    (a, b) => nameOf(a).localeCompare(nameOf(b), 'pl')
  );
  const hasCompetitions = inUse.length > 0;
  const groups = [
    { id: null, name: 'Wszystkie rozgrywki' },
    ...inUse.map((id) => ({ id: id as string, name: nameOf(id) })),
    ...(ofTeam.some(({ competitionId }) => !competitionId) ? [{ id: 'none', name: 'Bez rozgrywek' }] : []),
  ];
  const competitionId = groups.some(({ id }) => id === chosenCompetition) ? chosenCompetition : null;
  const shown = sortEntries(
    ofTeam.filter(
      (entry) => competitionId === null || (entry.competitionId ?? 'none') === competitionId
    )
  );
  const note = CONNECTION_NOTES[connection];
  // Czy mecz jest udostępniony. undefined: nie ma go jeszcze w bazie.
  const sharedState = (id: Id) => sharing.sharing?.matches.find((match) => match.id === id);
  const sharedCount = shown.filter(({ id }) => sharedState(id)?.isShared).length;

  function sharingCell(entry: MatchEntry) {
    const state = sharedState(entry.id);
    if (!sharing.sharing || !state) {
      return <small>{sharing.sharing ? 'Po wysłaniu do bazy' : '–'}</small>;
    }
    const link = sharing.sharing.links.find(({ teamId: id }) => id === state.teamId);
    const reason = state.isShared ? hiddenReason(state.date, link) : null;
    const isInProgress = entry.sets.some(({ status }) => status !== 'finished');
    return (
      <label className="match-sharing">
        <input
          type="checkbox"
          checked={state.isShared}
          disabled={isBusy || sharing.isBusy}
          aria-label={`Udostępnij: ${matchTitle(entry)}`}
          onChange={(e) => {
            const isShared = e.target.checked;
            void run(() => sharing.setShared(entry.id, isShared));
          }}
        />
        <span>
          {state.isShared ? 'Udostępniony' : 'Udostępnij'}
          {reason ? (
            <small className="waiting">{HIDDEN_NOTES[reason]}</small>
          ) : (
            state.isShared && isInProgress && <small>Poprawki widoczne po odświeżeniu</small>
          )}
        </span>
      </label>
    );
  }

  async function run(action: () => Promise<string | null>) {
    setIsBusy(true);
    setMessage(null);
    const problem = await action();
    setIsBusy(false);
    if (problem) {
      setMessage({ text: problem, failed: true });
    }
  }

  async function remove(entry: MatchEntry) {
    setIsBusy(true);
    setMessage(null);
    const outcome = await onRemove(entry.id);
    setIsBusy(false);
    if (outcome.kind === 'ok') {
      setRemoved(null);
      setMessage({ text: `Usunięto mecz: ${matchTitle(entry)}.`, failed: false });
    } else {
      setMessage({ text: `Nie usunięto meczu. ${outcome.text}`, failed: true });
    }
  }

  const removal = removed && (
    <section
      className="team-warning match-dialog"
      role="alertdialog"
      aria-label="Usunąć ten mecz na stałe?"
    >
      <h2>Usunąć ten mecz na stałe?</h2>
      <p>
        <strong>
          {matchTitle(removed)}, sety: {removed.sets.length}
        </strong>
      </p>
      {removed.isElsewhere && (
        <p>
          Ten mecz jest otwarty na innym komputerze. Mogą tam być zmiany, których nie ma jeszcze w
          bazie.
        </p>
      )}
      {removed.isPending && (
        <p>W tej przeglądarce są zmiany, które nie trafiły jeszcze do bazy. One też znikną.</p>
      )}
      <p>
        Mecz zniknie z bazy dla wszystkich i nie da się go przywrócić. Drużyna i zawodnicy zostaną.
      </p>
      <div className="team-buttons">
        <button
          className="secondary-button"
          disabled={isBusy}
          onClick={() => void run(() => onExport(removed.id))}
        >
          Zapisz do pliku
        </button>
        <button className="danger-button" disabled={isBusy} onClick={() => void remove(removed)}>
          Usuń mecz na stałe
        </button>
        <button
          className="secondary-button"
          disabled={isBusy}
          onClick={() => {
            setRemoved(null);
            setMessage(null);
          }}
        >
          Nie usuwaj
        </button>
      </div>
    </section>
  );

  const startButton = (
    <button className="primary-button" disabled={!canStart || isBusy} onClick={onNew}>
      Nowy mecz
    </button>
  );

  const list = (
    <>
      {note && (
        <p className="team-note match-list-note" role="status">
          {note}
          {connection !== 'signedOut' && (
            <button className="secondary-button" onClick={onRetry}>
              Spróbuj ponownie
            </button>
          )}
        </p>
      )}
      {connection === 'loading' && (
        <p className="team-hint" role="status">
          Pobieranie meczów…
        </p>
      )}
      {connection === 'ready' && entries.length === 0 && (
        <section className="team-panel first-team">
          <h2>Nie ma jeszcze żadnego meczu</h2>
          <p>
            {canStart
              ? 'Rozpocznij pierwszy, a pojawi się tutaj. Każdy następny dołączy do listy.'
              : 'Mecz rozpoczniesz, gdy będzie drużyna. Dodasz ją na ekranie „Drużyny i zawodnicy”.'}
          </p>
          {startButton}
        </section>
      )}
      {shown.length > 0 && (
        <>
          <div className="match-list-bar">
            {teams.length > 1 && (
              <div className="team-groups" role="group" aria-label="Drużyna">
                {[{ id: null, name: 'Wszystkie drużyny' }, ...teams].map(({ id, name }) => (
                  <button
                    key={id ?? 'all'}
                    className={`choice-button ${id === teamId ? 'selected' : ''}`}
                    aria-pressed={id === teamId}
                    onClick={() => setChosenTeamId(id)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            {hasCompetitions && (
              <div className="team-groups" role="group" aria-label="Rozgrywki">
                {groups.map(({ id, name }) => (
                  <button
                    key={id ?? 'all'}
                    className={`choice-button ${id === competitionId ? 'selected' : ''}`}
                    aria-pressed={id === competitionId}
                    onClick={() => setChosenCompetition(id)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            <span className="team-hint">
              Mecze: {shown.length}
              {sharing.sharing && `, udostępnione: ${sharedCount}`}
            </span>
          </div>
          <div className="team-panel match-list">
            <table className="team-table">
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Mecz</th>
                  {hasCompetitions && <th scope="col">Rozgrywki</th>}
                  <th scope="col">Sety</th>
                  <th scope="col">Dla oglądających</th>
                  <th scope="col">Ostatnia zmiana</th>
                  <th scope="col" aria-label="Działania" />
                </tr>
              </thead>
              <tbody>
                {shown.map((entry) => {
                  const { result, scores } = describeListedSets(entry.sets);
                  const status = entryStatus(entry);
                  const title = matchTitle(entry);
                  return (
                    <tr key={entry.id} className={entry.isCurrent ? 'selected' : ''}>
                      <td className={entry.date ? '' : 'waiting'}>
                        {dateText(entry.date)}
                      </td>
                      <th scope="row">
                        {entry.team.name}
                        {entry.opponent && ` – ${entry.opponent}`}
                        {!entry.opponent && <small>bez przeciwnika</small>}
                        {entry.isCurrent && <small className="current">Bieżący mecz</small>}
                      </th>
                      {hasCompetitions && (
                        <td>{entry.competitionId ? nameOf(entry.competitionId) : '–'}</td>
                      )}
                      <td>
                        {result ? (
                          <>
                            <strong>{result}</strong>
                            <small>{scores}</small>
                          </>
                        ) : (
                          scores
                        )}
                      </td>
                      <td>{sharingCell(entry)}</td>
                      <td>
                        {describeMoment(entry.changedAt)}
                        {status && <small className="waiting">{status}</small>}
                      </td>
                      <td>
                        <div className="match-actions">
                          <button
                            className={entry.isCurrent ? 'primary-button' : 'secondary-button'}
                            disabled={isBusy}
                            aria-label={`Otwórz: ${title}`}
                            onClick={() => void run(() => onOpen(entry.id))}
                          >
                            Otwórz
                          </button>
                          <button
                            className="secondary-button match-stats"
                            disabled={isBusy}
                            aria-label={`Statystyki podstawowe: ${title}`}
                            onClick={() => void run(() => onStats(entry.id))}
                          >
                            Statystyki podstawowe
                          </button>
                          <button
                            className="secondary-button match-stats"
                            disabled={isBusy}
                            aria-label={`Statystyki zaawansowane: ${title}`}
                            onClick={() => onAdvancedStats(entry.id)}
                          >
                            Statystyki zaawansowane
                          </button>
                          {canRemove && connection === 'ready' && (
                            <button
                              className="danger-button"
                              disabled={isBusy}
                              aria-label={`Usuń: ${title}`}
                              onClick={() => {
                                setMessage(null);
                                setRemoved(entry);
                              }}
                            >
                              Usuń
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );

  return (
    <div className="app teams-screen">
      <header className="topbar">
        <button className="secondary-button" onClick={onMenu}>
          Menu
        </button>
        <strong className="app-name">VBStat</strong>
        <h1>Przegląd meczów</h1>
        {entries.length > 0 && !removal && !warning && (
          <div className="topbar-end">{startButton}</div>
        )}
      </header>
      {notice}
      {message && (
        <p
          className={`file-notice ${message.failed ? 'failed' : ''}`}
          role={message.failed ? 'alert' : 'status'}
        >
          {message.text}
          <button className="link-button" onClick={() => setMessage(null)}>
            Zamknij
          </button>
        </p>
      )}
      <main>{warning || removal || list}</main>
    </div>
  );
}

export default MatchesScreen;
