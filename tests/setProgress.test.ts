import { describe, expect, it } from 'vitest';
import { setProgress } from '../src/domain/setProgress';
import { correctScore } from '../src/domain/setOperations';
import type { MatchSet } from '../src/types';
import { newSet, opponent, serve } from './helpers';

// Kolejne asy jednego zagrywającego.
const aces = (set: MatchSet, count: number) =>
  Array.from({ length: count }).reduce<MatchSet>((current) => serve(current, 1, 'ace'), set);

describe('przebieg seta', () => {
  it('daje wynik po każdym punkcie i serie od czterech', () => {
    const set = opponent(opponent(aces(newSet(), 4), 'opponent_point'), 'opponent_point');
    const { steps, runs, stepOfRally } = setProgress(set);
    expect(steps.map(({ score }) => `${score.us}:${score.opponent}`)).toEqual([
      '1:0', '2:0', '3:0', '4:0', '4:1', '4:2',
    ]);
    expect(runs).toEqual([{ from: 0, to: 4, team: 'us' }]);
    expect([...stepOfRally.values()]).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('korekta wyniku jest osobnym krokiem i przerywa serię', () => {
    let set = aces(newSet(), 3);
    set = correctScore(set, 'us', 1);
    set = aces(set, 3);
    const { steps, runs } = setProgress(set);
    expect(steps).toHaveLength(7);
    expect(steps[3]).toMatchObject({ isCorrection: true, score: { us: 4, opponent: 0 } });
    expect(runs).toEqual([]);
  });

  it('pusty set nie ma kroków', () => {
    expect(setProgress(newSet()).steps).toEqual([]);
  });
});
