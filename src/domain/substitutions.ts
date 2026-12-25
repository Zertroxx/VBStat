// Zmiany zawodników na ekranie: kto może zejść i wejść, jaką rolę podpowiedzieć
// i kiedy zapytać o zmianę (KONCEPCJA, punkt 9.11).
import type { PlayerRole } from '../data/roles';
import type { MatchPlayer, MatchSet, Rotation } from '../types';
import type { Id } from '../utils/ids';
import { setAtPlace } from './insertion';
import { activePlayers, lineupPlayers, substitute } from './lineup';
import { replaySet } from './replay';
import type { SetReplay } from './replay';
import { rolesInSet } from './roles';
import { ROTATIONS } from './rotation';
import { suggestedPlayer } from './suggestions';

export interface Outgoing {
  id: Id;
  zone: Rotation | null; // null: teraz poza boiskiem, bo zamienia się z libero
}

// Kto może zejść: osoby na boisku oraz środkowy albo libero, który akurat czeka.
export function outgoingPlayers({ court, activeConfig }: SetReplay): Outgoing[] {
  if (!court || !activeConfig) {
    return [];
  }
  const onCourt = lineupPlayers(court);
  return [
    ...ROTATIONS.map((zone) => ({ id: court[zone], zone })),
    ...activePlayers(activeConfig)
      .filter((id) => !onCourt.includes(id))
      .map((id) => ({ id, zone: null })),
  ];
}

// Kto może wejść: reszta składu meczowego, także osoby, które już zeszły.
export function incomingPlayers(players: MatchPlayer[], { activeConfig }: SetReplay): MatchPlayer[] {
  const active = activeConfig ? activePlayers(activeConfig) : [];
  return players
    .filter(({ id }) => !active.includes(id))
    .toSorted((a, b) => a.number - b.number || a.name.localeCompare(b.name, 'pl'));
}

// Rola, którą wchodzący ma już w tym secie, a bez niej rola schodzącego.
export function defaultRole(set: MatchSet, inId: Id | null, outId: Id | null): PlayerRole | null {
  const roles = rolesInSet(set);
  return (inId && roles[inId]) || (outId && roles[outId]) || null;
}

export interface SubstitutionQuestion {
  playerId: Id;
  rallyId: Id; // zmiana trafi przed tę akcję
  replay: SetReplay; // set tuż przed tą akcją
  outId: Id | null; // za kogo zapewne wszedł
}

// Ostatnia osoba spoza składu na boisku, która ma zdarzenia, a nie zapisano, że weszła.
// Zmiana trafi przed akcję z jej pierwszym takim zdarzeniem.
export function findSubstitutionQuestion(
  set: MatchSet,
  replay: SetReplay,
  isDismissed: (playerId: Id) => boolean
): SubstitutionQuestion | null {
  let { config } = set;
  if (!config?.lineup) {
    return null;
  }
  const unexplained = new Map<Id, { eventId: Id; actionId: string }>();
  for (const entry of set.timeline) {
    if (entry.kind === 'substitution' && !replay.substitutionProblems.has(entry.id)) {
      config = substitute(config, entry);
      unexplained.delete(entry.inId);
      unexplained.delete(entry.outId);
    } else if (
      entry.kind === 'event' &&
      entry.playerId !== 'team' &&
      !unexplained.has(entry.playerId) &&
      !activePlayers(config).includes(entry.playerId)
    ) {
      unexplained.set(entry.playerId, { eventId: entry.id, actionId: entry.actionId });
    }
  }

  const found = [...unexplained].findLast(([id]) => !isDismissed(id));
  if (!found) {
    return null;
  }
  const [playerId, { eventId, actionId }] = found;
  const number = replay.contexts.get(eventId)!.rallyNumber;
  const rallyId = replay.rallies.find((rally) => rally.number === number)!.id;
  const before = setAtPlace(set, rallyId);
  const replayBefore = replaySet(before);
  const outId =
    actionId === 'serve' || actionId === 'setting'
      ? suggestedPlayer(actionId, before, replayBefore)
      : null;
  return {
    playerId,
    rallyId,
    replay: replayBefore,
    outId: outgoingPlayers(replayBefore).some(({ id }) => id === outId) ? outId : null,
  };
}
