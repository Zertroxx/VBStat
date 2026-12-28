import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Competitions } from '../app/useCompetitions';
import { DEFAULT_GAME_SYSTEM } from '../data/gameSystems';
import { playersOutside } from '../domain/matchRoster';
import { createMatch } from '../domain/setOperations';
import { teamPlayers } from '../domain/teams';
import type { Match, MatchCompetition, TeamData } from '../types';
import { formatDate } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import { DATE_LIMITS, formatPeriod } from '../utils/teamText';
import CompetitionPicker from './CompetitionPicker';
import GameSystemPicker from './GameSystemPicker';
import OppositeSidePicker from './OppositeSidePicker';

interface NewMatchProps {
  current: Match; // z niego pochodzi wstępnie zaznaczony skład
  data: TeamData;
  competitions: Competitions | null; // null: bez logowania nie ma rozgrywek
  notice: ReactNode;
  question: ReactNode; // pytanie przed zastąpieniem meczu, zamiast formularza
  onStart: (match: Match) => void;
  onCancel: () => void;
  onMenu: () => void;
}

// Nowy mecz: drużyna, data, przeciwnik, rozgrywki i skład z zawodników z dnia meczu.
function NewMatch({ current, data, competitions, notice, question, onStart, onCancel, onMenu }: NewMatchProps) {
  const [chosenTeamId, setChosenTeamId] = useState<Id | null>(null);
  const [date, setDate] = useState('');
  const [opponent, setOpponent] = useState('');
  const [competition, setCompetition] = useState<MatchCompetition | null>(null);
  const [gameSystem, setGameSystem] = useState(DEFAULT_GAME_SYSTEM);
  const [runsRight, setRunsRight] = useState(false);
  // Zmiany użytkownika względem wstępnego zaznaczenia: ID → czy w składzie.
  const [picks, setPicks] = useState<Record<Id, boolean>>({});
  const [showArchived, setShowArchived] = useState(false);

  const teams = data.teams.filter(({ isArchived }) => !isArchived);
  const team =
    teams.find(({ id }) => id === (chosenTeamId ?? current.team.id)) ??
    (chosenTeamId === null ? teams[0] : undefined);

  // Numery zawsze z okresu w dniu nowego meczu, a nie ze starego składu.
  const byNumber = (a: { number: number }, b: { number: number }) => a.number - b.number;
  const available = team && date ? teamPlayers(data, team.id, date).toSorted(byNumber) : [];
  const archived = team && date ? teamPlayers(data, team.id, date, true).toSorted(byNumber) : [];
  const outside = team && date ? playersOutside(data, team.id, date) : [];

  const currentRoster = new Set(
    current.team.id === team?.id
      ? current.players.filter(({ isActive }) => isActive).map(({ id }) => id)
      : []
  );
  const listed = showArchived ? [...available, ...archived] : available;
  const isPicked = (id: Id) => picks[id] ?? currentRoster.has(id);
  // Ukryte osoby nigdy nie trafiają do składu.
  const roster = listed.filter(({ id }) => isPicked(id));

  function start(e: FormEvent) {
    e.preventDefault();
    if (team && date) {
      onStart({
        ...createMatch(
          { id: team.id, name: team.name },
          roster.map((player) => ({ ...player, isActive: true }))
        ),
        date,
        opponent: opponent.trim() || null,
        competition,
        gameSystem,
        ...(runsRight && { oppositeRunsRight: true }),
      });
    }
  }

  return (
    <div className="app teams-screen">
      <header className="topbar">
        <button className="secondary-button" onClick={onMenu}>
          Menu
        </button>
        <strong className="app-name">VBStat</strong>
        <h1>Nowy mecz</h1>
      </header>

      {notice}
      {question}

      <form className="details-layout new-match" hidden={Boolean(question)} onSubmit={start}>
        <section className="team-panel team-form" aria-label="Mecz">
          <h2>1. Mecz</h2>
          <div className="team-field" role="group" aria-label="Drużyna">
            Drużyna
            {teams.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`team-button ${item.id === team?.id ? 'selected' : ''}`}
                aria-pressed={item.id === team?.id}
                onClick={() => {
                  setChosenTeamId(item.id);
                  setPicks({});
                  if (item.id !== team?.id) {
                    setCompetition(null); // rozgrywki należą do drużyny
                  }
                }}
              >
                <strong>{item.name}</strong>
              </button>
            ))}
          </div>
          {data.teams.length > teams.length && (
            <p className="team-hint">Drużynę z archiwum najpierw przywróć na ekranie drużyn.</p>
          )}
          <label className="team-field">
            Data meczu
            <input
              type="date"
              required
              {...DATE_LIMITS}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="team-field">
            Przeciwnik (opcjonalnie)
            <input
              value={opponent}
              maxLength={60}
              placeholder="np. AZS"
              onChange={(e) => setOpponent(e.target.value)}
            />
          </label>
          {competitions && team && (
            <CompetitionPicker
              key={team.id}
              teamId={team.id}
              value={competition}
              competitions={competitions}
              canAddHere
              onChange={setCompetition}
            />
          )}
          <div className="team-field">
            System gry
            <GameSystemPicker value={gameSystem} onChange={setGameSystem} />
          </div>
          <div className="team-field">
            Atakujący przy przyjęciu w P1
            <OppositeSidePicker value={runsRight} onChange={setRunsRight} />
          </div>
          <p className="team-hint">
            Wszystko oprócz drużyny można później poprawić. W pojedynczym secie można wybrać
            inny system i inną stronę atakującego.
          </p>
        </section>

        <section className="team-panel team-form" aria-label="Skład na ten mecz">
          <h2>2. Skład na ten mecz</h2>
          {!date ? (
            <p className="team-hint">Podaj datę meczu, a pojawią się zawodnicy z tego dnia.</p>
          ) : (
            <>
              <p className="team-hint">
                Zawodnicy, którzy byli w drużynie {formatDate(date)}, z numerami z tego dnia.
                {currentRoster.size > 0 && ' Wstępnie zaznaczony jest skład z bieżącego meczu.'}
              </p>
              {listed.length > 0 ? (
                <div className="checkbox-grid">
                  {listed.map((player) => (
                    <label className="roster-checkbox" key={player.id}>
                      <input
                        type="checkbox"
                        checked={isPicked(player.id)}
                        onChange={() => setPicks({ ...picks, [player.id]: !isPicked(player.id) })}
                      />
                      <span className="small-number">#{player.number}</span>
                      <span>{player.name}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="team-note">Tego dnia nikogo nie było w tej drużynie.</p>
              )}
              {archived.length > 0 && (
                <button
                  type="button"
                  className="link-button"
                  onClick={() => setShowArchived(!showArchived)}
                >
                  {showArchived
                    ? 'Ukryj zarchiwizowanych'
                    : `Pokaż zarchiwizowanych (${archived.length})`}
                </button>
              )}
              {outside.length > 0 && (
                <div className="team-note">
                  <strong>Poza drużyną w tym dniu: {outside.length}</strong>
                  <p>
                    {outside
                      .map(
                        ({ player, periods }) =>
                          `${player.name} (${periods.map(formatPeriod).join(', ')})`
                      )
                      .join(', ')}
                    . Okresy zmienisz na ekranie drużyn.
                  </p>
                </div>
              )}
              {roster.length === 0 && (
                <p className="team-hint">Skład może być pusty. Uzupełnisz go w trakcie meczu.</p>
              )}
            </>
          )}
          <div className="team-buttons">
            <button type="submit" className="primary-button" disabled={!team || !date}>
              Rozpocznij mecz (w składzie: {roster.length})
            </button>
            <button type="button" className="secondary-button" onClick={onCancel}>
              Anuluj
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}

export default NewMatch;
