import { actionTypes, attackTypes } from '../data/mockData';
import type { AttackTypeId } from '../data/mockData';
import type { EventIssue } from '../domain/replay';
import type { ServeHint } from '../domain/serveHints';
import type { GameEvent, OpponentEventType, Score, TeamSide } from '../types';
import type { PlayerNames } from './playerNames';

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

// 1 akcja, 3 akcje, 12 akcji, 22 akcje.
export function formatActions(count: number): string {
  const isFew = count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14);
  return `${count} ${count === 1 ? 'akcja' : isFew ? 'akcje' : 'akcji'}`;
}

// Data "2026-12-24" jako 24.12.2026.
export function formatDate(date: string): string {
  return date.split('-').reverse().join('.');
}

export const dateText = (date: string | null) => (date ? formatDate(date) : 'bez daty');

export const opponentText = (opponent: string | null) => opponent ?? 'Bez przeciwnika';

export const rotationTitle = (rotation: number | null) =>
  rotation === null ? 'Nieznana' : `P${rotation}`;

// Opis podpowiedzi o zagrywce, widoczny po najechaniu na znak na belce akcji.
export function describeServeHint(hint: ServeHint, playerName: PlayerNames): string {
  switch (hint.kind) {
    case 'wrong_team': {
      const who = hint.expected === 'us' ? 'powinniśmy zagrywać my' : 'powinien zagrywać przeciwnik';
      return hint.isSetStart
        ? `Według konfiguracji na początku seta ${who}. Może brakować pierwszej akcji.`
        : `Według poprzedniego punktu ${who}. Może brakować akcji.`;
    }
    case 'server_changed':
      return `${hint.isFullTurn ? 'Minął pełny obrót' : 'Utrzymaliśmy zagrywkę'}, więc powinien zagrywać ${playerName(hint.expectedPlayerId)}, chyba że brakuje akcji albo była zmiana zawodnika.`;
    case 'server_repeated':
      return `Po odzyskaniu zagrywki znów zagrywa ${playerName(hint.playerId)}, a powinien kolejny zawodnik. Sprawdź zagrywającego i czy nie brakuje akcji.`;
  }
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
// Rodzaj ataku, ręczny lub automatyczny, daje przeliczony set (EventContext).
export function describeEvent(
  event: GameEvent,
  playerName: PlayerNames,
  attackTypeId: AttackTypeId | null = null
) {
  if (event.kind === 'opponent') {
    return {
      player: teamLabels.opponent,
      action: 'Bez szczegółów',
      result: opponentEventLabels[event.type],
    };
  }

  const action = actionTypes.find((item) => item.id === event.actionId);
  const result = action?.results.find((item) => item.id === event.resultId);
  const attackType = attackTypes.find((item) => item.id === attackTypeId);
  const resultLabel = result?.label ?? 'Nieznany wynik';

  return {
    player: playerName(event.playerId),
    action: action?.label ?? 'Nieznana akcja',
    result: attackType ? `${resultLabel} · ${attackType.label}` : resultLabel,
  };
}
