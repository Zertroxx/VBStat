import { actionTypes, attackTypes, roster } from '../data/mockData';
import type { VolleyballEvent } from '../types';

// Zamienia sekundy na zapis 00:00, a od godziny wzwyż na 1:00:00.
export function formatTime(totalSeconds: number): string {
  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / 3600);
  const minutes = String(Math.floor((whole % 3600) / 60)).padStart(2, '0');
  const seconds = String(whole % 60).padStart(2, '0');

  return hours > 0
    ? `${hours}:${minutes}:${seconds}`
    : `${minutes}:${seconds}`;
}

// Zamienia ID zapisane w zdarzeniu na teksty widoczne w historii.
export function describeEvent(event: VolleyballEvent) {
  const action = actionTypes.find((item) => item.id === event.actionId);
  const result = action?.results.find((item) => item.id === event.resultId);
  const attackType = attackTypes.find((item) => item.id === event.attackTypeId);
  const resultLabel = result?.label ?? 'Nieznany wynik';

  return {
    time: formatTime(event.timeSeconds),
    player:
      event.playerId === 'team'
        ? 'Drużyna'
        : roster.find((item) => item.id === event.playerId)?.name ??
          'Nieznany zawodnik',
    action: action?.label ?? 'Nieznana akcja',
    result: attackType ? `${resultLabel} · ${attackType.label}` : resultLabel,
  };
}
