import type { ActionGroup, VolleyballEvent } from '../types';

// Dzieli zdarzenia na akcje. Nową akcję zaczyna zagrywka lub przyjęcie.
// Lista wejściowa ma najnowsze zdarzenia na początku, dlatego ją odwracamy.
export function groupEvents(events: VolleyballEvent[]): ActionGroup[] {
  return [...events]
    .reverse()
    .reduce<ActionGroup[]>((groups, event) => {
      const startsNewGroup =
        event.actionId === 'serve' ||
        event.actionId === 'reception';

      if (groups.length === 0 || startsNewGroup) {
        groups.push({
          id: event.id,
          events: [event],
        });
      } else {
        groups[groups.length - 1].events.push(event);
      }

      return groups;
    }, []);
}
