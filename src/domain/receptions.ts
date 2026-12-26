// Przyjęcia w strefach. Ten sam warunek mają liczby na boisku i w tabeli oraz lista
// na filmie. Wzory są w statFormulas.ts.
import type { Rotation } from '../types';
import type { AdvancedLine, ReceptionRecord } from './advancedStats';
import type { ReceptionCount } from './statFormulas';

export interface ReceptionFilter {
  zone: Rotation | null | 'any'; // null: nieznana
  rotation: Rotation | null | 'any';
}

export const matchesReception = (
  record: ReceptionRecord,
  { zone, rotation }: ReceptionFilter
): boolean =>
  (zone === 'any' || record.zone === zone) && (rotation === 'any' || record.rotation === rotation);

export function countReceptions(
  { receptionList }: Pick<AdvancedLine, 'receptionList'>,
  filter: ReceptionFilter
): ReceptionCount {
  const count: ReceptionCount = { perfect: 0, positive: 0, negative: 0, error: 0 };
  for (const record of receptionList) {
    if (matchesReception(record, filter)) {
      count[record.resultId] = (count[record.resultId] ?? 0) + 1;
    }
  }
  return count;
}
