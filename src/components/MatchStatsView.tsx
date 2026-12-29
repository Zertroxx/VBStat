import { Fragment, useState } from 'react';
import type { StatPick } from '../app/useStatPick';
import { actionTypes, attackTypes } from '../data/mockData';
import type { ActionId, AttackTypeId } from '../data/mockData';
import { playerRoles } from '../data/roles';
import { filmSets, findEvents } from '../domain/filmFilter';
import type { FilmFilter } from '../domain/filmFilter';
import { computeStats, countAction } from '../domain/matchStats';
import type { StatLine } from '../domain/matchStats';
import { replaySet } from '../domain/replay';
import { scoringRules, sumScores } from '../domain/scoring';
import type { Match, MatchSet, Score } from '../types';
import { formatActions, formatScore, rotationTitle } from '../utils/eventDisplay';
import { isWatchable } from '../utils/film';
import type { Id } from '../utils/ids';

interface MatchStatsViewProps {
  match: Match;
  isVisible?: boolean;
  viewer?: { hiddenPlayers: Id[] } | null; // strona z linku; null: aplikacja
  pick?: StatPick; // liczby do obejrzenia na filmie; bez tego nic się nie klika
}

// Kolumna tabeli zawodników.
interface Column {
  id: string;
  label: string;
  tone?: 'won' | 'lost'; // punkt nasz lub przeciwnika
  isDifference?: boolean; // liczba ze znakiem, a zero też coś znaczy
  value: (line: StatLine) => number;
  // Które akcje składają się na liczbę. Ratio jest różnicą, więc nie ma listy.
  film?: Pick<FilmFilter, 'action' | 'resultIds' | 'attackType'>;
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
  { id: 'won', label: 'Zdobyte', tone: 'won', value: ({ points }) => points.us, film: { action: 'won', resultIds: [] } },
  { id: 'lost', label: 'Stracone', tone: 'lost', value: ({ points }) => points.opponent, film: { action: 'lost', resultIds: [] } },
  {
    id: 'ratio',
    label: 'Ratio',
    isDifference: true,
    value: ({ points }) => points.us - points.opponent,
  },
  ...actionTypes.flatMap(({ id, label }): Column[] => [
    { id, label, value: (line) => countAction(line, id), film: { action: id, resultIds: [] } },
    ...(id === 'attack'
      ? [
          {
            id: 'attack_points',
            label: 'Ataki punktowe',
            tone: 'won' as const,
            value: (line: StatLine) => line.results.attack.point,
            film: { action: id, resultIds: ['point'] },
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
    {
      id: 'all',
      label: 'Razem',
      value: (line) => countAction(line, actionId),
      film: { action: actionId, resultIds: [] },
    },
    ...action.results.map(({ id, label }): Column => {
      const point = scoringRules[actionId][id];
      return {
        id,
        label,
        tone: point === null ? undefined : point === 'us' ? 'won' : 'lost',
        value: (line) => line.results[actionId][id],
        film: { action: actionId, resultIds: [id] },
      };
    }),
    ...(actionId === 'attack'
      ? attackTypes.map(
          ({ id }): Column => ({
            id,
            label: ATTACK_TYPE_LABELS[id],
            value: (line) => line.attackTypes[id],
            film: { action: actionId, resultIds: [], attackType: id },
          })
        )
      : []),
  ];
}

type CellProps = { value: number } & Pick<Column, 'tone' | 'isDifference'> & {
  // null: liczby nie da się zaznaczyć
  choice?: { name: string; isChosen: boolean; onPick: () => void } | null;
};

function Cell({ value, tone, isDifference, choice = null }: CellProps) {
  if (isDifference) {
    const sign = value > 0 ? '+' : value < 0 ? '−' : '';
    return (
      <td className={value > 0 ? 'won' : value < 0 ? 'lost' : undefined}>
        {sign}
        {Math.abs(value)}
      </td>
    );
  }
  return (
    <td className={value === 0 ? 'none' : tone}>
      {value === 0 ? (
        '–'
      ) : choice ? (
        <button
          className={`stat-pick ${choice.isChosen ? 'chosen' : ''}`}
          aria-pressed={choice.isChosen}
          aria-label={choice.name}
          onClick={choice.onPick}
        >
          {value}
        </button>
      ) : (
        value
      )}
    </td>
  );
}

// Kolumna, po której posortowana jest tabela. null: zwykła kolejność.
type Sorting = { columnId: string; isAscending: boolean } | null;

// Kolejne kliknięcia: od największej, od najmniejszej, zwykła kolejność.
function nextSorting(sorting: Sorting, columnId: string): Sorting {
  if (sorting?.columnId !== columnId) {
    return { columnId, isAscending: false };
  }
  return sorting.isAscending ? null : { columnId, isAscending: true };
}

// Równe liczby zostają w zwykłej kolejności.
function sortRows<T>(rows: T[], sorting: Sorting, value: (row: T, columnId: string) => number): T[] {
  if (!sorting) {
    return rows;
  }
  const { columnId, isAscending } = sorting;
  return rows.toSorted(
    (a, b) => (value(a, columnId) - value(b, columnId)) * (isAscending ? 1 : -1)
  );
}

interface SortHeadProps {
  label: string;
  columnId: string | null; // null: pierwsza kolumna, przywraca zwykłą kolejność
  sorting: Sorting;
  onSort: (sorting: Sorting) => void;
}

function SortHead({ label, columnId, sorting, onSort }: SortHeadProps) {
  const isSorted = columnId !== null && sorting?.columnId === columnId;
  const direction = sorting?.isAscending ? 'ascending' : 'descending';
  return (
    <th scope="col" aria-sort={isSorted ? direction : undefined}>
      <button
        className="sort-button"
        onClick={() => onSort(columnId === null ? null : nextSorting(sorting, columnId))}
      >
        {label}
        {isSorted && <span aria-hidden="true">{sorting!.isAscending ? ' ↑' : ' ↓'}</span>}
      </button>
    </th>
  );
}

// Wynik seta: rzeczywisty, a w trwającym policzony z historii.
function setScore(set: MatchSet): Score {
  return (set.status === 'finished' && set.officialScore) || replaySet(set).score;
}

function correctionText(count: number): string {
  return count === 0 ? '' : ` ${count > 0 ? '+' : '−'} ${Math.abs(count)} korekty ręczne`;
}

// Statystyki jednego meczu: wybór zakresu i elementu oraz tabele. Tylko pokazuje,
// niczego nie zmienia. Używa ich aplikacja i strona dla oglądających.
function MatchStatsView({ match, isVisible = true, viewer = null, pick }: MatchStatsViewProps) {
  const [chosenSetId, setChosenSetId] = useState<Id | null>(null); // null: cały mecz
  const [actionId, setActionId] = useState<ActionId | null>(null); // null: podsumowanie
  const [isByRole, setIsByRole] = useState(false);
  const [sorting, setSorting] = useState<Sorting>(null);
  const [rotationSorting, setRotationSorting] = useState<Sorting>(null);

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
  // Ukryta osoba nie ma numeru i jest za pozostałymi.
  const shownNumber = (id: Id) =>
    viewer?.hiddenPlayers.includes(id) ? undefined : findPlayer(id)?.number;
  const numberOf = (id: Id) => shownNumber(id) ?? 100;
  const byNumber = (a: Id, b: Id) =>
    numberOf(a) - numberOf(b) || nameOf(a).localeCompare(nameOf(b), 'pl');

  const playerRows: Row[] = [...stats.lines.keys()]
    .filter((id) => id !== 'team')
    .toSorted(byNumber)
    .map((id) => ({
      id,
      line: stats.lines.get(id)!,
      number: shownNumber(id),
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
    ...sortRows(isByRole ? roleRows : playerRows, sorting, (row, columnId) =>
      columns.find(({ id }) => id === columnId)!.value(row.line)
    ),
    ...(teamLine ? [{ id: 'team', line: teamLine, name: 'Drużyna', details: [] }] : []),
  ].filter(({ line }) => hasRow(line));

  const { us: ownPoints, opponent: ownErrors } = stats.total.points;
  const shownScore = sets.map(setScore).reduce(sumScores);
  const rotations = stats.rotations.filter(
    ({ rotation, points }) => rotation !== null || points.us + points.opponent > 0
  );
  const rotationTotal = rotations.map(({ points }) => points).reduce(sumScores);
  const rotationRows = sortRows(rotations, rotationSorting, ({ points }, columnId) =>
    columnId === 'won' ? points.us : points.opponent
  );

  // W widoku ról nic się nie klika, bo film nie wybiera akcji po roli.
  const canPick = pick?.canPick === true && !isByRole;
  const chosen = canPick ? pick.chosen : null;
  const found = chosen ? findEvents(filmSets([match]), chosen.filter) : [];
  const withFilm = found.filter(({ event, from }) =>
    from.set.recordings.some((item) => isWatchable(item) && item.id === event.video?.recordingId)
  ).length;

  function choiceOf(column: Column, rowId: string, who: string, value: number) {
    const { film } = column;
    if (!canPick || !film) {
      return null;
    }
    const isChosen = chosen?.rowId === rowId && chosen.columnId === column.id;
    // „Razem” w zakładce elementu to po prostu ten element.
    const title = !action
      ? column.label
      : column.id === 'all'
        ? action.label
        : `${action.label}, ${column.label}`;
    // Punkty drużyny w statystykach nie obejmują błędów i punktów przeciwnika.
    const everyone = film.action === 'won' || film.action === 'lost' ? 'ours' : null;
    const person = rowId === 'total' ? everyone : (rowId as Id | 'team');
    return {
      name: `Zaznacz: ${title}, ${who}, ${value}`,
      isChosen,
      onPick: () =>
        pick.choose(
          isChosen
            ? null
            : {
                rowId,
                columnId: column.id,
                title,
                who,
                filter: { ...film, person, scopeId: chosenSet?.id ?? null },
              }
        ),
    };
  }

  return (
    <>
      <nav className="stats-filters">
        <div role="group" aria-label="Zakres">
          <button
            className={`choice-button ${chosenSet ? '' : 'selected'}`}
            aria-pressed={!chosenSet}
              onClick={() => {
                if (chosenSet) {
                  pick?.choose(null);
                }
                setChosenSetId(null);
              }}
          >
            Cały mecz
          </button>
          {match.sets.map((set) => (
            <button
              key={set.id}
              className={`choice-button ${set === chosenSet ? 'selected' : ''}`}
              aria-pressed={set === chosenSet}
              onClick={() => {
                // Inny zakres to inne liczby, więc zaznaczenie znika.
                if (set !== chosenSet) {
                  pick?.choose(null);
                }
                setChosenSetId(set.id);
              }}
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
              onClick={() => {
                // Inny element ma inne kolumny.
                if (id !== actionId) {
                  setSorting(null);
                  pick?.choose(null);
                }
                setActionId(id);
              }}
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
            {canPick && ' Kliknij liczbę, żeby ją zaznaczyć. Film otworzy dopiero przycisk na dole.'}
            {isByRole &&
              !viewer &&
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
                    <SortHead
                      label={isByRole ? 'Rola' : 'Zawodnik'}
                      columnId={null}
                      sorting={sorting}
                      onSort={setSorting}
                    />
                    {columns.map(({ id, label }) => (
                      <SortHead
                        key={id}
                        label={label}
                        columnId={id}
                        sorting={sorting}
                        onSort={setSorting}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ id, line, number, name, details }) => (
                    <tr key={id}>
                      <th scope="row">
                        {!isByRole && <span className="stats-number">{number !== undefined && `#${number}`}</span>}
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
                        <Cell
                          key={column.id}
                          {...column}
                          value={column.value(line)}
                          choice={choiceOf(
                            column,
                            id,
                            number === undefined ? name : `#${number} ${name}`,
                            column.value(line)
                          )}
                        />
                      ))}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">Razem</th>
                    {columns.map((column) => (
                      <Cell
                        key={column.id}
                        {...column}
                        value={column.value(stats.total)}
                        choice={choiceOf(column, 'total', 'cała drużyna', column.value(stats.total))}
                      />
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
                    {[
                      { columnId: null, label: 'Rotacja' },
                      { columnId: 'won', label: 'Zdobyte' },
                      { columnId: 'lost', label: 'Stracone' },
                    ].map((head) => (
                      <SortHead
                        key={head.label}
                        {...head}
                        sorting={rotationSorting}
                        onSort={setRotationSorting}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rotationRows.map(({ rotation, points }) => (
                    <tr key={rotation}>
                      <th scope="row">{rotationTitle(rotation)}</th>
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

      {chosen && found.length > 0 && (
        <section className="stat-bar" aria-label="Zaznaczona liczba">
          <p role="status">
            <strong>
              {chosen.title}: {chosen.who}
            </strong>
            <span>
              {[
                formatActions(found.length),
                withFilm === 0
                  ? 'żadna nie ma filmu'
                  : withFilm < found.length && `z filmem: ${withFilm}`,
                chosenSet && `set ${chosenSet.number}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </p>
          <button className="secondary-button" onClick={() => pick!.choose(null)}>
            Odznacz
          </button>
          <button className="primary-button" disabled={withFilm === 0} onClick={pick!.film.open}>
            Zobacz akcje
          </button>
        </section>
      )}
    </>
  );
}

export default MatchStatsView;
