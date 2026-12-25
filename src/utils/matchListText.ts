// Kolejność i napisy na liście meczów.
import type { MatchEntry } from '../database/matchSync';
import { formatScore } from './eventDisplay';

// Bez daty na górze, żeby było widać, że trzeba ją uzupełnić. Dalej od najnowszych.
export function sortEntries(entries: MatchEntry[]): MatchEntry[] {
  return entries.toSorted(
    (a, b) =>
      Number(a.date !== null) - Number(b.date !== null) ||
      (b.date ?? '').localeCompare(a.date ?? '') ||
      Date.parse(b.changedAt) - Date.parse(a.changedAt)
  );
}

// result: wygrane sety, np. "3:1", albo null, gdy żaden nie ma wyniku.
// scores: np. "25:21, 22:25, w toku".
export function describeListedSets(sets: MatchEntry['sets']) {
  const finished = sets.flatMap(({ status, officialScore }) =>
    status === 'finished' && officialScore ? [officialScore] : []
  );
  const won = finished.filter(({ us, opponent }) => us > opponent).length;
  const lost = finished.filter(({ us, opponent }) => us < opponent).length;
  return {
    result: finished.length > 0 ? `${won}:${lost}` : null,
    scores: sets
      .map(({ status, officialScore }) =>
        status !== 'finished' ? 'w toku' : officialScore ? formatScore(officialScore) : 'bez wyniku'
      )
      .join(', '),
  };
}

// Co wyróżnia ten mecz. null: jest w bazie i nic na niego nie czeka.
export function entryStatus({ question, isPending, isElsewhere }: MatchEntry): string | null {
  if (question === 'missing') {
    return 'Nie ma go w bazie';
  }
  if (question === 'conflict') {
    return 'Są dwie wersje meczu';
  }
  if (isPending) {
    return 'Czeka na wysłanie';
  }
  return isElsewhere ? 'Otwarty na innym komputerze' : null;
}
