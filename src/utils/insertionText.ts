// Opis skutków wstawienia, pokazywany przed zapisaniem.
import type { InsertionPlan } from '../domain/insertion';
import type { GameEvent } from '../types';
import { formatScore, opponentEventLabels } from './eventDisplay';

export interface InsertionNote {
  title: string;
  lines: string[];
  isWarning: boolean;
}

function opponentLabel(event: GameEvent): string {
  return event.kind === 'opponent' ? `„${opponentEventLabels[event.type]}”` : 'Późniejsze zdarzenie';
}

function findWarning(plan: InsertionPlan, target: number | null): [string, string] | null {
  const [number] = plan.rallyNumbers;
  if (plan.movedOpponentEvent) {
    const label = opponentLabel(plan.movedOpponentEvent);
    return [
      'Uwaga: punkt policzy się dwa razy',
      `${label} przejdzie do nowej akcji. Jeśli to ten sam punkt, usuń potem ${label}.`,
    ];
  }
  if (plan.hasDoublePoint) {
    return ['Uwaga: w jednej akcji będą dwa punkty', 'Policzą się oba.'];
  }
  if (plan.isSplit) {
    return [
      `Uwaga: akcja ${target} podzieli się na dwie`,
      'Zagrywka i przyjęcie zawsze zaczynają nową akcję.',
    ];
  }
  if (plan.isOutside) {
    return [
      `Uwaga: zdarzenie nie trafi do akcji ${target}`,
      plan.startsRally ? `Powstanie z niego osobna akcja ${number}.` : `Znajdzie się w akcji ${number}.`,
    ];
  }
  if (plan.joinedEvent) {
    return [
      `Uwaga: ${opponentLabel(plan.joinedEvent)} dołączy do nowej akcji`,
      'W szkicu nie ma punktu, więc to zdarzenie ją zakończy.',
    ];
  }
  if (target === null && plan.rallyNumbers.length > 1) {
    return [
      `Uwaga: szkic utworzy akcje: ${plan.rallyNumbers.length}`,
      'Zagrywka, przyjęcie i zdarzenie bez szczegółów po punkcie zaczynają kolejną akcję.',
    ];
  }
  return null;
}

// target: numer akcji, do której dodajemy; null: wstawiamy całą akcję.
export function describeInsertion(plan: InsertionPlan, target: number | null): InsertionNote {
  const { score, renumbered, rotation } = plan;
  const warning = findWarning(plan, target);
  const from = formatScore(score.from);
  const to = formatScore(score.to);
  const changes = [
    ...(from !== to ? [`Wynik seta: ${from} → ${to}.`] : []),
    ...(renumbered ? [`Akcja ${renumbered.from} stanie się akcją ${renumbered.to}.`] : []),
    ...(rotation
      ? [
          `Rotacja późniejszych akcji: P${rotation.from} → P${rotation.to}, aż do najbliższej ręcznej korekty.`,
        ]
      : []),
  ];
  return {
    title: warning?.[0] ?? (target === null ? 'Po wstawieniu' : 'Po dodaniu'),
    lines: [
      ...(warning ? [warning[1]] : []),
      ...(changes.length > 0 || warning ? changes : ['Wynik, rotacje i podział na akcje bez zmian.']),
    ],
    isWarning: warning !== null,
  };
}
