import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { computeAdvancedStats } from '../domain/advancedStats';
import type { AdvancedStats, Ratio } from '../domain/advancedStats';
import type { CompetitionSummary } from '../domain/competitionSummary';
import {
  allAttacks,
  attackEfficiency,
  attackKill,
  percent,
  receptionPositive,
  servesWon,
} from '../domain/statFormulas';
import type { Match } from '../types';
import { findPlayers, playerTitle } from '../utils/advancedStatsData';
import { CATEGORIES, rankLeaders } from '../utils/competitionLeaders';
import type { Id } from '../utils/ids';

const shown = (ratio: Ratio) => {
  const value = percent(ratio);
  return value === null ? '–' : `${value}%`;
};

interface CompetitionOverviewProps {
  summary: CompetitionSummary;
  matches: Match[]; // wczytane mecze rozgrywek
  isLoading: boolean; // przed wczytaniem wszystkich liczby byłyby niepełne
  hiddenPlayers?: Id[]; // ukryci przed oglądającymi nie są wyróżniani
  children: ReactNode; // lista meczów
}

// Podsumowanie rozgrywek: bilans, mecze, gra drużyny i wyróżniający się. Wspólne
// dla aplikacji i strony dla oglądających, ze wzorami statystyk zaawansowanych.
function CompetitionOverview({
  summary,
  matches,
  isLoading,
  hiddenPlayers = [],
  children,
}: CompetitionOverviewProps) {
  const stats = useMemo(() => computeAdvancedStats(matches), [matches]);
  const isReady = !isLoading && matches.length > 0;
  const difference = summary.points.us - summary.points.opponent;
  const tiles = [
    ['Mecze wygrane : przegrane', `${summary.matches.won}:${summary.matches.lost}`, `zakończone: ${summary.finished}`],
    ['Sety', `${summary.sets.won}:${summary.sets.lost}`, 'wygrane : przegrane'],
    ['Małe punkty', `${summary.points.us}:${summary.points.opponent}`, `różnica ${difference > 0 ? '+' : ''}${difference}`],
    ['Side-out', shown(stats.sideOut), 'akcje wygrane przy przyjęciu, wszystkie mecze'],
  ];
  return (
    <>
      {!isLoading && (
        <dl className="competition-tiles">
          {tiles.map(([label, value, note]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
              <small>{note}</small>
            </div>
          ))}
        </dl>
      )}
      <div className="competition-columns">
        {children}
        {isReady && <Game stats={stats} />}
      </div>
      {isReady && <Leaders matches={matches} stats={stats} hiddenPlayers={hiddenPlayers} />}
    </>
  );
}

function Game({ stats }: { stats: AdvancedStats }) {
  const { team } = stats;
  const attacks = allAttacks(team);
  const rows = [
    ['Atak: skuteczność', shown(attackKill(attacks))],
    ['Atak: efektywność', shown(attackEfficiency(attacks))],
    ['Przyjęcie: pozytywne', shown(receptionPositive(team))],
    ['Zagrywka: asy / błędy', `${team.results.serve.ace} / ${team.results.serve.error}`],
    ['Zagrywka: akcje wygrane', shown(servesWon(team))],
    ['Blok: punkty', String(team.results.block.point)],
  ];
  return (
    <section className="team-panel competition-game" aria-label="Gra drużyny">
      <h3>Gra drużyny</h3>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Leaders({ matches, stats, hiddenPlayers }: { matches: Match[]; stats: AdvancedStats; hiddenPlayers: Id[] }) {
  const people = findPlayers(matches, stats, hiddenPlayers)
    .filter(({ id }) => stats.players.has(id) && !hiddenPlayers.includes(id))
    .map((info) => ({ title: playerTitle(info), line: stats.players.get(info.id)! }));
  return (
    <section className="team-panel competition-leaders" aria-label="Wyróżniają się">
      <h3>Wyróżniają się</h3>
      <div>
        {CATEGORIES.map(({ id, title, note, value }) => {
          const { rows, more } = rankLeaders(value, people);
          return (
            <section key={id} aria-label={`${title}, ${note}`}>
              <h4>{title}</h4>
              <small>{note}</small>
              {rows.length === 0 ? (
                <p>Jeszcze nikt</p>
              ) : (
                <ol>
                  {rows.map((row) => (
                    <li key={row.title} className={row.place === 1 ? 'first' : undefined}>
                      <span>
                        {row.place}. {row.title}
                      </span>
                      <span>{row.text}</span>
                    </li>
                  ))}
                </ol>
              )}
              {more > 0 && <small>i jeszcze {more} z takim samym wynikiem</small>}
            </section>
          );
        })}
      </div>
    </section>
  );
}

export default CompetitionOverview;
