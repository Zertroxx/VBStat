// Statystyki zaawansowane z wybranych meczów (KONCEPCJA, punkt 11.1).
// Wyniki, punkty i role liczy matchStats.ts, a akcje i rotacje replay.ts. Tutaj jest
// tylko to, co wymaga spojrzenia na całą akcję. Procenty są w statFormulas.ts.
import type { PlayerRole } from '../data/roles';
import type { GameEvent, MatchSet, Rotation, Score, SetConfig, TeamSide } from '../types';
import type { Id } from '../utils/ids';
import { attackZone } from './attackZone';
import { receptionZone } from './receptionZone';
import { activePlayers } from './lineup';
import { computeStats, emptyLine } from './matchStats';
import type { StatLine } from './matchStats';
import { replaySet } from './replay';
import type { Rally, SetReplay } from './replay';
import { rolesInSet } from './roles';
import type { RoleChoices } from './roles';
import { ROTATIONS } from './rotation';

// Ułamek, z którego powstaje procent. Licznik efektywności może być ujemny.
export interface Ratio {
  count: number;
  attempts: number;
}

// Po jakim przyjęciu był atak. 'unknown': przeciwnik zagrywał, ale przyjęcia nie zapisano.
export type AttackPhase = 'good_reception' | 'bad_reception' | 'counter' | 'unknown';

export interface AttackCount {
  attempts: number;
  points: number;
  lost: number; // błędy i zablokowane
}

// Jeden atak, do liczenia w strefach.
export interface AttackRecord {
  phase: AttackPhase;
  zone: Rotation | null; // null: nieznana
  rotation: Rotation | null;
  outcome: TeamSide | null; // kto zdobył punkt; null: gra trwa
}

// Jedno przyjęcie, do liczenia w strefach.
export interface ReceptionRecord {
  zone: Rotation | null; // null: nieznana
  rotation: Rotation | null;
  resultId: string;
}

// Do kogo poszła wystawa: do osoby, która zaatakowała zaraz po niej.
export interface SettingTarget {
  playerId: Id | 'team';
  phase: AttackPhase; // te same grupy co w ataku
  rotation: Rotation | null;
  outcome: TeamSide | null; // jak w AttackRecord
  isSituational: boolean;
}

// Jedna wystawa, do rozkładu wystaw.
export interface SettingRecord {
  isError: boolean;
  target: SettingTarget | null; // null: następny nie był nasz atak
}

export interface AdvancedLine extends StatLine {
  breakPoints: number; // punkty zdobyte, gdy zagrywała nasza drużyna
  servesWon: number; // zagrywki, po których wygraliśmy akcję
  assists: number; // wystawy, po których następny atak dał punkt
  attacks: Record<AttackPhase, AttackCount>;
  attackList: AttackRecord[];
  settingList: SettingRecord[];
  receptionList: ReceptionRecord[];
  matches: number; // rozegrane, do średnich
  sets: number;
}

export interface AdvancedStats {
  players: Map<Id, AdvancedLine & { roles: PlayerRole[] }>; // także bez zdarzeń, jeśli grali
  team: AdvancedLine; // wszyscy razem ze zdarzeniami przypisanymi drużynie
  sideOut: Ratio; // akcje wygrane przy zagrywce przeciwnika
  ownServe: Ratio; // akcje wygrane przy naszej zagrywce
  sideOutAfterGood: Ratio; // po przyjęciu perfekcyjnym lub pozytywnym
  sideOutAfterBad: Ratio; // po przyjęciu negatywnym
  rotations: { rotation: Rotation | null; sideOut: Ratio; ownServe: Ratio }[]; // null: nieznana
  // Poza side-outem i własną zagrywką. Ekran pokazuje, ile ich było.
  ralliesWithoutPoint: number;
  ralliesWithoutServer: number;
  // Kolejne punkty w tej samej akcji, zwykle po pominiętej zagrywce lub przyjęciu.
  extraPoints: number;
  corrections: Score;
}

type StatsMatch = { sets: Pick<MatchSet, 'id' | 'config' | 'timeline' | 'roles'>[] };

const emptyRatio = (): Ratio => ({ count: 0, attempts: 0 });

export function emptyAdvancedLine(base: StatLine = emptyLine()): AdvancedLine {
  const attacks = (): AttackCount => ({ attempts: 0, points: 0, lost: 0 });
  return {
    ...base,
    breakPoints: 0,
    servesWon: 0,
    assists: 0,
    attacks: {
      good_reception: attacks(),
      bad_reception: attacks(),
      counter: attacks(),
      unknown: attacks(),
    },
    attackList: [],
    settingList: [],
    receptionList: [],
    matches: 0,
    sets: 0,
  };
}

function addTry(ratio: Ratio, isWon: boolean) {
  ratio.attempts += 1;
  ratio.count += isWon ? 1 : 0;
}

