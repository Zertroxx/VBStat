// Liczenie i pokazywanie ataków ze stref: na boisku i w porównaniu zawodników.
import type { AdvancedLine, AttackCount, AttackRecord } from '../domain/advancedStats';
import { attackEfficiency, attackKill } from '../domain/statFormulas';
import type { ZoneMetric } from './statSections';
import type { StatViewState } from './statView';

export const zoneMetrics: { id: ZoneMetric; label: string }[] = [
  { id: 'points', label: 'Punkty' },
  { id: 'lost', label: 'Stracone' },
  { id: 'attempts', label: 'Próby' },
  { id: 'kill', label: 'Skuteczność' },
  { id: 'efficiency', label: 'Efektywność' },
];

// Ataki zgodne z wyborem przyjęcia i rotacji.
export const chosenAttacks = (
  { attackList }: Pick<AdvancedLine, 'attackList'>,
  { attackPhase, attackRotation }: Pick<StatViewState, 'attackPhase' | 'attackRotation'>
): AttackRecord[] =>
  attackList.filter(
    ({ phase, rotation }) =>
      (attackPhase === null || phase === attackPhase) &&
      (attackRotation === null || rotation === attackRotation)
  );

// Wartość, od której zależy kolor i kolejność. Procenty jako ułamek, efektywność
// może być ujemna.
export function zoneAmount(count: AttackCount, metric: ZoneMetric): number {
  if (metric === 'kill' || metric === 'efficiency') {
    const ratio = metric === 'kill' ? attackKill(count) : attackEfficiency(count);
    return ratio.attempts === 0 ? 0 : ratio.count / ratio.attempts;
  }
  return count[metric];
}
