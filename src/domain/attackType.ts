// Automatyczny rodzaj ataku (KONCEPCJA, punkt 3.2.1).
import type { AttackTypeId } from '../data/mockData';
import type { TimelineEntry } from '../types';

// Atak bezpośrednio po wystawie sytuacyjnej jest sytuacyjny, każdy inny jest po
// wystawie. Dostaje wcześniejsze wpisy tej samej akcji; korekty ręczne pomija.
export function automaticAttackType(earlierInRally: TimelineEntry[]): AttackTypeId {
  const previous = earlierInRally.findLast(
    (entry) => entry.kind === 'event' || entry.kind === 'opponent'
  );
  return previous?.kind === 'event' &&
    previous.actionId === 'setting' &&
    previous.resultId === 'situational'
    ? 'situational'
    : 'after_set';
}
