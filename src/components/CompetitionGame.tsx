import { useMemo } from 'react';
import { computeAdvancedStats } from '../domain/advancedStats';
import type { Ratio } from '../domain/advancedStats';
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
import { leaders, summaryCards } from '../utils/statSections';

const shown = (ratio: Ratio) => {
  const value = percent(ratio);
  return value === null ? '–' : `${value}%`;
};

// Karty, z których pochodzą wyróżnieni.
const LEADERS = [
  { id: 'attack', label: 'Najwięcej punktów atakiem' },
  { id: 'serve', label: 'Najwięcej asów' },
  { id: 'reception', label: 'Najwięcej pozytywnych przyjęć' },
  { id: 'block', label: 'Najwięcej punktów blokiem' },
] as const;

// Gra drużyny i wyróżnieni. Wszystko z tych samych wzorów co statystyki zaawansowane.
function CompetitionGame({ matches }: { matches: Match[] }) {
  const stats = useMemo(() => computeAdvancedStats(matches), [matches]);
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
  const people = findPlayers(matches, stats, [])
    .filter(({ id }) => stats.players.has(id))
    .map((info) => ({ title: playerTitle(info), line: stats.players.get(info.id)! }));
  const best = LEADERS.flatMap(({ id, label }) => {
    const card = summaryCards.find((item) => item.id === id)!;
    const names = leaders(card.leader.metric, people, 'total');
    return names ? [{ label, names }] : [];
  });

  return (
    <div className="competition-game">
      <section className="team-panel" aria-label="Gra drużyny">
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
      {best.length > 0 && (
        <section className="team-panel" aria-label="Wyróżniają się">
          <h3>Wyróżniają się</h3>
          <dl className="competition-leaders">
            {best.map(({ label, names }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{names}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}

export default CompetitionGame;
