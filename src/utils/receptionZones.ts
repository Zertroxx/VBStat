// Kolory i opisy przyjęć w strefach: na boisku i w porównaniu zawodników.
import type { ReceptionFilter } from '../domain/receptions';
import { allReceptions, errorShare, perfectShare, positiveShare } from '../domain/statFormulas';
import type { ReceptionCount } from '../domain/statFormulas';
import type { Rotation } from '../types';
import type { ReceptionMetric } from './statSections';
import type { StatViewState } from './statView';

export const receptionMetrics: { id: ReceptionMetric; label: string }[] = [
  { id: 'positive', label: 'Pozytywne %' },
  { id: 'perfect', label: 'Perfekcyjne %' },
  { id: 'attempts', label: 'Liczba przyjęć' },
  { id: 'errors', label: 'Błędy' },
];

// Od najlepszego do najgorszego. Ta sama kolejność na pasku, w legendzie i w tabeli.
export const receptionResults = [
  { id: 'perfect', label: 'Perfekcyjne', short: 'Perf.' },
  { id: 'positive', label: 'Pozytywne', short: 'Poz.' },
  { id: 'negative', label: 'Negatywne', short: 'Neg.' },
  { id: 'error', label: 'Błędy', short: 'Błędy' },
];

export const receptionFilter = (
  { receptionRotation }: Pick<StatViewState, 'receptionRotation'>,
  zone: Rotation | null | 'any'
): ReceptionFilter => ({ zone, rotation: receptionRotation ?? 'any' });

export const receptionRatio = (count: ReceptionCount, metric: 'positive' | 'perfect') =>
  metric === 'positive' ? positiveShare(count) : perfectShare(count);

// Wartość, od której zależy kolor. Procenty jako ułamek.
export function receptionAmount(count: ReceptionCount, metric: ReceptionMetric): number {
  if (metric === 'attempts') {
    return allReceptions(count);
  }
  if (metric === 'errors') {
    return errorShare(count).count;
  }
  const ratio = receptionRatio(count, metric);
  return ratio.attempts === 0 ? 0 : ratio.count / ratio.attempts;
}
