// Bilans drużyny w meczach jednych rozgrywek (KONCEPCJA, punkt 11.1).
// Liczą się tylko mecze zakończone przyciskiem „Zakończ mecz”, a mecz wygrywa
// ten, kto ma więcej setów. Małe punkty to suma wyników rzeczywistych setów.
import type { Score } from '../types';

// Tyle wystarcza do bilansu: cały mecz albo pozycja z listy meczów.
export interface Played {
  sets: { officialScore: Score | null }[];
  isFinished?: boolean;
}

export interface CompetitionSummary {
  finished: number; // zakończone mecze
  matches: { won: number; lost: number };
  sets: { won: number; lost: number };
  points: Score;
}

export function matchSets(match: Played): { won: number; lost: number } {
  const scores = match.sets.flatMap(({ officialScore }) => officialScore ?? []);
  return {
    won: scores.filter(({ us, opponent }) => us > opponent).length,
    lost: scores.filter(({ us, opponent }) => us < opponent).length,
  };
}

export function summarizeCompetition(all: Played[]): CompetitionSummary {
  const finished = all.filter(({ isFinished }) => isFinished);
  const summary: CompetitionSummary = {
    finished: finished.length,
    matches: { won: 0, lost: 0 },
    sets: { won: 0, lost: 0 },
    points: { us: 0, opponent: 0 },
  };
  for (const match of finished) {
    const { won, lost } = matchSets(match);
    summary.sets.won += won;
    summary.sets.lost += lost;
    summary.matches.won += won > lost ? 1 : 0;
    summary.matches.lost += won < lost ? 1 : 0;
    for (const { officialScore } of match.sets) {
      summary.points.us += officialScore?.us ?? 0;
      summary.points.opponent += officialScore?.opponent ?? 0;
    }
  }
  return summary;
}
