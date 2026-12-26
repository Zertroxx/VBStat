// Statystyki z wybranych setów: same liczby, bez procentów (KONCEPCJA, punkt 11.1).
// Punkty, rotacje i rodzaj ataku pochodzą z replay.ts, więc nie ma tu drugiego
// sposobu ich liczenia.
import { actionTypes, attackTypes } from '../data/mockData';
import type { ActionId, AttackTypeId } from '../data/mockData';
import type { PlayerRole } from '../data/roles';
import type { MatchSet, Rotation, Score, TeamSide } from '../types';
import type { Id } from '../utils/ids';
import { replaySet } from './replay';
import { rolesInSet } from './roles';
import { ROTATIONS } from './rotation';
import { sumScores } from './scoring';

// Liczby jednej osoby, zdarzeń przypisanych drużynie albo wszystkich razem.
export interface StatLine {
  points: Score; // zdobyte (us) i stracone (opponent)
  results: Record<ActionId, Record<string, number>>; // rodzaj → wynik → ile razy
  attackTypes: Record<AttackTypeId, number>;
}

// Rola, zdarzenia osób bez roli albo przypisane drużynie.
export type RoleKey = PlayerRole | 'none' | 'team';

export interface MatchStats {
  lines: Map<Id | 'team', StatLine>; // tylko osoby z zapisanym zdarzeniem
  // Suma według ról. Rola należy do seta, więc osoba może mieć kilka.
  roles: Map<RoleKey, { line: StatLine; people: Map<Id, StatLine> }>;
  total: StatLine;
  rotations: { rotation: Rotation | null; points: Score }[]; // null: set bez konfiguracji
  opponent: Score; // us: błędy przeciwnika, opponent: jego punkty
  corrections: Score; // ręczne korekty wyniku, poza zawodnikami i rotacjami
  score: Score; // wynik z historii, razem z korektami
}

const ZERO: Score = { us: 0, opponent: 0 };

export function emptyLine(): StatLine {
  return {
    points: { ...ZERO },
    results: Object.fromEntries(
      actionTypes.map(({ id, results }) => [
        id,
        Object.fromEntries(results.map((result) => [result.id, 0])),
      ])
    ) as StatLine['results'],
    attackTypes: Object.fromEntries(attackTypes.map(({ id }) => [id, 0])) as Record<
      AttackTypeId,
      number
    >,
  };
}

export function countAction(line: StatLine, actionId: ActionId): number {
  return Object.values(line.results[actionId]).reduce((sum, count) => sum + count, 0);
}

export function computeStats(sets: Pick<MatchSet, 'id' | 'config' | 'timeline' | 'roles'>[]): MatchStats {
  const lines: MatchStats['lines'] = new Map();
  const roles: MatchStats['roles'] = new Map();
  const total = emptyLine();
  const rotations = new Map<Rotation | null, Score>(
    ROTATIONS.map((rotation) => [rotation, { ...ZERO }])
  );
  const opponent = { ...ZERO };
  let corrections = ZERO;
  let score = ZERO;

  function addRotationPoint(rotation: Rotation | null, point: TeamSide) {
    const points = rotations.get(rotation) ?? { ...ZERO };
    points[point] += 1;
    rotations.set(rotation, points);
  }

  for (const set of sets) {
    const replay = replaySet(set);
    const chosenRoles = rolesInSet(set);
    corrections = sumScores(corrections, replay.corrections);
    score = sumScores(score, replay.score);

    for (const entry of set.timeline) {
      const context = replay.contexts.get(entry.id);
      if (!context || (entry.kind !== 'event' && entry.kind !== 'opponent')) {
        continue; // korekta ręczna
      }
      const { point, rotation, attackType } = context;
      if (point) {
        addRotationPoint(rotation, point);
      }
      if (entry.kind === 'opponent') {
        if (point) {
          opponent[point] += 1;
        }
        continue;
      }

      const line = lines.get(entry.playerId) ?? emptyLine();
      lines.set(entry.playerId, line);
      const key = entry.playerId === 'team' ? 'team' : (chosenRoles[entry.playerId] ?? 'none');
      const role = roles.get(key) ?? { line: emptyLine(), people: new Map() };
      roles.set(key, role);
      const targets = [line, role.line, total];
      if (entry.playerId !== 'team') {
        const person = role.people.get(entry.playerId) ?? emptyLine();
        role.people.set(entry.playerId, person);
        targets.push(person);
      }
      for (const target of targets) {
        target.results[entry.actionId][entry.resultId] += 1;
        if (point) {
          target.points[point] += 1;
        }
        if (attackType) {
          target.attackTypes[attackType] += 1;
        }
      }
    }
  }

  return {
    lines,
    roles,
    total,
    rotations: [...rotations].map(([rotation, points]) => ({ rotation, points })),
    opponent,
    corrections,
    score,
  };
}
