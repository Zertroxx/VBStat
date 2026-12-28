import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { Competitions } from '../app/useCompetitions';
import type { ListConnection } from '../app/useMatchList';
import { useStatMatches } from '../app/useStatMatches';
import type { MatchEntry, MatchSync } from '../database/matchSync';
import { computeAdvancedStats } from '../domain/advancedStats';
import { matchSets, summarizeCompetition } from '../domain/competitionSummary';
import { percent } from '../domain/statFormulas';
import type { Competition, Match, Team } from '../types';
import { dateText, opponentText } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { datedFirst, describeListedSets, sortEntries } from '../utils/matchListText';
import { countPart } from '../utils/backupText';
import CompetitionGame from './CompetitionGame';

interface CompetitionsScreenProps {
  teams: Team[];
  competitions: Competitions;
  entries: MatchEntry[];
  connection: ListConnection;
  match: Match | null; // bieżący
  read: MatchSync['read'];
  isVisible: boolean;
  onStats: (matchIds: Id[]) => void; // statystyki zaawansowane z tych meczów
  onRetry: () => void;
  onMenu: () => void;
}

const NONE = 'none'; // mecze bez rozgrywek
const changedAt = (entry: MatchEntry) => entry.changedAt;

// Ligi i turnieje drużyny: lista, zmiana nazwy, kończenie i podsumowanie.
function CompetitionsScreen({
  teams,
  competitions,
  entries,
  connection,
  match,
  read,
  isVisible,
  onStats,
  onRetry,
  onMenu,
}: CompetitionsScreenProps) {
  const [chosenTeamId, setChosenTeamId] = useState<Id | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [showsFinished, setShowsFinished] = useState(false);
  // Otwarte pole z nazwą: nowych rozgrywek albo zmiana nazwy wybranych.
  const [form, setForm] = useState<{ kind: 'add' | 'rename'; name: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const team =
    teams.find(({ id }) => id === chosenTeamId) ??
    teams.find(({ id }) => id === match?.team.id) ??
    teams.at(0);
  const own = competitions.list.filter((item) => item.teamId === team?.id);
  const running = own.filter(({ isFinished }) => !isFinished);
  const finished = own.filter(({ isFinished }) => isFinished);
  const teamEntries = datedFirst(sortEntries(entries.filter((item) => item.team.id === team?.id)));
  const known = new Set(own.map(({ id }) => id as string));
  const entriesOf = (id: string) =>
    teamEntries.filter(({ competitionId }) =>
      id === NONE ? !competitionId || !known.has(competitionId) : competitionId === id
    );

  const listed: (Competition | null)[] = [
    ...running,
    ...(showsFinished ? finished : []),
    ...(entriesOf(NONE).length > 0 ? [null] : []),
  ];
  const chosen = listed.find((item) => (item?.id ?? NONE) === chosenId);
  const selected = chosen !== undefined ? chosen : (listed.at(0) ?? (own.length ? null : undefined));
  const selectedId = selected === undefined ? null : (selected?.id ?? NONE);
  const shown = selectedId === null ? [] : entriesOf(selectedId);
  const loaded = useStatMatches(read, match, isVisible ? shown : [], changedAt);

  // Ta sama tablica, dopóki nie zmieni się któryś z meczów: od niej zależy liczenie.
  const [ready, setReady] = useState(loaded.matches);
  if (ready.length !== loaded.matches.length || ready.some((item, i) => item !== loaded.matches[i])) {
    setReady(loaded.matches);
  }
  const summary = useMemo(() => summarizeCompetition(ready), [ready]);
  const sideOut = useMemo(() => percent(computeAdvancedStats(ready).sideOut), [ready]);

  if (!isVisible) {
    return null;
  }

  function choose(id: string) {
    setChosenId(id);
    setForm(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const name = form?.name.trim();
    if (!name || !team || isBusy) {
      return;
    }
    setIsBusy(true);
    if (form!.kind === 'add') {
      const added = await competitions.add(team.id, name);
      if (added) {
        choose(added.id);
      }
    } else if (selected && (await competitions.change(selected.id, { name }))) {
      setForm(null);
    }
    setIsBusy(false);
  }

  async function setFinished(competition: Competition, isFinished: boolean) {
    setIsBusy(true);
    if (await competitions.change(competition.id, { isFinished })) {
      setChosenId(competition.id);
      setShowsFinished(showsFinished || isFinished);
    }
    setIsBusy(false);
  }

  const nameTaken =
    form !== null &&
    form.kind === 'rename' &&
    own.some(
      (item) =>
        item.id !== selected?.id &&
        item.name.localeCompare(form.name.trim(), 'pl', { sensitivity: 'accent' }) === 0
    );

  const nameForm = form && (
    <form className="competition-new" onSubmit={(e) => void submit(e)}>
      <input
        aria-label={form.kind === 'add' ? 'Nazwa nowych rozgrywek' : 'Nowa nazwa rozgrywek'}
        value={form.name}
        maxLength={60}
        placeholder="np. Liga AAA 2026/27"
        autoFocus
        onChange={(e) => setForm({ ...form, name: e.target.value })}
      />
      <button
        type="submit"
        className="primary-button"
        disabled={!form.name.trim() || isBusy || nameTaken || !competitions.canAdd}
      >
        {form.kind === 'add' ? 'Dodaj' : 'Zapisz nazwę'}
      </button>
      <button type="button" className="secondary-button" onClick={() => setForm(null)}>
        Anuluj
      </button>
      {nameTaken && <p className="team-hint">Rozgrywki o tej nazwie już są.</p>}
    </form>
  );

  const loading = loaded.waiting > 0;
  const statusOf = (id: Id) => ready.find((item) => item.id === id);

  return (
    <div className="app teams-screen">
      <header className="topbar">
        <button className="secondary-button" onClick={onMenu}>
          Menu
        </button>
        <strong className="app-name">VBStat</strong>
        <h1>Rozgrywki</h1>
      </header>

      {(connection === 'offline' || connection === 'failed' || connection === 'signedOut') && (
        <p className="team-note match-list-note" role="status">
          {connection === 'signedOut'
            ? 'Logowanie wygasło, więc widać tylko mecze zapisane w tej przeglądarce.'
            : 'Nie ma połączenia z bazą, więc widać tylko mecze zapisane w tej przeglądarce.'}
          {connection !== 'signedOut' && (
            <button className="secondary-button" onClick={onRetry}>
              Spróbuj ponownie
            </button>
          )}
        </p>
      )}
      {competitions.problem && (
        <p className="team-warning" role="alert">
          {competitions.problem}
        </p>
      )}
      {teams.length > 1 && (
        <div className="team-groups" role="group" aria-label="Drużyna">
          {teams.map(({ id, name }) => (
            <button
              key={id}
              className={`choice-button ${id === team?.id ? 'selected' : ''}`}
              aria-pressed={id === team?.id}
              onClick={() => {
                setChosenTeamId(id);
                setChosenId(null);
                setForm(null);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {!team ? (
        <p className="team-note">Najpierw dodaj drużynę na ekranie „Drużyny i zawodnicy”.</p>
      ) : connection === 'loading' ? (
        <p className="team-hint" role="status">
          Pobieranie meczów…
        </p>
      ) : (
        <main className="competitions-layout">
          <nav className="team-panel team-list" aria-label="Lista rozgrywek">
            {listed.map((item) => {
              const id = item?.id ?? NONE;
              return (
                <button
                  key={id}
                  className={`team-button ${id === selectedId ? 'selected' : ''}`}
                  aria-pressed={id === selectedId}
                  onClick={() => choose(id)}
                >
                  <strong>{item?.name ?? 'Bez rozgrywek'}</strong>
                  <span>
                    {countPart(entriesOf(id).length, 'matches')}
                    {item?.isFinished && ' · zakończone'}
                  </span>
                </button>
              );
            })}
            {form?.kind === 'add' ? (
              nameForm
            ) : (
              <button
                className="primary-button"
                disabled={!competitions.canAdd}
                onClick={() => setForm({ kind: 'add', name: '' })}
              >
                + Dodaj rozgrywki
              </button>
            )}
            {finished.length > 0 && (
              <button className="link-button" onClick={() => setShowsFinished(!showsFinished)}>
                {showsFinished ? 'Ukryj zakończone' : `Pokaż zakończone (${finished.length})`}
              </button>
            )}
          </nav>

          {selected === undefined ? (
            <p className="team-note">
              {own.length === 0
                ? 'Ta drużyna nie ma jeszcze rozgrywek. Dodaj ligę albo turniej, a potem wybierz je w „Dane meczu”.'
                : 'Nie ma trwających rozgrywek.'}
            </p>
          ) : (
            <section className="competition" aria-label="Podsumowanie rozgrywek">
              <header>
                <h2>{selected?.name ?? 'Bez rozgrywek'}</h2>
                <div>
                  {selected && (
                    <>
                      <button
                        className="secondary-button"
                        disabled={!competitions.canAdd || isBusy}
                        onClick={() => setForm({ kind: 'rename', name: selected.name })}
                      >
                        Zmień nazwę
                      </button>
                      <button
                        className="secondary-button"
                        disabled={!competitions.canAdd || isBusy}
                        onClick={() => void setFinished(selected, !selected.isFinished)}
                      >
                        {selected.isFinished ? 'Wznów rozgrywki' : 'Zakończ rozgrywki'}
                      </button>
                    </>
                  )}
                  <button
                    className="primary-button"
                    disabled={shown.length === 0}
                    onClick={() => onStats(shown.map(({ id }) => id))}
                  >
                    Statystyki zaawansowane z tych meczów
                  </button>
                </div>
              </header>
              {form?.kind === 'rename' && nameForm}
              {shown.length === 0 ? (
                <p className="team-note">
                  Nie ma jeszcze meczów. Przypisz je w „Nowy mecz” albo „Dane meczu”.
                </p>
              ) : (
                <>
                  {loaded.problems.length > 0 && (
                    <p className="team-warning match-list-note" role="alert">
                      <span>
                        Liczby nie obejmują meczów, których nie udało się pobrać:{' '}
                        {loaded.problems.length}. {loaded.problems[0].text}
                      </span>
                      <button className="secondary-button" onClick={loaded.retry}>
                        Spróbuj ponownie
                      </button>
                    </p>
                  )}
                  {loading && (
                    <p className="team-hint" role="status">
                      Pobieranie meczów: {shown.length - loaded.waiting} z {shown.length}…
                    </p>
                  )}
                  {!loading && (
                    <dl className="competition-tiles">
                      <div>
                        <dt>Mecze wygrane : przegrane</dt>
                        <dd>
                          {summary.matches.won}:{summary.matches.lost}
                        </dd>
                        <small>zakończone: {summary.finished}</small>
                      </div>
                      <div>
                        <dt>Sety</dt>
                        <dd>
                          {summary.sets.won}:{summary.sets.lost}
                        </dd>
                        <small>wygrane : przegrane</small>
                      </div>
                      <div>
                        <dt>Małe punkty</dt>
                        <dd>
                          {summary.points.us}:{summary.points.opponent}
                        </dd>
                        <small>
                          różnica {summary.points.us - summary.points.opponent > 0 && '+'}
                          {summary.points.us - summary.points.opponent}
                        </small>
                      </div>
                      <div>
                        <dt>Side-out</dt>
                        <dd>{sideOut === null ? '–' : `${sideOut}%`}</dd>
                        <small>akcje wygrane przy przyjęciu, wszystkie mecze</small>
                      </div>
                    </dl>
                  )}
                  <div className="competition-columns">
                    <div className="team-panel">
                      <h3>Mecze</h3>
                      <table className="team-table">
                        <thead>
                          <tr>
                            <th scope="col">Data</th>
                            <th scope="col">Przeciwnik</th>
                            <th scope="col">Wynik</th>
                            <th scope="col">Sety</th>
                          </tr>
                        </thead>
                        <tbody>
                          {shown.map((entry) => {
                            const full = statusOf(entry.id);
                            const { won, lost } = full ? matchSets(full) : { won: 0, lost: 0 };
                            const outcome = !full
                              ? '…'
                              : !full.isFinished
                                ? 'w toku'
                                : `${won}:${lost} ${won > lost ? 'wygrana' : won < lost ? 'porażka' : 'remis'}`;
                            return (
                              <tr key={entry.id}>
                                <td>{dateText(entry.date)}</td>
                                <th scope="row">
                                  <button
                                    className="link-button"
                                    aria-label={`Statystyki meczu: ${opponentText(entry.opponent)}, ${dateText(entry.date)}`}
                                    onClick={() => onStats([entry.id])}
                                  >
                                    {opponentText(entry.opponent)}
                                  </button>
                                </th>
                                <td
                                  className={
                                    full?.isFinished && won !== lost ? (won > lost ? 'won' : 'lost') : ''
                                  }
                                >
                                  {outcome}
                                </td>
                                <td>{describeListedSets(entry.sets).scores}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {!loading && ready.length > 0 && <CompetitionGame matches={ready} />}
                  </div>
                  <p className="team-hint">
                    Bilans, sety i małe punkty liczą tylko mecze zakończone przyciskiem „Zakończ
                    mecz”. Gra drużyny obejmuje wszystkie mecze z listy.
                  </p>
                </>
              )}
            </section>
          )}
        </main>
      )}
    </div>
  );
}

export default CompetitionsScreen;
