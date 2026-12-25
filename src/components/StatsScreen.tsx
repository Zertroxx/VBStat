import { Fragment, useState } from 'react';
import { actionTypes, attackTypes } from '../data/mockData';
import type { ActionId, AttackTypeId } from '../data/mockData';
import { playerRoles } from '../data/roles';
import { computeStats, countAction } from '../domain/matchStats';
import type { StatLine } from '../domain/matchStats';
import { replaySet } from '../domain/replay';
import { scoringRules, sumScores } from '../domain/scoring';
import type { Match, MatchSet, Score } from '../types';
import { formatDate, formatScore } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';

interface StatsScreenProps {
  match: Match;
  isVisible: boolean;
  onMenu: () => void;
}

// Kolumna tabeli zawodników.
interface Column {
  id: string;
  label: string;
  tone?: 'won' | 'lost'; // punkt nasz lub przeciwnika
  isDifference?: boolean; // liczba ze znakiem, a zero też coś znaczy
  value: (line: StatLine) => number;
}

// Wiersz tabeli: zawodnik z rolami albo rola z zawodnikami.
interface Row {
  id: string;
  line: StatLine;
  number?: number;
  name: string;
  details: string[]; // mniejszą czcionką pod nazwą
}

const SUMMARY: Column[] = [
  { id: 'won', label: 'Zdobyte', tone: 'won', value: ({ points }) => points.us },
  { id: 'lost', label: 'Stracone', tone: 'lost', value: ({ points }) => points.opponent },
  {
    id: 'ratio',
    label: 'Ratio',
    isDifference: true,
    value: ({ points }) => points.us - points.opponent,
  },
  ...actionTypes.flatMap(({ id, label }): Column[] => [
    { id, label, value: (line) => countAction(line, id) },
    ...(id === 'attack'
      ? [
          {
            id: 'attack_points',
            label: 'Ataki punktowe',
            tone: 'won' as const,
            value: (line: StatLine) => line.results.attack.point,
          },
        ]
      : []),
  ]),
];

// Skrócone, bo stoją w tabeli ataku.
const ATTACK_TYPE_LABELS: Record<AttackTypeId, string> = {
  after_set: 'Po wystawie',
  situational: 'Sytuacyjny',
};

// Kolumny jednego elementu powstają z katalogu, więc nowy wynik pojawi się sam.
function actionColumns(actionId: ActionId): Column[] {
  const action = actionTypes.find(({ id }) => id === actionId)!;
  return [
    { id: 'all', label: 'Razem', value: (line) => countAction(line, actionId) },
    ...action.results.map(({ id, label }): Column => {
      const point = scoringRules[actionId][id];
      return {
        id,
        label,
        tone: point === null ? undefined : point === 'us' ? 'won' : 'lost',
        value: (line) => line.results[actionId][id],
      };
    }),
    ...(actionId === 'attack'
      ? attackTypes.map(
          ({ id }): Column => ({
            id,
            label: ATTACK_TYPE_LABELS[id],
            value: (line) => line.attackTypes[id],
          })
        )
      : []),
  ];
}

type CellProps = { value: number } & Pick<Column, 'tone' | 'isDifference'>;

function Cell({ value, tone, isDifference }: CellProps) {
  if (isDifference) {
    const sign = value > 0 ? '+' : value < 0 ? '−' : '';
    return (
      <td className={value > 0 ? 'won' : value < 0 ? 'lost' : undefined}>
        {sign}
        {Math.abs(value)}
      </td>
    );
  }
  return <td className={value === 0 ? 'none' : tone}>{value === 0 ? '–' : value}</td>;
}

// Wynik seta: rzeczywisty, a w trwającym policzony z historii.
function setScore(set: MatchSet): Score {
  return (set.status === 'finished' && set.officialScore) || replaySet(set).score;
}

function correctionText(count: number): string {
  return count === 0 ? '' : ` ${count > 0 ? '+' : '−'} ${Math.abs(count)} korekty ręczne`;
}

