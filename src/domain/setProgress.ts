// Przebieg seta: wynik po każdej zmianie, do wykresu. Liczony z historii, razem
// z ręcznymi korektami.
import type { MatchSet, Score, TeamSide } from '../types';
import type { Id } from '../utils/ids';
import { replaySet } from './replay';

// Od tylu kolejnych punktów jednej drużyny pokazujemy serię.
export const RUN_LENGTH = 4;

export interface ScoreStep {
  score: Score; // po tej zmianie
  team: TeamSide; // komu zmienił się wynik
  isCorrection: boolean;
}

// Seria od kroku "from" (bez niego) do kroku "to" (razem z nim), licząc od 1.
export interface ScoreRun {
  from: number;
  to: number;
  team: TeamSide;
}

export interface SetProgress {
  steps: ScoreStep[];
  runs: ScoreRun[];
  stepOfRally: Map<Id, number>; // ID akcji → liczba kroków po jej zakończeniu
}

export function setProgress(set: Pick<MatchSet, 'id' | 'config' | 'timeline'>): SetProgress {
  const { rallies, contexts } = replaySet(set);
  const steps: ScoreStep[] = [];
  const stepOfRally = new Map<Id, number>();
  let score: Score = { us: 0, opponent: 0 };

  function add(team: TeamSide, delta: number, isCorrection: boolean) {
    score = { ...score, [team]: score[team] + delta };
    steps.push({ score, team, isCorrection });
  }

  for (const rally of rallies) {
    for (const entry of rally.entries) {
      if (entry.kind === 'score') {
        add(entry.team, entry.delta, true);
      } else if (entry.kind === 'event' || entry.kind === 'opponent') {
        const point = contexts.get(entry.id)?.point;
        if (point) {
          add(point, 1, false);
        }
      }
    }
    stepOfRally.set(rally.id, steps.length);
  }

  // Korekta przerywa serię, bo nie wiadomo, kiedy te punkty padły.
  const runs: ScoreRun[] = [];
  let from = 0;
  steps.forEach((step, index) => {
    const next = steps[index + 1];
    if (next && !step.isCorrection && !next.isCorrection && next.team === step.team) {
      return;
    }
    if (!step.isCorrection && index + 1 - from >= RUN_LENGTH) {
      runs.push({ from, to: index + 1, team: step.team });
    }
    from = index + 1;
  });

  return { steps, runs, stepOfRally };
}
