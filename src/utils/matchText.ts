// Krótkie opisy meczu do porównania jego dwóch wersji.
import { replaySet } from '../domain/replay';
import type { Match, MatchSet } from '../types';
import { currentDay } from './dates';
import { formatDate, formatScore } from './eventDisplay';

// Np. "25:21" albo "9:7 w toku".
export function describeSet(set: MatchSet): string {
  return set.status === 'finished' && set.officialScore
    ? formatScore(set.officialScore)
    : `${formatScore(replaySet(set).score)} w toku`;
}

export const describeSets = (match: Match): string => match.sets.map(describeSet).join(', ');

// Np. "dziś, 14:32" albo "24.12.2026, 9:05".
export function describeMoment(moment: string): string {
  const date = new Date(moment);
  if (Number.isNaN(date.getTime())) {
    return 'nieznana';
  }
  const twoDigits = (value: number) => String(value).padStart(2, '0');
  const day = `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
  const time = `${date.getHours()}:${twoDigits(date.getMinutes())}`;
  return `${day === currentDay() ? 'dziś' : formatDate(day)}, ${time}`;
}
