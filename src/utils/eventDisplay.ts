import { actionTypes, attackTypes, roster } from '../data/mockData';
import type { EventIssue } from '../domain/replay';
import type { GameEvent, OpponentEventType, Score, TeamSide } from '../types';

export const opponentEventLabels: Record<OpponentEventType, string> = {
  opponent_point: 'Punkt przeciwnika',
  opponent_error: 'Błąd przeciwnika',
};

export const teamLabels: Record<TeamSide, string> = {
  us: 'My',
  opponent: 'Przeciwnik',
};

export const issueLabels: Record<EventIssue, string> = {
  player_off_court:
    'Według ustawienia tego zawodnika nie było wtedy na boisku. Sprawdź zawodnika lub rotację.',
  server_not_in_zone_1:
    'Według ustawienia w P1 stał kto inny. Sprawdź zagrywającego lub rotację.',
};

export function formatScore(score: Score): string {
  return `${score.us}:${score.opponent}`;
}

// 2 punkty, 5 punktów. Używane tylko dla co najmniej dwóch.
export function formatPoints(count: number): string {
  return `${count} ${count < 5 ? 'punkty' : 'punktów'}`;
}

export function playerName(playerId: number | 'team'): string {
  return playerId === 'team'
    ? 'Drużyna'
    : roster.find((item) => item.id === playerId)?.name ?? 'Nieznany zawodnik';
}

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
export function describeEvent(event: GameEvent) {
  if (event.kind === 'opponent') {
    return {
      player: teamLabels.opponent,
      action: 'Bez szczegółów',
      result: opponentEventLabels[event.type],
    };
  }

  const action = actionTypes.find((item) => item.id === event.actionId);
  const result = action?.results.find((item) => item.id === event.resultId);
  const attackType = attackTypes.find((item) => item.id === event.attackTypeId);
  const resultLabel = result?.label ?? 'Nieznany wynik';

  return {
    player: playerName(event.playerId),
    action: action?.label ?? 'Nieznana akcja',
    result: attackType ? `${resultLabel} · ${attackType.label}` : resultLabel,
  };
}
