// „Wyróżniają się”: trzy miejsca, remisy i próg prób.
import { describe, expect, it } from 'vitest';
import { emptyAdvancedLine } from '../src/domain/advancedStats';
import type { AdvancedLine } from '../src/domain/advancedStats';
import { CATEGORIES, rankLeaders } from '../src/utils/competitionLeaders';

const category = (id: string) => CATEGORIES.find((item) => item.id === id)!.value;

const person = (title: string, change: (line: AdvancedLine) => void) => {
  const line = emptyAdvancedLine();
  change(line);
  return { title, line };
};
const aces = (title: string, count: number) => person(title, (line) => (line.results.serve.ace = count));
const attacks = (title: string, points: number, attempts: number) =>
  person(title, (line) => (line.attacks.counter = { points, attempts, lost: 0 }));

describe('wyróżniający się', () => {
  it('daje trzy miejsca, od najlepszego, i pomija zera', () => {
    const people = [aces('A', 1), aces('B', 5), aces('C', 0), aces('D', 3), aces('E', 2)];
    expect(rankLeaders(category('aces'), people).rows.map(({ place, title }) => `${place}${title}`)).toEqual([
      '1B', '2D', '3E',
    ]);
  });

  it('przy remisie daje to samo miejsce, a nadmiar liczy', () => {
    const people = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((title) => aces(title, 2));
    const { rows, more } = rankLeaders(category('aces'), people);
    expect(rows.map(({ place }) => place)).toEqual([1, 1, 1, 1, 1]);
    expect(more).toBe(2);
  });

  it('skuteczność liczy dopiero od 10 ataków', () => {
    const people = [attacks('Dwa na dwa', 2, 2), attacks('Dziewięć', 9, 9), attacks('Stały', 5, 10)];
    expect(rankLeaders(category('kill'), people).rows).toEqual([{ place: 1, title: 'Stały', text: '50%' }]);
  });
});