const gameEvents = (rally: Rally): GameEvent[] =>
  rally.entries.filter((entry) => entry.kind === 'event' || entry.kind === 'opponent');

const isAction = (event: GameEvent | undefined, actionId: string) =>
  event?.kind === 'event' && event.actionId === actionId;

function receptionQuality(event: GameEvent | undefined): 'good' | 'bad' | null {
  if (event?.kind !== 'event' || event.actionId !== 'reception') {
    return null;
  }
  const { resultId } = event;
  return resultId === 'negative'
    ? 'bad'
    : resultId === 'perfect' || resultId === 'positive'
      ? 'good'
      : null; // błąd
}

// Kto zagrywał w wymianie, do której należy zdarzenie. Po punkcie w tej samej akcji
// trwa już następna wymiana, której początku nie zapisano: zagrywa zdobywca punktu.
function servingAt(
  events: GameEvent[],
  index: number,
  { servingTeam }: Rally,
  { contexts }: SetReplay
): TeamSide | null {
  const scoring = events.slice(0, index).findLast(({ id }) => contexts.get(id)?.point);
  return scoring ? contexts.get(scoring.id)!.point : servingTeam;
}

// Czym jest zdarzenie na tle całej akcji. Stąd są liczby w statystykach i lista na filmie.
export interface RallyPart {
  isBreak: boolean; // nasz punkt, gdy zagrywaliśmy my
  isServeWon: boolean; // zagrywka w wygranej akcji
  isAssist: boolean; // wystawa, po której następny atak dał punkt
  attackPhase: AttackPhase | null; // null: to nie atak
  settingTarget: SettingTarget | null; // null: to nie wystawa albo nie było po niej ataku
  reception: ReceptionRecord | null; // null: to nie przyjęcie
}

export function rallyParts(
  rally: Rally,
  replay: SetReplay,
  config: SetConfig | null,
  roles: RoleChoices
): Map<Id, RallyPart> {
  const events = gameEvents(rally);
  const pointOf = (event: GameEvent) => replay.contexts.get(event.id)?.point ?? null;
  const scoring = events.find(pointOf);
  const winner = scoring ? pointOf(scoring) : null;
  const scoringIndex = scoring ? events.indexOf(scoring) : -1;
  const phaseAt = (index: number) =>
    attackPhase(
      events,
      index,
      servingAt(events, index, rally, replay),
      index <= scoringIndex || !winner
    );
  return new Map(
    events.flatMap((event, index) => {
      if (event.kind !== 'event') {
        return [];
      }
      const next = events.at(index + 1);
      const attack =
        event.actionId === 'setting' && next?.kind === 'event' && next.actionId === 'attack'
          ? next
          : null;
      const context = replay.contexts.get(event.id)!;
      const part: RallyPart = {
        isBreak: servingAt(events, index, rally, replay) === 'us' && pointOf(event) === 'us',
        isServeWon: event.actionId === 'serve' && winner === 'us',
        isAssist: attack?.resultId === 'point',
        attackPhase: event.actionId === 'attack' ? phaseAt(index) : null,
        settingTarget: attack && {
          playerId: attack.playerId,
          phase: phaseAt(index + 1),
          rotation: replay.contexts.get(attack.id)!.rotation,
          outcome: pointOf(attack),
          isSituational: event.resultId === 'situational',
        },
        reception:
          event.actionId === 'reception'
            ? {
                zone: receptionZone(event, context, roles, config),
                rotation: context.rotation,
                resultId: event.resultId,
              }
            : null,
      };
      return [[event.id, part] as const];
    })
  );
}

function attackPhase(
  events: GameEvent[],
  index: number,
  servingTeam: TeamSide | null,
  isStartRecorded: boolean
): AttackPhase {
  if (servingTeam === 'us') {
    return 'counter';
  }
  const reception = events.findIndex((event) => isAction(event, 'reception'));
  if (reception === -1 || !isStartRecorded) {
    return 'unknown';
  }
  // Pierwszy atak: po przyjęciu było najwyżej rozegranie.
  const isFirst = events
    .slice(reception + 1, index)
    .every((event) => isAction(event, 'setting'));
  const quality = receptionQuality(events[reception]);
  return isFirst && quality ? `${quality}_reception` : 'counter';
}

// Kto grał w secie: szóstka, libero, zmiany, które zadziałały, i osoby ze zdarzeniami.
function participants({ config, timeline }: StatsMatch['sets'][number], replay: SetReplay): Set<Id> {
  const ids = new Set<Id>(config ? activePlayers(config) : []);
  for (const entry of timeline) {
    if (entry.kind === 'event' && entry.playerId !== 'team') {
      ids.add(entry.playerId);
    } else if (entry.kind === 'substitution' && !replay.substitutionProblems.has(entry.id)) {
      ids.add(entry.inId);
    }
  }
  return ids;
}

