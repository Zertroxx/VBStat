// Teksty ekranu drużyn i sprawdzanie tego, co wpisał użytkownik.
import { periodsOverlap } from '../domain/teamEdits';
import type { Period } from '../domain/teamEdits';
import { formatDate } from './eventDisplay';

export function formatPeriod({ from, to }: Pick<Period, 'from' | 'to'>): string {
  if (from === null) {
    return to === null ? 'początek nieznany' : `do ${formatDate(to)}`;
  }
  return to === null ? `od ${formatDate(from)}` : `${formatDate(from)} – ${formatDate(to)}`;
}

export function countPlayers(count: number): string {
  return `${count} ${count === 1 ? 'zawodnik' : 'zawodników'}`;
}

export function countTeams(count: number): string {
  const isFew = count % 10 >= 2 && count % 10 <= 4 && !(count % 100 >= 12 && count % 100 <= 14);
  return `${count} ${count === 1 ? 'drużyna' : isFew ? 'drużyny' : 'drużyn'}`;
}

// Granice kalendarza chronią przed rokiem wpisanym do połowy, np. 0002.
export const DATE_LIMITS = { min: '1950-01-01', max: '2099-12-31' };

export const NUMBER_PROBLEM = 'Numer musi być liczbą od 0 do 99.';

export function parseNumber(text: string): number | null {
  return /^\d{1,2}$/.test(text.trim()) ? Number(text) : null;
}

// Dlaczego okresów jednej osoby nie można zapisać. null: wszystko w porządku.
export function findPeriodProblem(periods: Period[]): string | null {
  const reversed = periods.find(({ from, to }) => from !== null && to !== null && to < from);
  if (reversed) {
    return `Okres ${formatPeriod(reversed)} kończy się przed początkiem.`;
  }
  for (const [index, period] of periods.entries()) {
    const other = periods.slice(index + 1).find((item) => periodsOverlap(period, item));
    if (other) {
      return `Okresy nakładają się: nr ${period.number} (${formatPeriod(period)}) i nr ${other.number} (${formatPeriod(other)}). Nowy okres może zacząć się najwcześniej dzień po końcu poprzedniego.`;
    }
  }
  return null;
}