// Podgląd statystyk bieżącego meczu. Tylko pokazuje, niczego nie zmienia.
function StatsScreen({ match, isVisible, onMenu }: StatsScreenProps) {
  const [chosenSetId, setChosenSetId] = useState<Id | null>(null); // null: cały mecz
  const [actionId, setActionId] = useState<ActionId | null>(null); // null: podsumowanie
  const [isByRole, setIsByRole] = useState(false);

  // Ukryty ekran pamięta wybór, ale nie liczy.
  if (!isVisible) {
    return null;
  }

  const chosenSet = match.sets.find(({ id }) => id === chosenSetId);
  const sets = chosenSet ? [chosenSet] : match.sets;
  const stats = computeStats(sets);
  const action = actionTypes.find(({ id }) => id === actionId);
  const columns = action ? actionColumns(action.id) : SUMMARY;
  const scope = chosenSet ? `set ${chosenSet.number}` : 'cały mecz';

  const hasRow = (line: StatLine) => !action || countAction(line, action.id) > 0;
  const findPlayer = (id: Id) => match.players.find((item) => item.id === id);
  const nameOf = (id: Id) => findPlayer(id)?.name ?? 'Nieznany zawodnik';
  const numberOf = (id: Id) => findPlayer(id)?.number ?? 100;
  const byNumber = (a: Id, b: Id) =>
    numberOf(a) - numberOf(b) || nameOf(a).localeCompare(nameOf(b), 'pl');

  const playerRows: Row[] = [...stats.lines.keys()]
    .filter((id) => id !== 'team')
    .toSorted(byNumber)
    .map((id) => ({
      id,
      line: stats.lines.get(id)!,
      number: findPlayer(id)?.number,
      name: nameOf(id),
      details: playerRoles
        .filter((role) => stats.roles.get(role.id)?.people.has(id))
        .map(({ label }) => label),
    }));

  const roleRows: Row[] = [...playerRoles, { id: 'none' as const, label: 'Bez roli' }].flatMap(
    ({ id, label }) => {
      const role = stats.roles.get(id);
      return role
        ? {
            id,
            line: role.line,
            name: label,
            details: [...role.people]
              .filter(([, line]) => hasRow(line))
              .map(([playerId]) => playerId)
              .toSorted(byNumber)
              .map(nameOf),
          }
        : [];
    }
  );

  // Zdarzenia przypisane drużynie są zawsze na końcu.
  const teamLine = stats.lines.get('team');
  const rows = [
    ...(isByRole ? roleRows : playerRows),
    ...(teamLine ? [{ id: 'team', line: teamLine, name: 'Drużyna', details: [] }] : []),
  ].filter(({ line }) => hasRow(line));

  const { us: ownPoints, opponent: ownErrors } = stats.total.points;
  const shownScore = sets.map(setScore).reduce(sumScores);
  const rotations = stats.rotations.filter(
    ({ rotation, points }) => rotation !== null || points.us + points.opponent > 0
  );
  const rotationTotal = rotations.map(({ points }) => points).reduce(sumScores);
  const { team, opponent, date } = match;

  return (
    <div className="app teams-screen stats-screen">
      <header className="topbar">
        <button className="secondary-button" onClick={onMenu}>
          Menu
        </button>
        <strong className="app-name">VBStat</strong>
        <h1>Statystyki meczu</h1>
        <div className="match-info">
          <strong>{opponent ? `${team.name} – ${opponent}` : team.name}</strong>
          <span>{date ? formatDate(date) : 'Data nieuzupełniona'}</span>
        </div>
      </header>

      <nav className="stats-filters">
        <div role="group" aria-label="Zakres">
          <button
            className={`choice-button ${chosenSet ? '' : 'selected'}`}
            aria-pressed={!chosenSet}
            onClick={() => setChosenSetId(null)}
          >
            Cały mecz
          </button>
          {match.sets.map((set) => (
            <button
              key={set.id}
              className={`choice-button ${set === chosenSet ? 'selected' : ''}`}
              aria-pressed={set === chosenSet}
              onClick={() => setChosenSetId(set.id)}
            >
              Set {set.number} · {formatScore(setScore(set))}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Element">
          {[{ id: null, label: 'Podsumowanie' }, ...actionTypes].map(({ id, label }) => (
            <button
              key={label}
              className={`choice-button ${id === actionId ? 'selected' : ''}`}
              aria-pressed={id === actionId}
              onClick={() => setActionId(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>

      <main className={`stats-layout ${action ? '' : 'summary'}`}>
        <section className="team-panel" aria-label="Zawodnicy">
          <div className="stats-heading">
            <h2>
              {action ? action.label : 'Podsumowanie'}, {scope}
            </h2>
            <div role="group" aria-label="Wiersze tabeli">
              <button
                className={`choice-button ${isByRole ? '' : 'selected'}`}
                aria-pressed={!isByRole}
                onClick={() => setIsByRole(false)}
              >
                Zawodnicy
              </button>
              <button
                className={`choice-button ${isByRole ? 'selected' : ''}`}
                aria-pressed={isByRole}
                onClick={() => setIsByRole(true)}
              >
                Role
              </button>
            </div>
          </div>
          <p className="team-hint">
            {action
              ? 'Ile razy zapisano każdy wynik. Bez osób, które nie mają takiego zdarzenia.'
              : 'Punkty oraz liczba zapisanych zdarzeń w każdym elemencie.'}
            {isByRole &&
              stats.roles.has('none') &&
              ' Role uzupełnisz przy zakończeniu seta albo przyciskiem „Role w secie”.'}
          </p>
          {rows.length === 0 ? (
            <p className="team-note">Nie ma jeszcze takich zdarzeń.</p>
          ) : (
            <div className="stats-scroll">
              <table className="stats-table">
                <thead>
                  <tr>
                    <th scope="col">{isByRole ? 'Rola' : 'Zawodnik'}</th>
                    {columns.map(({ id, label }) => (
                      <th scope="col" key={id}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ id, line, number, name, details }) => (
                    <tr key={id}>
                      <th scope="row">
                        {!isByRole && <span className="stats-number">{number}</span>}
                        <span className="stats-name">
                          {name}
                          {details.length > 0 && (
                            <small>
                              {details.map((text, index) => (
                                <Fragment key={`${index}:${text}`}>
                                  {index > 0 && ' '}
                                  <span>
                                    {text}
                                    {index < details.length - 1 && ','}
                                  </span>
                                </Fragment>
                              ))}
                            </small>
                          )}
                        </span>
                      </th>
                      {columns.map((column) => (
                        <Cell key={column.id} {...column} value={column.value(line)} />
                      ))}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">Razem</th>
                    {columns.map((column) => (
                      <Cell key={column.id} {...column} value={column.value(stats.total)} />
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        {!action && (
          <div className="stats-side">
            <section className="team-panel" aria-label="Punkty w rotacjach">
              <h2>Punkty w rotacjach</h2>
              <table className="stats-table">
                <thead>
                  <tr>
                    <th scope="col">Rotacja</th>
                    <th scope="col">Zdobyte</th>
                    <th scope="col">Stracone</th>
                  </tr>
                </thead>
                <tbody>
                  {rotations.map(({ rotation, points }) => (
                    <tr key={rotation}>
                      <th scope="row">{rotation === null ? 'Nieznana' : `P${rotation}`}</th>
                      <Cell value={points.us} tone="won" />
                      <Cell value={points.opponent} tone="lost" />
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">Razem</th>
                    <Cell value={rotationTotal.us} tone="won" />
                    <Cell value={rotationTotal.opponent} tone="lost" />
                  </tr>
                </tfoot>
              </table>
            </section>

            <section className="team-panel stats-sources" aria-label="Skąd się wziął wynik">
              <h2>Skąd się wziął wynik</h2>
              <p>
                <strong className="won">{stats.score.us} zdobyte</strong> = {ownPoints} nasze akcje
                + {stats.opponent.us} błędy przeciwnika
                {correctionText(stats.corrections.us)}
              </p>
              <p>
                <strong className="lost">{stats.score.opponent} stracone</strong> = {ownErrors}{' '}
                nasze błędy i bloki + {stats.opponent.opponent} punkty przeciwnika
                {correctionText(stats.corrections.opponent)}
              </p>
              {formatScore(shownScore) !== formatScore(stats.score) && (
                <p className="team-hint">
                  Według wpisanych wyników setów: {formatScore(shownScore)}. Różnica oznacza, że
                  w historii czegoś brakuje albo coś zapisano podwójnie.
                </p>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

export default StatsScreen;
