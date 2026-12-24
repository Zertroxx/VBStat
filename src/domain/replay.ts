// Odtwarza przebieg seta z konfiguracji początkowej i historii wpisów.
// To jedyne źródło rotacji, wyniku, numerów akcji i ustawienia na boisku.
// Wynik nie jest zapisywany: po każdej zmianie danych liczymy go od nowa.
import type {
  GameEvent,
  Lineup,
  MatchSet,
  Rotation,
  Score,
  TeamSide,
  TimelineEntry,
} from '../types';
import type { AttackTypeId } from '../data/mockData';
import { automaticAttackType } from './attackType';
import { applyLibero, lineupInRotation, lineupPlayers } from './lineup';
import { rotationAfterServe } from './rotation';
import { addPoints, pointFor, sumScores } from './scoring';
import type { Id } from '../utils/ids';

// Podejrzane sytuacje, które pokazujemy użytkownikowi, ale nie poprawiamy sami.
export type EventIssue = 'player_off_court' | 'server_not_in_zone_1';

// Sytuacja, w której wystąpiło zdarzenie.
export interface EventContext {
  setId: Id;
  rallyNumber: number;
  rotation: Rotation | null; // null: brak konfiguracji seta
  isRotationManual: boolean;
  servingTeam: TeamSide | null;
  lineup: Lineup | null; // szóstka w strefach, bez libero
  court: Lineup | null; // faktycznie na boisku, z libero
  lastServerId: Id | null; // ostatni zagrywający, łącznie z tym zdarzeniem
  attackType: AttackTypeId | null; // ręczny albo automatyczny; null: to nie atak
  point: TeamSide | null;
  scoreBefore: Score;
  scoreAfter: Score;
  issue: EventIssue | null;
}

export interface RotationChange {
  entryId: Id;
  from: Rotation;
  to: Rotation;
  cause: 'serve' | 'manual';
}

// Akcja, czyli wpisy należące do jednej wymiany. Numer 0 mają korekty
// wykonane przed pierwszym zdarzeniem.
export interface Rally {
  number: number;
  id: Id; // ID pierwszego wpisu
  servingTeam: TeamSide | null;
  hasPoint: boolean;
  scoreAfter: Score; // po ostatnim wpisie akcji, razem z korektami ręcznymi
  entries: TimelineEntry[];
}

export interface SetReplay {
  contexts: Map<Id, EventContext>; // ID zdarzenia → sytuacja
  rallies: Rally[];
  rotationChanges: RotationChange[];
  rotation: Rotation | null;
  lastServerId: Id | null;
  court: Lineup | null;
  automaticScore: Score;
  corrections: Score;
  score: Score; // automatyczny + korekty ręczne
}

// Zdarzenie, od którego zaczyna się nowa akcja.
function startsRally(event: GameEvent, current: Rally | undefined): boolean {
  if (!current || current.number === 0) {
    return true;
  }
  if (event.kind === 'opponent') {
    // Uproszczone zdarzenie kończy trwającą akcję. Jeśli punkt już padł,
    // dotyczy następnej wymiany, której początku nie zapisano.
    return current.hasPoint;
  }
  return event.actionId === 'serve' || event.actionId === 'reception';
}

function rallyServingTeam(
  event: GameEvent,
  lastPoint: TeamSide | null,
  firstServe: TeamSide | null
): TeamSide | null {
  if (event.kind === 'event' && event.actionId === 'serve') {
    return 'us';
  }
  if (event.kind === 'event' && event.actionId === 'reception') {
    return 'opponent';
  }
  // Zagrywa drużyna, która zdobyła ostatni punkt.
  return lastPoint ?? firstServe;
}

