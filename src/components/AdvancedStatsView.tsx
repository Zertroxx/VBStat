import { useMemo } from 'react';
import { actionTypes } from '../data/mockData';
import { playerRoles, roleLabel } from '../data/roles';
import type { PlayerRole } from '../data/roles';
import { computeAdvancedStats } from '../domain/advancedStats';
import type { AdvancedLine, AdvancedStats, AttackPhase } from '../domain/advancedStats';
import { actionPoints, allAttacks, attackKill } from '../domain/statFormulas';
import type { StatMode } from '../domain/statFormulas';
import type { Match } from '../types';
import { formatDate } from '../utils/eventDisplay';
import type { Id } from '../utils/ids';
import {
  attackPhases,
  metricOrder,
  sections,
  showAttackEfficiency,
  showMetric,
  showNumber,
  showRatio,
  statModes,
  teamRatios,
} from '../utils/statSections';
import type { Metric, Section, Shown } from '../utils/statSections';
import type { StatView, StatViewState } from '../utils/statView';
import AttackMap from './AttackMap';

const VIEWS: { id: StatView; label: string }[] = [
  { id: 'player', label: 'Zawodnik' },
  { id: 'compare', label: 'Porównanie' },
  { id: 'team', label: 'Drużyna' },
];

const NO_NUMBER = 100;

interface PlayerInfo {
  id: Id;
  number: number;
  name: string;
}

// Nazwa i numer z najnowszego meczu, w którym zawodnik był w składzie. Ukryci dla
// oglądających nie mają numeru i są na końcu.
function findPlayers(matches: Match[], stats: AdvancedStats, hidden: Id[]): PlayerInfo[] {
  const known = new Map<Id, PlayerInfo>();
  for (const { players } of matches) {
    for (const { id, number, name } of players) {
      if (!known.has(id)) {
        known.set(id, { id, number: hidden.includes(id) ? NO_NUMBER : number, name });
      }
    }
  }
  return [...stats.players.keys()]
    .map((id) => known.get(id) ?? { id, number: NO_NUMBER, name: 'Nieznany zawodnik' })
    .toSorted((a, b) => a.number - b.number || a.name.localeCompare(b.name, 'pl'));
}

const playerTitle = ({ number, name }: PlayerInfo) => (number === NO_NUMBER ? name : `${number} ${name}`);

