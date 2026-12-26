// Jedyne miejsce ze wzorami statystyk zaawansowanych (KONCEPCJA, punkt 11.1).
import type { ActionId } from '../data/mockData';
import type { Score } from '../types';
import type { AdvancedLine, AttackCount, AttackRecord, Ratio } from './advancedStats';
import { countAction } from './matchStats';
import { scoringRules } from './scoring';

type RatioFormula = (line: AdvancedLine) => Ratio;

// Udział wybranych wyników w całym elemencie.
const share =
  (actionId: ActionId, ...resultIds: string[]): RatioFormula =>
  (line) => ({
    count: resultIds.reduce((sum, id) => sum + line.results[actionId][id], 0),
    attempts: countAction(line, actionId),
  });

export const serveAces = share('serve', 'ace');
export const serveErrors = share('serve', 'error');
export const serveEfficiency: RatioFormula = (line) => ({
  count: line.results.serve.ace - line.results.serve.error,
  attempts: countAction(line, 'serve'),
});
export const servesWon: RatioFormula = (line) => ({
  count: line.servesWon,
  attempts: countAction(line, 'serve'),
});

// Ile razy padł każdy wynik przyjęcia. Te same wzory dla wszystkich przyjęć i dla
// przyjęć w jednej strefie.
export type ReceptionCount = Record<string, number>;

export const allReceptions = (count: ReceptionCount): number =>
  Object.values(count).reduce((sum, value) => sum + value, 0);
const receptionShare =
  (...resultIds: string[]) =>
  (count: ReceptionCount): Ratio => ({
    count: resultIds.reduce((sum, id) => sum + count[id], 0),
    attempts: allReceptions(count),
  });
export const positiveShare = receptionShare('perfect', 'positive');
export const perfectShare = receptionShare('perfect');
export const errorShare = receptionShare('error');

export const receptionPositive: RatioFormula = ({ results }) => positiveShare(results.reception);
export const receptionPerfect: RatioFormula = ({ results }) => perfectShare(results.reception);
export const receptionErrors: RatioFormula = ({ results }) => errorShare(results.reception);

// Wystawy sytuacyjne nie liczą się do dokładności.
export const settingAccuracy: RatioFormula = ({ results: { setting } }) => ({
  count: setting.positive,
  attempts: setting.positive + setting.negative + setting.error,
});

export function allAttacks({ attacks }: Pick<AdvancedLine, 'attacks'>): AttackCount {
  return Object.values(attacks).reduce((sum, count) => ({
    attempts: sum.attempts + count.attempts,
    points: sum.points + count.points,
    lost: sum.lost + count.lost,
  }));
}

export function countAttacks(attacks: Pick<AttackRecord, 'outcome'>[]): AttackCount {
  return {
    attempts: attacks.length,
    points: attacks.filter(({ outcome }) => outcome === 'us').length,
    lost: attacks.filter(({ outcome }) => outcome === 'opponent').length,
  };
}

// Te same wzory dla wszystkich ataków i dla ataków po danym przyjęciu.
export function attackKill({ points, attempts }: AttackCount): Ratio {
  return { count: points, attempts };
}

export function attackEfficiency({ points, lost, attempts }: AttackCount): Ratio {
  return { count: points - lost, attempts };
}

// Punkty zdobyte i stracone w jednym elemencie, według tabeli punktów.
export function actionPoints(line: AdvancedLine, actionId: ActionId): Score {
  const points: Score = { us: 0, opponent: 0 };
  for (const [resultId, count] of Object.entries(line.results[actionId])) {
    const side = scoringRules[actionId][resultId];
    if (side) {
      points[side] += count;
    }
  }
  return points;
}

// Zaokrąglony do całości. null: nie było prób.
export function percent({ count, attempts }: Ratio): number | null {
  if (attempts === 0) {
    return null;
  }
  // Połówki od zera, także ujemne: −12,5% to −13%. Bez "minus zera".
  const rounded = Math.round((Math.abs(count) * 100) / attempts);
  return count < 0 && rounded !== 0 ? -rounded : rounded;
}

// Układ liczb. Procenty są w każdym takie same, bo zawsze pochodzą ze wszystkich prób.
export type StatMode = 'total' | 'per_match' | 'per_set';

// null: zawodnik nie rozegrał żadnego meczu lub seta.
export function inMode(
  value: number,
  mode: StatMode,
  { matches, sets }: Pick<AdvancedLine, 'matches' | 'sets'>
): number | null {
  if (mode === 'total') {
    return value;
  }
  const played = mode === 'per_match' ? matches : sets;
  return played === 0 ? null : value / played;
}
