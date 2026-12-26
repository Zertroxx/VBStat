import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { actionTypes } from '../data/mockData';
import { playerRoles, roleLabel } from '../data/roles';
import type { PlayerRole } from '../data/roles';
import { computeAdvancedStats } from '../domain/advancedStats';
import type { AdvancedLine, AdvancedStats, AttackPhase } from '../domain/advancedStats';
import { actionPoints, allAttacks, attackKill } from '../domain/statFormulas';
import type { StatMode } from '../domain/statFormulas';
import type { Match } from '../types';
import { filmSets, findEvents } from '../domain/filmFilter';
import { formatActions, formatDate } from '../utils/eventDisplay';
import { isWatchable } from '../utils/film';
import type { Id } from '../utils/ids';
import {
  attackPhases,
  compareColumns,
  filmCount,
  metricOrder,
  metricTitle,
  receptionTitle,
  sections,
  settingTitle,
  showAttackEfficiency,
  showMetric,
  showNumber,
  showRatio,
  statModes,
  teamRatios,
} from '../utils/statSections';
import type { Metric, Section, Shown } from '../utils/statSections';
import { choiceFilter } from '../utils/statView';
import type { StatChoice, StatView, StatViewState } from '../utils/statView';
import type { SettingFilter } from '../domain/settingSpread';
import AttackMap from './AttackMap';
import ReceptionComparison from './ReceptionComparison';
import ReceptionMap from './ReceptionMap';
import SettingSpread from './SettingSpread';
import SummaryCards from './SummaryCards';
import ZoneComparison from './ZoneComparison';