export function computeAdvancedStats(matches: StatsMatch[]): AdvancedStats {
  const base = computeStats(matches.flatMap(({ sets }) => sets));
  const team = emptyAdvancedLine(base.total);
  const players: AdvancedStats['players'] = new Map();
  const rotations = new Map<Rotation | null, { sideOut: Ratio; ownServe: Ratio }>(
    ROTATIONS.map((rotation) => [rotation, { sideOut: emptyRatio(), ownServe: emptyRatio() }])
  );
  const stats: AdvancedStats = {
    players,
    team,
    sideOut: emptyRatio(),
    ownServe: emptyRatio(),
    sideOutAfterGood: emptyRatio(),
    sideOutAfterBad: emptyRatio(),
    rotations: [],
    ralliesWithoutPoint: 0,
    ralliesWithoutServer: 0,
    extraPoints: 0,
    corrections: base.corrections,
  };

  function playerLine(id: Id) {
    let line = players.get(id);
    if (!line) {
      line = { ...emptyAdvancedLine(base.lines.get(id)), roles: [] };
      players.set(id, line);
    }
    return line;
  }

  function countRally(
    rally: Rally,
    replay: SetReplay,
    { config }: StatsMatch['sets'][number],
    chosenRoles: RoleChoices
  ) {
    const { contexts } = replay;
    const events = gameEvents(rally);
    const { servingTeam } = rally;
    // Przy podwójnym punkcie o wygranej akcji decyduje pierwszy.
    const scoring = events.find(({ id }) => contexts.get(id)?.point);
    const winner = scoring ? contexts.get(scoring.id)!.point : null;

    const points = events.filter(({ id }) => contexts.get(id)?.point).length;
    stats.extraPoints += Math.max(0, points - 1);

    if (!winner) {
      stats.ralliesWithoutPoint += 1;
    } else if (!servingTeam) {
      stats.ralliesWithoutServer += 1;
    } else {
      const kind = servingTeam === 'us' ? 'ownServe' : 'sideOut';
      // Ta sama rotacja, w której liczy się punkt w statystykach podstawowych.
      const { rotation } = contexts.get(scoring!.id)!;
      const inRotation = rotations.get(rotation) ?? { sideOut: emptyRatio(), ownServe: emptyRatio() };
      rotations.set(rotation, inRotation);
      addTry(stats[kind], winner === 'us');
      addTry(inRotation[kind], winner === 'us');
      const quality = receptionQuality(events.find((event) => isAction(event, 'reception')));
      if (quality) {
        addTry(
          quality === 'good' ? stats.sideOutAfterGood : stats.sideOutAfterBad,
          winner === 'us'
        );
      }
    }

    const parts = rallyParts(rally, replay, config, chosenRoles);
    events.forEach((event) => {
      if (event.kind !== 'event') {
        return;
      }
      const lines =
        event.playerId === 'team' ? [team] : [team, playerLine(event.playerId)];
      const context = contexts.get(event.id)!;
      const { point } = context;
      const { isBreak, isServeWon, isAssist, attackPhase: phase, settingTarget, reception } =
        parts.get(event.id)!;

      for (const line of lines) {
        line.breakPoints += isBreak ? 1 : 0;
        line.servesWon += isServeWon ? 1 : 0;
        line.assists += isAssist ? 1 : 0;
        if (event.actionId === 'setting') {
          line.settingList.push({ isError: event.resultId === 'error', target: settingTarget });
        }
        if (reception) {
          line.receptionList.push(reception);
        }
        if (phase) {
          line.attackList.push({
            phase,
            zone: attackZone(event, context, chosenRoles, config),
            rotation: context.rotation,
            outcome: point,
          });
          const count = line.attacks[phase];
          count.attempts += 1;
          count.points += point === 'us' ? 1 : 0;
          count.lost += point === 'opponent' ? 1 : 0;
        }
      }
    });
  }

  for (const { sets } of matches) {
    const inMatch = new Set<Id>();
    let isPlayed = false;
    for (const set of sets) {
      const replay = replaySet(set);
      const rallies = replay.rallies.filter((rally) => gameEvents(rally).length > 0);
      if (rallies.length === 0) {
        continue; // sam skonfigurowany set nie jest jeszcze rozegrany
      }
      isPlayed = true;
      team.sets += 1;
      const chosenRoles = rolesInSet(set);
      for (const id of participants(set, replay)) {
        const line = playerLine(id);
        const role = chosenRoles[id];
        line.sets += 1;
        inMatch.add(id);
        if (role && !line.roles.includes(role)) {
          line.roles.push(role);
        }
      }
      for (const rally of rallies) {
        countRally(rally, replay, set, chosenRoles);
      }
    }
    team.matches += isPlayed ? 1 : 0;
    for (const id of inMatch) {
      playerLine(id).matches += 1;
    }
  }

  stats.rotations = [...rotations].map(([rotation, ratios]) => ({ rotation, ...ratios }));
  return stats;
}
