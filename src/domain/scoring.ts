// Jedyne miejsce z zasadami naliczania punktów (KONCEPCJA, punkty 3.3 i 3.4).
import type { ActionId } from '../data/mockData';
import type { GameEvent, OpponentEventType, Score, TeamSide } from '../types';

// Wersja reguł, czyli katalogu zdarzeń i punktacji. Każdy mecz pamięta, według
// której powstał. Podnosimy ją razem z wersją formatu, gdy zmieniają się reguły.
// Wersja 2: "Błąd" i "Wystawa sytuacyjna" w Rozegraniu.
// Wersja 3: obrona po ataku, asekuracja i freeball jako wyniki Obrony.
export const RULES_VERSION = 3;

// Kto zdobywa punkt po danym wyniku. null: wynik się nie zmienia.
export const scoringRules: Record<ActionId, Record<string, TeamSide | null>> = {
  attack: { point: 'us', defended: null, blocked: 'opponent', error: 'opponent' },
  serve: { ace: 'us', in_play: null, error: 'opponent' },
  reception: { perfect: null, positive: null, negative: null, error: 'opponent' },
  block: { point: 'us', touch: null, no_effect: null },
  defense: { after_attack: null, cover: null, freeball: null, error: 'opponent' },
  setting: { positive: null, negative: null, error: 'opponent', situational: null },
  other: {
    net_fault: 'opponent',
    line_fault: 'opponent',
    out: 'opponent',
    rotation_fault: 'opponent',
    other: 'opponent',
  },
};

export const opponentScoringRules: Record<OpponentEventType, TeamSide> = {
  opponent_point: 'opponent',
  opponent_error: 'us',
};

export function pointFor(event: GameEvent): TeamSide | null {
  return event.kind === 'opponent'
    ? opponentScoringRules[event.type]
    : scoringRules[event.actionId]?.[event.resultId] ?? null;
}

export function addPoints(score: Score, team: TeamSide, points: number): Score {
  return { ...score, [team]: score[team] + points };
}

export function sumScores(a: Score, b: Score): Score {
  return { us: a.us + b.us, opponent: a.opponent + b.opponent };
}

// Różnica: wynik rzeczywisty minus wyliczony. null: brak rozbieżności.
export function scoreDifference(official: Score, calculated: Score): Score | null {
  const us = official.us - calculated.us;
  const opponent = official.opponent - calculated.opponent;
  return us === 0 && opponent === 0 ? null : { us, opponent };
}
