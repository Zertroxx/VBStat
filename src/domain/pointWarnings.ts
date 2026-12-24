// Ostrzeżenia o podwójnym punkcie (KONCEPCJA, punkt 3.3). Są wyliczane
// z odtworzonego seta: niczego nie zapisują i nie zmieniają wyniku.
import type { GameEvent, TeamSide } from '../types';
import type { Rally, SetReplay } from './replay';
import type { Id } from '../utils/ids';

// Tyle sekund może dzielić dwa punkty, żeby drugi wyglądał na pomyłkę.
export const MAX_GAP_SECONDS = 5;

export interface ScoringEvent {
  event: GameEvent;
  point: TeamSide;
  rallyNumber: number;
}

export type PointWarning = { key: string; rallyId: Id; rallyNumber: number } & (
  | { kind: 'double'; events: ScoringEvent[] } // co najmniej dwa punkty w jednej akcji
  | { kind: 'possible'; events: [ScoringEvent, ScoringEvent]; gap: number }
);

function scoringEvents(rally: Rally, { contexts }: SetReplay): ScoringEvent[] {
  return rally.entries.flatMap((entry) => {
    if (entry.kind !== 'event' && entry.kind !== 'opponent') {
      return []; // korekta ręczna nie jest zdarzeniem punktowym
    }
    const point = contexts.get(entry.id)?.point;
    return point ? [{ event: entry, point, rallyNumber: rally.number }] : [];
  });
}

// Odstęp w tym samym nagraniu, z dokładnością do 0,1 s. null: nie da się porównać.
function gapBetween(a: GameEvent, b: GameEvent): number | null {
  return a.video && b.video && a.video.recordingId === b.video.recordingId
    ? Math.round(Math.abs(a.video.seconds - b.video.seconds) * 10) / 10
    : null;
}

function keyOf(kind: PointWarning['kind'], events: ScoringEvent[]): string {
  return `${kind}:${events.map(({ event }) => event.id).join(',')}`;
}

export function findPointWarnings(replay: SetReplay): PointWarning[] {
  const warnings: PointWarning[] = [];
  let previous: ScoringEvent | undefined; // ostatni punkt z wcześniejszych akcji

  for (const rally of replay.rallies) {
    const events = scoringEvents(rally, replay);
    const place = { rallyId: rally.id, rallyNumber: rally.number };
    const first = events[0];

    // "Punkt przeciwnika" po zdobytym punkcie zawsze zaczyna nową akcję, więc
    // powtórzony punkt widać tylko po czasie. To podejrzenie, a nie pewny błąd.
    if (previous && first?.event.kind === 'opponent') {
      const gap = gapBetween(previous.event, first.event);
      if (gap !== null && gap <= MAX_GAP_SECONDS) {
        const pair: [ScoringEvent, ScoringEvent] = [previous, first];
        warnings.push({ kind: 'possible', key: keyOf('possible', pair), ...place, events: pair, gap });
      }
    }

    if (events.length > 1) {
      warnings.push({ kind: 'double', key: keyOf('double', events), ...place, events });
    }
    previous = events.at(-1) ?? previous;
  }

  return warnings;
}

// Czy ostatni wpis historii to kolejny punkt w tej samej akcji.
export function endsWithDoublePoint(replay: SetReplay): boolean {
  const rally = replay.rallies.at(-1);
  if (!rally) {
    return false;
  }
  const events = scoringEvents(rally, replay);
  return events.length > 1 && events.at(-1)?.event.id === rally.entries.at(-1)?.id;
}