export function replaySet(set: Pick<MatchSet, 'id' | 'config' | 'timeline'>): SetReplay {
  const { config } = set;
  const contexts = new Map<Id, EventContext>();
  const rallies: Rally[] = [];
  const rotationChanges: RotationChange[] = [];

  let rotation: Rotation | null = config?.startRotation ?? null;
  let lastServerId: Id | null = null;
  let lastPoint: TeamSide | null = null;
  let automaticScore: Score = { us: 0, opponent: 0 };
  let corrections: Score = { us: 0, opponent: 0 };

  // Szóstka i skład na boisku w danej rotacji.
  function positions(inRotation: Rotation | null, servingTeam: TeamSide | null) {
    if (!config?.lineup || inRotation === null) {
      return { lineup: null, court: null };
    }
    const lineup = lineupInRotation(config.lineup, config.startRotation, inRotation);
    return {
      lineup,
      court: applyLibero(lineup, config.libero, servingTeam ?? config.firstServe),
    };
  }

  function findIssue(event: GameEvent, court: Lineup | null): EventIssue | null {
    if (event.kind !== 'event' || event.playerId === 'team' || !court) {
      return null;
    }
    if (event.actionId === 'serve') {
      return court[1] === event.playerId ? null : 'server_not_in_zone_1';
    }
    return lineupPlayers(court).includes(event.playerId) ? null : 'player_off_court';
  }

  let court = positions(rotation, config?.firstServe ?? null).court;

  for (const entry of set.timeline) {
    let rally = rallies.at(-1);

    if (entry.kind === 'event' || entry.kind === 'opponent') {
      if (!rally || startsRally(entry, rally)) {
        rally = {
          number: (rally?.number ?? 0) + 1,
          id: entry.id,
          servingTeam: rallyServingTeam(entry, lastPoint, config?.firstServe ?? null),
          hasPoint: false,
          scoreAfter: sumScores(automaticScore, corrections),
          entries: [],
        };
        rallies.push(rally);
      }

      if (
        entry.kind === 'event' &&
        entry.actionId === 'serve' &&
        entry.playerId !== 'team'
      ) {
        if (config && rotation !== null) {
          const next = rotationAfterServe(
            rotation,
            entry.playerId,
            lastServerId,
            config.firstServe
          );
          if (next !== rotation) {
            rotationChanges.push({
              entryId: entry.id,
              from: rotation,
              to: next,
              cause: 'serve',
            });
          }
          rotation = next;
        }
        lastServerId = entry.playerId;
      }

      const point = pointFor(entry);
      const scoreBefore = sumScores(automaticScore, corrections);
      if (point) {
        automaticScore = addPoints(automaticScore, point, 1);
        lastPoint = point;
        rally.hasPoint = true;
      }

      const current = positions(rotation, rally.servingTeam);
      court = current.court;
      contexts.set(entry.id, {
        setId: set.id,
        rallyNumber: rally.number,
        rotation,
        isRotationManual: false,
        servingTeam: rally.servingTeam,
        ...current,
        lastServerId,
        attackType:
          entry.kind === 'event' && entry.actionId === 'attack'
            ? (entry.attackTypeId ?? automaticAttackType(rally.entries))
            : null,
        point,
        scoreBefore,
        scoreAfter: sumScores(automaticScore, corrections),
        issue: findIssue(entry, court),
      });
    } else {
      if (!rally) {
        rally = {
          number: 0,
          id: entry.id,
          servingTeam: null,
          hasPoint: false,
          scoreAfter: sumScores(automaticScore, corrections),
          entries: [],
        };
        rallies.push(rally);
      }

      if (entry.kind === 'score') {
        corrections = addPoints(corrections, entry.team, entry.delta);
      } else {
        // Punkt kontrolny: dalej liczymy od zapisanej rotacji i zagrywającego,
        // niezależnie od tego, co wynikało z wcześniejszych zdarzeń.
        if (rotation !== null) {
          rotationChanges.push({
            entryId: entry.id,
            from: rotation,
            to: entry.rotation,
            cause: 'manual',
          });
        }
        rotation = entry.rotation;
        lastServerId = entry.lastServerId;

        // Korekta obejmuje też zdarzenie, przy którym ją wykonano.
        const corrected =
          entry.eventId === null ? undefined : contexts.get(entry.eventId);
        const servingTeam =
          corrected?.servingTeam ?? rally.servingTeam ?? config?.firstServe ?? null;
        const current = positions(rotation, servingTeam);
        court = current.court;

        if (corrected) {
          const event = set.timeline.find((item) => item.id === entry.eventId) as GameEvent;
          contexts.set(event.id, {
            ...corrected,
            ...current,
            rotation,
            isRotationManual: true,
            lastServerId,
            issue: findIssue(event, court),
          });
        }
      }
    }

    rally.entries.push(entry);
    rally.scoreAfter = sumScores(automaticScore, corrections);
  }

  return {
    contexts,
    rallies,
    rotationChanges,
    rotation,
    lastServerId,
    court,
    automaticScore,
    corrections,
    score: sumScores(automaticScore, corrections),
  };
}