const VIEWS: { id: StatView; label: string }[] = [
  { id: 'team', label: 'Drużyna' },
  { id: 'player', label: 'Zawodnik' },
  { id: 'compare', label: 'Porównanie' },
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

const playerTitle = ({ number, name }: PlayerInfo) => (number === NO_NUMBER ? name : `#${number} ${name}`);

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

// Zaznaczanie liczby do obejrzenia na filmie. null: tej liczby nie da się wybrać.
interface Pick {
  name: string;
  isChosen: boolean;
  onPick: () => void;
}

// Samo zaznaczenie niczego nie otwiera, więc przypadkowe kliknięcie nic nie psuje.
function PickButton({ pick, children }: { pick: Pick; children: ReactNode }) {
  return (
    <button
      className={`stat-pick ${pick.isChosen ? 'chosen' : ''}`}
      aria-pressed={pick.isChosen}
      aria-label={pick.name}
      onClick={pick.onPick}
    >
      {children}
    </button>
  );
}

function ValueCell({
  text,
  detail,
  tone,
  pick = null,
  isBest = false,
}: Shown & { pick?: Pick | null; isBest?: boolean }) {
  const content = (
    <>
      {text}
      {detail && <small>{detail}</small>}
    </>
  );
  return <td className={isBest ? 'best' : tone}>{pick ? <PickButton pick={pick}>{content}</PickButton> : content}</td>;
}

function Tiles({ items }: { items: (Shown & { label: string; pick?: Pick | null })[] }) {
  return (
    <dl className="adv-tiles">
      {items.map(({ label, text, detail, tone, pick }) => {
        const content = (
          <>
            <strong className={tone}>{text}</strong>
            <small>{detail}</small>
          </>
        );
        return (
          <div key={label} className={pick ? (pick.isChosen ? 'pickable chosen' : 'pickable') : ''}>
            <dt>{label}</dt>
            <dd>{pick ? <PickButton pick={pick}>{content}</PickButton> : content}</dd>
          </div>
        );
      })}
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
  onFilm: (() => void) | null; // null: nie ma czego oglądać
  onChange: (state: StatViewState) => void;
}

// Statystyki zaawansowane z podanych meczów jednej drużyny. Tylko pokazuje.
function AdvancedStatsView({
  matches,
  state,
  hiddenPlayers = [],
  onFilm,
  onChange,
}: AdvancedStatsViewProps) {
  const { view, sectionId, mode, playerId, role, sorting, isLegendOpen } = state;
  // Inny widok, sekcja albo osoba to inne liczby, więc zaznaczenie znika.
  const change = (changes: Partial<StatViewState>) =>
    onChange({
      ...state,
      ...('view' in changes || 'sectionId' in changes || 'playerId' in changes
        ? { chosen: null }
        : {}),
      ...changes,
    });

  const stats = useMemo(() => computeAdvancedStats(matches), [matches]);
  const byMatch = useMemo(
    () => matches.map((match) => ({ match, stats: computeAdvancedStats([match]) })),
    [matches]
  );

  const filter = state.chosen && onFilm ? choiceFilter(state.chosen, sectionId) : null;
  const allSets = useMemo(() => filmSets(matches), [matches]);
  const found = filter ? findEvents(allSets, filter) : [];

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

  const columns = compareColumns(section);
  const sortMetric = columns.find(({ id }) => id === sorting?.metricId);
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

  // Najlepszy wynik w kolumnie podsumowania. Przy straconych punktach nie ma czego chwalić.
  const best = new Map(
    sectionId === 'summary'
      ? columns
          .filter(({ id }) => id !== 'lost')
          .map(({ id }, index, list) => [
            id,
            Math.max(0, ...rows.map((row) => metricOrder(list[index], row.line, mode) ?? 0)),
          ])
      : []
  );
  const isBest = (metric: Metric, metricLine: AdvancedLine) => {
    const highest = best.get(metric.id) ?? 0;
    return highest > 0 && metricOrder(metric, metricLine, mode) === highest;
  };
  const people = players.map((info) => ({
    id: info.id,
    title: playerTitle(info),
    line: stats.players.get(info.id)!,
  }));

  function pickOf(
    metric: Metric,
    metricLine: AdvancedLine,
    owner: PlayerInfo | null, // null: cała drużyna
    match: Match | null
  ): Pick | null {
    if (!onFilm || filmCount(metric, metricLine) === 0) {
      return null;
    }
    const choice: StatChoice = {
      metricId: metric.id,
      playerId: owner?.id ?? null,
      matchId: match?.id ?? null,
    };
    const { chosen } = state;
    const isChosen =
      chosen?.setting === undefined &&
      chosen?.reception === undefined &&
      chosen?.metricId === choice.metricId &&
      chosen.playerId === choice.playerId &&
      chosen.matchId === choice.matchId;
    const place = match ? `, ${match.opponent ?? 'Bez przeciwnika'}` : '';
    return {
      name: `Zaznacz: ${metric.id.includes('.') ? metricTitle(sectionId, metric.id) : metric.label}, ${owner ? playerTitle(owner) : 'cała drużyna'}${place}, ${showMetric(metric, metricLine, mode).text}`,
      isChosen,
      onPick: () => change({ chosen: isChosen ? null : choice }),
    };
  }

  const owner = view === 'team' ? null : player;
  const targetName = (id: SettingFilter['playerId']) =>
    people.find((person) => person.id === id)?.title ?? 'Drużyna';

  // Liczba z rozkładu wystaw. Zaznacza wystawy, a nie ataki po nich.
  function chooseSetting(setting: SettingFilter) {
    const current = state.chosen?.setting;
    const isChosen =
      current?.playerId === setting.playerId && current.rotation === setting.rotation;
    change({
      chosen: isChosen
        ? null
        : { metricId: 'all', playerId: owner?.id ?? null, matchId: null, setting },
    });
  }

  // Liczba z tabeli przyjęć: osoba i wynik w pokazanej strefie i rotacji.
  function pickReception(id: Id, resultId: string | null, name: string): Pick {
    const { chosen } = state;
    const isChosen = chosen?.reception?.resultId === resultId && chosen.playerId === id;
    const reception = {
      zone: state.receptionZone ?? ('any' as const),
      rotation: state.receptionRotation ?? ('any' as const),
      resultId,
    };
    return {
      name: `Zaznacz: ${name}`,
      isChosen,
      onPick: () =>
        change({
          chosen: isChosen ? null : { metricId: 'all', playerId: id, matchId: null, reception },
        }),
    };
  }

  const pickHint = 'Kliknij liczbę, żeby ją zaznaczyć. Film otworzy dopiero przycisk na dole.';

  // Punkty spoza kart elementów, np. błąd rotacji.
  function otherPoints(metricId: string): string {
    const { us, opponent } = actionPoints(line, 'other');
    const count = metricId === 'won' ? us : metricId === 'lost' ? opponent : 0;
    return count > 0 ? `w tym inne: ${showNumber(count, mode, line)}` : '';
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
        {onFilm && <p className="team-hint">{pickHint}</p>}
        <Tiles
          items={[
            ...metrics.map((metric) => ({
              label: metric.label,
              ...showMetric(metric, line, mode),
              ...(sectionId === 'summary' ? { detail: otherPoints(metric.id) } : {}),
              pick: pickOf(metric, line, owner, null),
            })),
            ...(view === 'team'
              ? teamRatios(sectionId, stats).map(({ label, ratio }) => ({ label, ...showRatio(ratio) }))
              : []),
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
          <AttackMap line={line} team={stats.team} state={state} onChange={change} />
          {state.zone !== null && (
            <ZoneComparison
              zone={state.zone}
              people={people}
              team={stats.team}
              playerId={owner?.id ?? null}
              state={state}
              onClose={() => change({ zone: null })}
            />
          )}
        </div>
      )}
      {sectionId === 'reception' && stats.team.receptionList.length > 0 && (
        <div className="adv-reception">
          <ReceptionMap line={line} team={stats.team} state={state} onChange={change} />
          <ReceptionComparison
            people={people}
            team={stats.team}
            playerId={owner?.id ?? null}
            state={state}
            renderCount={(id, resultId, name, content) =>
              onFilm ? (
                <PickButton pick={pickReception(id, resultId, name)}>{content}</PickButton>
              ) : (
                content
              )
            }
            onClose={() => change({ receptionZone: null, chosen: null })}
          />
        </div>
      )}
      {sectionId === 'setting' && (
        <SettingSpread
          line={line}
          isTeam={view === 'team'}
          state={state}
          nameOf={targetName}
          onChoose={onFilm && chooseSetting}
          onChange={change}
        />
      )}
      {sectionId === 'summary' && (
        <SummaryCards
          line={line}
          team={stats.team}
          people={people}
          isTeam={view === 'team'}
          mode={mode}
          renderValue={(metric, content) => {
            const pick = pickOf(metric, line, owner, null);
            return pick ? <PickButton pick={pick}>{content}</PickButton> : content;
          }}
          onOpen={(id) => change({ sectionId: id, sorting: null })}
        />
      )}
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
                        <ValueCell
                          key={metric.id}
                          {...showMetric(metric, matchLine, mode)}
                          pick={pickOf(metric, matchLine, owner, match)}
                        />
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
        {sectionId === 'summary' && ' Najlepszy wynik w kolumnie jest wyróżniony.'}
        {onFilm && ` ${pickHint}`}
      </p>
      <div className="stats-scroll">
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">Zawodnik</th>
              {columns.map(({ id, label }) => {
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
                {columns.map((metric) => (
                  <ValueCell
                    key={metric.id}
                    {...showMetric(metric, playerLine, mode)}
                    pick={pickOf(metric, playerLine, info, null)}
                    isBest={isBest(metric, playerLine)}
                  />
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Cała drużyna</th>
              {columns.map((metric) => (
                <ValueCell
                  key={metric.id}
                  {...showMetric(metric, stats.team, mode)}
                  pick={pickOf(metric, stats.team, null, null)}
                />
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      {rows.length === 0 && <p className="team-hint">Nikt nie grał w tej roli.</p>}
    </section>
  );

  const withFilm = found.filter(({ event, from }) =>
    from.set.recordings.some((item) => isWatchable(item) && item.id === event.video?.recordingId)
  ).length;
  const foundIn = [...new Set(found.map(({ from }) => from.match))];
  const chosenPlayer = players.find(({ id }) => id === state.chosen?.playerId);
  const chosenResult = actionTypes
    .find(({ id }) => id === 'reception')!
    .results.find(({ id }) => id === state.chosen?.reception?.resultId);
  const chosenTitle =
    state.chosen &&
    (chosenResult
      ? `${section.label}, ${chosenResult.label}`
      : metricTitle(sectionId, state.chosen.metricId));
  const pickBar = state.chosen && found.length > 0 && (
    <section className="stat-bar" aria-label="Zaznaczona liczba">
      <p role="status">
        <strong>
          {chosenTitle}:{' '}
          {state.chosen.setting
            ? settingTitle(state.chosen.setting, targetName(state.chosen.setting.playerId))
            : chosenPlayer
              ? playerTitle(chosenPlayer)
              : 'cała drużyna'}
        </strong>
        <span>
          {[
            state.chosen.setting && chosenPlayer && `wystawia ${playerTitle(chosenPlayer)}`,
            state.chosen.reception && receptionTitle(state.chosen.reception),
            formatActions(found.length),
            withFilm === 0 ? 'żadna nie ma filmu' : withFilm < found.length && `z filmem: ${withFilm}`,
            foundIn.length === 1
              ? (foundIn[0].opponent ?? 'Bez przeciwnika')
              : `mecze: ${foundIn.length}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </p>
      <button className="secondary-button" onClick={() => change({ chosen: null })}>
        Odznacz
      </button>
      <button className="primary-button" disabled={withFilm === 0} onClick={() => onFilm?.()}>
        Zobacz akcje
      </button>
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
      {pickBar}
    </div>
  );
}

export default AdvancedStatsView;