function Choices<T extends string>({
  label,
  options,
  value,
  onChoose,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChoose: (id: T) => void;
}) {
  return (
    <div className="adv-choices" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          className={`choice-button ${option.id === value ? 'selected' : ''}`}
          aria-pressed={option.id === value}
          onClick={() => onChoose(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ValueCell({ text, detail, tone }: Shown) {
  return (
    <td className={tone}>
      {text}
      {detail && <small>{detail}</small>}
    </td>
  );
}

function Tiles({ items }: { items: (Shown & { label: string })[] }) {
  return (
    <dl className="adv-tiles">
      {items.map(({ label, text, detail, tone }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <strong className={tone}>{text}</strong>
            <small>{detail}</small>
          </dd>
        </div>
      ))}
    </dl>
  );
}

// „Jak to liczymy”: wzory pokazywanej sekcji.
function Legend({
  section,
  view,
  mode,
  isOpen,
  onToggle,
}: {
  section: Section;
  view: StatView;
  mode: StatMode;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const rules = [...(view === 'team' ? (section.teamRules ?? []) : []), ...section.rules];
  return (
    <aside className="team-panel adv-legend" aria-label="Jak to liczymy">
      <div>
        <h2>Jak to liczymy: {section.label}</h2>
        <button className="link-button" aria-expanded={isOpen} onClick={onToggle}>
          {isOpen ? 'Ukryj' : 'Pokaż'}
        </button>
      </div>
      {isOpen && (
        <>
          <dl>
            {rules.map(({ name, text }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <p>
            Procenty liczymy zawsze ze wszystkich prób.{' '}
            {statModes.find(({ id }) => id === mode)!.rule}
          </p>
        </>
      )}
    </aside>
  );
}

function AttackPhases({
  line,
  mode,
  chosen,
  onChoose,
}: {
  line: AdvancedLine;
  mode: StatMode;
  chosen: AttackPhase | null;
  onChoose: (phase: AttackPhase | null) => void;
}) {
  const rows = [
    { id: null, label: 'Wszystkie ataki', count: allAttacks(line) },
    ...attackPhases
      .map(({ id, label }) => ({ id, label, count: line.attacks[id] }))
      .filter(({ id, count }) => id !== 'unknown' || count.attempts > 0),
  ];
  return (
    <section className="team-panel" aria-label="Atak po przyjęciu">
      <h2>Atak po przyjęciu</h2>
      <p className="team-hint">Kliknij wiersz, żeby zobaczyć te ataki na boisku.</p>
      <div className="stats-scroll">
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">Kiedy</th>
              <th scope="col">Próby</th>
              <th scope="col">Punkty</th>
              <th scope="col">Skut.</th>
              <th scope="col">Efekt.</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, label, count }) => (
              <tr key={id} className={id === chosen ? 'selected' : ''}>
                <th scope="row">
                  <button aria-pressed={id === chosen} onClick={() => onChoose(id)}>
                    {label}
                  </button>
                </th>
                <td>{showNumber(count.attempts, mode, line)}</td>
                <td className={count.points > 0 ? 'won' : undefined}>
                  {showNumber(count.points, mode, line)}
                </td>
                <ValueCell {...showRatio(attackKill(count))} />
                <ValueCell {...showAttackEfficiency(count)} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PointSources({ line, mode }: { line: AdvancedLine; mode: StatMode }) {
  return (
    <section className="team-panel" aria-label="Skąd punkty">
      <h2>Skąd punkty</h2>
      <div className="stats-scroll">
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">Element</th>
              <th scope="col">Zdobyte</th>
              <th scope="col">Stracone</th>
            </tr>
          </thead>
          <tbody>
            {actionTypes.map(({ id, label }) => {
              const { us, opponent } = actionPoints(line, id);
              return (
                <tr key={id}>
                  <th scope="row">{label}</th>
                  <td className={us > 0 ? 'won' : 'none'}>
                    {us > 0 ? showNumber(us, mode, line) : '–'}
                  </td>
                  <td className={opponent > 0 ? 'lost' : 'none'}>
                    {opponent > 0 ? showNumber(opponent, mode, line) : '–'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RotationRatios({ stats }: { stats: AdvancedStats }) {
  const { us, opponent } = stats.corrections;
  const omitted = [
    ['akcje bez punktu', stats.ralliesWithoutPoint],
    ['akcje bez znanej zagrywki', stats.ralliesWithoutServer],
    ['kolejne punkty w tej samej akcji', stats.extraPoints],
    ['ręczne korekty wyniku', Math.abs(us) + Math.abs(opponent)],
  ].filter(([, count]) => count !== 0);
  return (
    <section className="team-panel" aria-label="Rotacje">
      <h2>Side-out i własna zagrywka w rotacjach</h2>
      <p className="team-hint">
        P1 oznacza rozgrywającego w strefie 1.
        {omitted.length > 0 &&
          ` Poza tymi procentami: ${omitted.map(([label, count]) => `${label}: ${count}`).join(', ')}.`}
      </p>
      <div className="stats-scroll">
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">Rotacja</th>
              <th scope="col">Side-out</th>
              <th scope="col">Własna zagrywka</th>
            </tr>
          </thead>
          <tbody>
            {stats.rotations.map(({ rotation, sideOut, ownServe }) => (
              <tr key={rotation}>
                <th scope="row">{rotation === null ? 'Nieznana' : `P${rotation}`}</th>
                <ValueCell {...showRatio(sideOut)} />
                <ValueCell {...showRatio(ownServe)} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MetricHeads({ metrics }: { metrics: Metric[] }) {
  return metrics.map(({ id, label }) => (
    <th scope="col" key={id}>
      {label}
    </th>
  ));
}

interface AdvancedStatsViewProps {
  matches: Match[]; // od najnowszego
  state: StatViewState;
  hiddenPlayers?: Id[];
  onChange: (state: StatViewState) => void;
}

// Statystyki zaawansowane z podanych meczów jednej drużyny. Tylko pokazuje.
function AdvancedStatsView({ matches, state, hiddenPlayers = [], onChange }: AdvancedStatsViewProps) {
  const { view, sectionId, mode, playerId, role, sorting, isLegendOpen } = state;
  const change = (changes: Partial<StatViewState>) => onChange({ ...state, ...changes });

  const stats = useMemo(() => computeAdvancedStats(matches), [matches]);
  const byMatch = useMemo(
    () => matches.map((match) => ({ match, stats: computeAdvancedStats([match]) })),
    [matches]
  );

  const section = sections.find(({ id }) => id === sectionId)!;
  const { metrics } = section;
  const players = findPlayers(matches, stats, hiddenPlayers);
  const playerIndex = Math.max(
    0,
    players.findIndex(({ id }) => id === playerId)
  );
  const player = players.at(playerIndex);

  if (!player) {
    return <p className="team-note">W wybranych meczach nie ma jeszcze żadnych akcji.</p>;
  }

  const line = view === 'team' ? stats.team : stats.players.get(player.id)!;
  const step = (by: number) =>
    change({ playerId: players.at((playerIndex + by) % players.length)!.id });

  function sortBy(metricId: string) {
    const isAscending = sorting?.metricId === metricId && !sorting.isAscending;
    change({ sorting: { metricId, isAscending } });
  }

  const sortMetric = metrics.find(({ id }) => id === sorting?.metricId);
  const rows = players
    .map((info) => ({ info, line: stats.players.get(info.id)! }))
    .filter((row) => role === null || row.line.roles.includes(role));
  if (sortMetric) {
    rows.sort((a, b) => {
      const [first, second] = [a, b].map((row) => metricOrder(sortMetric, row.line, mode));
      if (first === null || second === null) {
        return Number(first === null) - Number(second === null);
      }
      return sorting!.isAscending ? first - second : second - first;
    });
  }

  const details = (
    <>
      <section className="team-panel" aria-label="Wskaźniki">
        <div className="adv-heading">
          <h2>{view === 'team' ? 'Cała drużyna' : playerTitle(player)}</h2>
          <span>
            {[
              ...(view === 'team' ? [] : stats.players.get(player.id)!.roles.map(roleLabel)),
              `mecze: ${line.matches}, sety: ${line.sets}`,
            ].join(' · ')}
          </span>
          {view === 'player' && (
            <div>
              <button
                className="choice-button"
                aria-label="Poprzedni zawodnik"
                onClick={() => step(-1)}
              >
                ‹
              </button>
              <select
                aria-label="Zawodnik"
                value={player.id}
                onChange={(e) => change({ playerId: e.target.value as Id })}
              >
                {players.map((item) => (
                  <option key={item.id} value={item.id}>
                    {playerTitle(item)}
                  </option>
                ))}
              </select>
              <button
                className="choice-button"
                aria-label="Następny zawodnik"
                onClick={() => step(1)}
              >
                ›
              </button>
            </div>
          )}
        </div>
        <Tiles
          items={[
            ...(view === 'team'
              ? teamRatios(sectionId, stats).map(({ label, ratio }) => ({ label, ...showRatio(ratio) }))
              : []),
            ...metrics.map((metric) => ({ label: metric.label, ...showMetric(metric, line, mode) })),
          ]}
        />
      </section>
      {sectionId === 'attack' && (
        <div className="adv-attack">
          <AttackPhases
            line={line}
            mode={mode}
            chosen={state.attackPhase}
            onChoose={(phase) => change({ attackPhase: phase })}
          />
          <AttackMap line={line} state={state} onChange={change} />
        </div>
      )}
      {sectionId === 'summary' && <PointSources line={line} mode={mode} />}
      {sectionId === 'summary' && view === 'team' && <RotationRatios stats={stats} />}
      <section className="team-panel" aria-label="Mecz po meczu">
        <h2>Mecz po meczu</h2>
        <div className="stats-scroll">
          <table className="stats-table">
            <thead>
              <tr>
                <th scope="col">Mecz</th>
                <MetricHeads metrics={metrics} />
              </tr>
            </thead>
            <tbody>
              {byMatch.map(({ match, stats: matchStats }) => {
                const matchLine =
                  view === 'team' ? matchStats.team : matchStats.players.get(player.id);
                return (
                  <tr key={match.id}>
                    <th scope="row">
                      {match.opponent ?? 'Bez przeciwnika'}
                      <small>{match.date ? formatDate(match.date) : 'bez daty'}</small>
                    </th>
                    {matchLine && matchLine.sets > 0 ? (
                      metrics.map((metric) => (
                        <ValueCell key={metric.id} {...showMetric(metric, matchLine, mode)} />
                      ))
                    ) : (
                      <td className="none" colSpan={metrics.length}>
                        {view === 'team' ? 'bez akcji' : 'nie grał'}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );

  const comparison = (
    <section className="team-panel" aria-label="Porównanie zawodników">
      <div className="adv-heading">
        <h2>{section.label}: zawodnicy</h2>
        <label>
          Rola
          <select
            value={role ?? ''}
            onChange={(e) => change({ role: (e.target.value || null) as PlayerRole | null })}
          >
            <option value="">Wszystkie</option>
            {playerRoles.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="team-hint">
        Kliknij nagłówek kolumny, żeby posortować, albo zawodnika, żeby zobaczyć jego szczegóły.
      </p>
      <div className="stats-scroll">
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">Zawodnik</th>
              {metrics.map(({ id, label }) => {
                const isSorted = sorting?.metricId === id;
                const direction = sorting?.isAscending ? 'ascending' : 'descending';
                return (
                  <th scope="col" key={id} aria-sort={isSorted ? direction : undefined}>
                    <button onClick={() => sortBy(id)}>
                      {label}
                      {isSorted && <span aria-hidden="true">{sorting.isAscending ? ' ↑' : ' ↓'}</span>}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ info, line: playerLine }) => (
              <tr key={info.id}>
                <th scope="row">
                  <button
                    onClick={() => change({ playerId: info.id, view: 'player' })}
                  >
                    {playerTitle(info)}
                  </button>
                  <small>{playerLine.roles.map(roleLabel).join(', ')}</small>
                </th>
                {metrics.map((metric) => (
                  <ValueCell key={metric.id} {...showMetric(metric, playerLine, mode)} />
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Cała drużyna</th>
              {metrics.map((metric) => (
                <ValueCell key={metric.id} {...showMetric(metric, stats.team, mode)} />
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      {rows.length === 0 && <p className="team-hint">Nikt nie grał w tej roli.</p>}
    </section>
  );

  return (
    <div className="adv-stats">
      <nav className="adv-filters">
        <Choices label="Widok" options={VIEWS} value={view} onChoose={(id) => change({ view: id })} />
        <Choices label="Liczby" options={statModes} value={mode} onChoose={(id) => change({ mode: id })} />
      </nav>
      <div className="adv-sections">
        <Choices
          label="Sekcja"
          options={sections}
          value={sectionId}
          onChoose={(id) => change({ sectionId: id, sorting: null })}
        />
      </div>
      <div className="adv-layout">
        <main>{view === 'compare' ? comparison : details}</main>
        <Legend
          section={section}
          view={view}
          mode={mode}
          isOpen={isLegendOpen}
          onToggle={() => change({ isLegendOpen: !isLegendOpen })}
        />
      </div>
    </div>
  );
}

export default AdvancedStatsView;
