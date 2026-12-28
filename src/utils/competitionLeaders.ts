// „Wyróżniają się”: po trzy miejsca w każdej kategorii (KONCEPCJA 10.8).
import type { AdvancedLine, Ratio } from '../domain/advancedStats';
import { allAttacks, attackKill, percent, receptionPositive } from '../domain/statFormulas';

// Tylu prób trzeba, żeby trafić do kategorii procentowej.
export const MIN_ATTEMPTS = 10;
const PLACES = 3;
const MAX_ROWS = 5; // przy remisach

interface Value {
  order: number; // 0: nie ma czym się wyróżnić
  text: string;
}

interface Category {
  id: string;
  title: string;
  note: string;
  value: (line: AdvancedLine) => Value;
}

const count = (value: number): Value => ({ order: value, text: String(value) });
const share = (ratio: Ratio): Value =>
  ratio.attempts < MIN_ATTEMPTS
    ? { order: 0, text: '' }
    : { order: ratio.count / ratio.attempts, text: `${percent(ratio)}%` };

export const CATEGORIES: Category[] = [
  { id: 'points', title: 'Punkty', note: 'atak, asy i blok razem', value: (line) => count(line.points.us) },
  { id: 'aces', title: 'Zagrywka', note: 'asy', value: (line) => count(line.results.serve.ace) },
  { id: 'block', title: 'Blok', note: 'punkty blokiem', value: (line) => count(line.results.block.point) },
  { id: 'assists', title: 'Rozegranie', note: 'asysty', value: (line) => count(line.assists) },
  { id: 'attack', title: 'Atak', note: 'punkty atakiem', value: (line) => count(allAttacks(line).points) },
  {
    id: 'kill',
    title: 'Atak: skuteczność',
    note: `od ${MIN_ATTEMPTS} ataków`,
    value: (line) => share(attackKill(allAttacks(line))),
  },
  {
    id: 'reception',
    title: 'Przyjęcie',
    note: 'pozytywne przyjęcia',
    value: (line) => count(receptionPositive(line).count),
  },
  {
    id: 'positive',
    title: 'Przyjęcie: pozytywne',
    note: `od ${MIN_ATTEMPTS} przyjęć`,
    value: (line) => share(receptionPositive(line)),
  },
];

export interface Ranked {
  place: number; // przy remisie ten sam
  title: string;
  text: string;
}

export function rankLeaders(
  value: Category['value'],
  people: { title: string; line: AdvancedLine }[]
): { rows: Ranked[]; more: number } {
  const sorted = people
    .map(({ title, line }) => ({ title, ...value(line) }))
    .filter(({ order }) => order > 0)
    .toSorted((a, b) => b.order - a.order || a.title.localeCompare(b.title, 'pl', { numeric: true }));
  const rows = sorted.map(({ title, order, text }) => ({
    place: sorted.findIndex((item) => item.order === order) + 1,
    title,
    text,
  }));
  const placed = rows.filter(({ place }) => place <= PLACES);
  return { rows: placed.slice(0, MAX_ROWS), more: Math.max(0, placed.length - MAX_ROWS) };
}
