// Podpowiedzi o kolejności zagrywki (KONCEPCJA, punkt 9.3). Są wyliczane
// z odtworzonego seta i tylko informują: nie zmieniają rotacji ani danych.
import type { GameEvent, TeamSide } from '../types';
import type { Rally, SetReplay } from './replay';
import type { Id } from '../utils/ids';

export type ServeHint = { rallyId: Id } & (
  // Zagrywa nie ta drużyna. isSetStart: niezgodność z konfiguracją seta.
  | { kind: 'wrong_team'; expected: TeamSide; isSetStart: boolean }
  // Utrzymaliśmy zagrywkę (albo minął pełny obrót), a zagrywa kto inny.
  | { kind: 'server_changed'; expectedPlayerId: Id; isFullTurn: boolean }
  // Odzyskaliśmy zagrywkę, a zagrywa ten sam zawodnik co przed jej stratą.
  | { kind: 'server_repeated'; playerId: Id }
);

const PLAYERS_ON_COURT = 6;

function isGameEvent(entry: Rally['entries'][number]): entry is GameEvent {
  return entry.kind === 'event' || entry.kind === 'opponent';
}

// Kto wygrał akcję. null: nie wiadomo na pewno, bo akcja nie ma punktu, ma ich
// kilka albo użytkownik ręcznie poprawił w niej wynik lub rotację. Zmiana
// zawodnika niczego tu nie zmienia.
function certainWinner(rally: Rally, { contexts }: SetReplay): TeamSide | null {
  if (rally.entries.some(({ kind }) => kind === 'rotation' || kind === 'score')) {
    return null;
  }
  const points = rally.entries.flatMap((entry) => contexts.get(entry.id)?.point ?? []);
  return points.length === 1 ? points[0] : null;
}

// Drużyna i zawodnik z zapisanej zagrywki lub przyjęcia. null: akcja zaczyna
// się inaczej, więc nie wiadomo, kto zagrywał.
function recordedServe(rally: Rally): { team: TeamSide; playerId: Id | null } | null {
  const first = rally.entries.find(isGameEvent);
  if (first?.kind !== 'event') {
    return null;
  }
  if (first.actionId === 'serve') {
    return { team: 'us', playerId: first.playerId === 'team' ? null : first.playerId };
  }
  return first.actionId === 'reception' ? { team: 'opponent', playerId: null } : null;
}

// twiceServerId: libero w systemie uproszczonym, który zagrywa też za środkowego,
// więc wraca na zagrywkę po trzech rotacjach.
export function findServeHints(
  replay: SetReplay,
  firstServe: TeamSide | null,
  twiceServerId: Id | null = null
): ServeHint[] {
  const hints: ServeHint[] = [];
  let expected = firstServe; // null: nie wiadomo, kto powinien zagrywać
  // Ostatni nasz zagrywający i liczba odzyskanych od tego czasu zagrywek.
  // null: w historii jest luka, więc nie ma z kim porównać.
  let last: { playerId: Id; regained: number } | null = null;
  let twiceServer = twiceServerId;

  // Wchodzący przejmuje kolej zagrywki schodzącego.
  function applySubstitutions(rally: Rally) {
    for (const entry of rally.entries) {
      if (entry.kind === 'substitution' && !replay.substitutionProblems.has(entry.id)) {
        if (last?.playerId === entry.outId) {
          last = { ...last, playerId: entry.inId };
        }
        if (twiceServer === entry.outId) {
          twiceServer = entry.inId;
        }
      }
    }
  }

  for (const rally of replay.rallies) {
    // Zmiany przed pierwszą akcją: nadal wiadomo, kto zaczyna set.
    if (rally.entries.every(({ kind }) => kind === 'substitution')) {
      applySubstitutions(rally);
      continue;
    }
    const serve = rally.number === 0 ? null : recordedServe(rally);
    const servingTeam = serve?.team ?? expected;

    if (serve && expected && serve.team !== expected) {
      hints.push({
        kind: 'wrong_team',
        rallyId: rally.id,
        expected,
        isSetStart: rally.number === 1,
      });
      last = null; // prawdopodobnie brakuje akcji
    } else if (serve?.playerId != null && last && expected) {
      const isSamePlayer = serve.playerId === last.playerId;
      const shouldBeSame = last.regained % PLAYERS_ON_COURT === 0;
      const canBeSame =
        serve.playerId === twiceServer && last.regained % (PLAYERS_ON_COURT / 2) === 0;
      // Rotacja poprawiona ręcznie przy tej zagrywce: użytkownik już zdecydował.
      const isCorrected = replay.contexts.get(rally.id)?.isRotationManual;

      if (!isCorrected && shouldBeSame && !isSamePlayer) {
        hints.push({
          kind: 'server_changed',
          rallyId: rally.id,
          expectedPlayerId: last.playerId,
          isFullTurn: last.regained > 0,
        });
      } else if (!isCorrected && !shouldBeSame && !canBeSame && isSamePlayer) {
        hints.push({ kind: 'server_repeated', rallyId: rally.id, playerId: serve.playerId });
      }
    }

    if (serve?.playerId != null) {
      last = { playerId: serve.playerId, regained: 0 };
    }

    const winner = certainWinner(rally, replay);
    if (winner === null) {
      last = null;
    } else if (last && winner === 'us' && servingTeam === 'opponent') {
      last = { ...last, regained: last.regained + 1 };
    }
    expected = winner;
    applySubstitutions(rally);
  }

  return hints;
}
