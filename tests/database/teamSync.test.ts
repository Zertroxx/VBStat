// Zmiany z ekranu drużyn wykonane w prawdziwej bazie: każdy krok musi być
// dozwolony, a wynik taki, jaki pokazał ekran.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addMembers,
  addTeam,
  changePlayer,
  changeTeam,
  periodsOverlap,
  removeMember,
  removeTeam,
  setPeriods,
} from '../../src/domain/teamEdits';
import type { Period } from '../../src/domain/teamEdits';
import { planTeamChanges } from '../../src/domain/teamSync';
import type { StoredTeamData, TeamChange } from '../../src/domain/teamSync';
import type { TeamData } from '../../src/types';
import { newId } from '../../src/utils/ids';
import type { Id } from '../../src/utils/ids';
import { createTestDatabase } from './testDatabase';
import type { TestDatabase } from './testDatabase';

const [ADMIN, STATS] = [newId(), newId()];
const [REDS, BLUES, OLA, EWA] = [newId(), newId(), newId(), newId()];

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
}, 60_000);
afterAll(() => db.close());

beforeEach(async () => {
  await db.begin();
  await db.owner('insert into auth.users (id) values ($1), ($2)', [ADMIN, STATS]);
  await db.owner('update public.accounts set is_admin = true where user_id = $1', [ADMIN]);
  let data: TeamData = { teams: [], players: [], memberships: [] };
  data = addTeam(addTeam(data, REDS, 'Czerwoni'), BLUES, 'Niebiescy');
  data = addMembers(data, REDS, [{ playerId: OLA, name: 'Ola', number: 1 }, { playerId: EWA, name: 'Ewa', number: 2 }], null);
  data = addMembers(data, BLUES, [{ playerId: EWA, name: '', number: 3 }], '2026-01-01');
  await apply(ADMIN, data);
  await db.owner('insert into public.team_statisticians (user_id, team_id) values ($1, $2)', [STATS, REDS]);
});
afterEach(() => db.reset());

async function load(): Promise<StoredTeamData> {
  const named = 'id, name, is_archived as "isArchived"';
  return {
    teams: await db.owner(`select ${named} from public.teams`),
    players: await db.owner(`select ${named} from public.players`),
    memberships: await db.owner(
      `select id, player_id as "playerId", team_id as "teamId", number,
        starts_on::text as "from", ends_on::text as "to" from public.memberships`
    ),
  } as unknown as StoredTeamData;
}

// To samo, co wysyła src/database/remoteTeams.ts, zapisane w SQL.
function run(user: Id, change: TeamChange) {
  switch (change.kind) {
    case 'addTeam':
      return db.as(user, 'insert into public.teams (id, name, is_archived) values ($1, $2, $3)', [change.team.id, change.team.name, change.team.isArchived]);
    case 'changeTeam':
      return db.as(user, 'update public.teams set name = $2, is_archived = $3 where id = $1 returning id', [change.team.id, change.team.name, change.team.isArchived]);
    case 'removeTeam':
      return db.as(user, 'delete from public.teams where id = $1 returning id', [change.id]);
    case 'addPlayer':
      return db.as(user, 'select public.add_player($1, $2, $3, $4, $5)', [change.player.id, change.membership.teamId, change.player.name, change.membership.number, change.membership.from]);
    case 'changePlayer':
      return db.as(user, 'update public.players set name = $2, is_archived = $3 where id = $1 returning id', [change.player.id, change.player.name, change.player.isArchived]);
    case 'removePlayer':
      return db.as(user, 'delete from public.players where id = $1 returning id', [change.id]);
    case 'addPeriod': {
      const { playerId, teamId, number, from, to } = change.membership;
      return db.as(user, 'insert into public.memberships (player_id, team_id, number, starts_on, ends_on) values ($1, $2, $3, $4, $5) returning id', [playerId, teamId, number, from, to]);
    }
    case 'changePeriod':
      return db.as(user, 'update public.memberships set number = $2, starts_on = $3, ends_on = $4 where id = $1 returning id', [change.id, change.period.number, change.period.from, change.period.to]);
    case 'removePeriod':
      return db.as(user, 'delete from public.memberships where id = $1 returning id', [change.id]);
  }
}

async function apply(user: Id, next: TeamData) {
  const changes = planTeamChanges(await load(), next);
  for (const change of changes) {
    // Dodanie drużyny niczego nie zwraca, a reszta potwierdza zmieniony wiersz.
    expect(await run(user, change), change.kind).toHaveLength(change.kind === 'addTeam' ? 0 : 1);
  }
  expect(simplify(await load())).toEqual(simplify(next));
  return changes.map(({ kind }) => kind);
}

const simplify = ({ teams, players, memberships }: TeamData) =>
  [
    ...teams.map((team) => `drużyna ${team.id} ${team.name} ${team.isArchived}`),
    ...players.map((player) => `zawodnik ${player.id} ${player.name} ${player.isArchived}`),
    ...memberships.map((m) => `okres ${m.playerId} ${m.teamId} ${m.number} ${m.from} ${m.to}`),
  ].toSorted();

const period = (number: number, from: string | null, to: string | null): Period => ({ number, from, to });

describe('zmiany z ekranu drużyn', () => {
  it('bez zmian nie wysyła niczego', async () => {
    expect(planTeamChanges(await load(), await load())).toEqual([]);
  });

  it('admin zmienia drużyny i zawodników', async () => {
    let data: TeamData = await load();
    data = changeTeam(data, REDS, { name: 'Bordowi', isArchived: true });
    data = changePlayer(data, OLA, { name: 'Ola K.' });
    expect(await apply(ADMIN, data)).toEqual(['changeTeam', 'changePlayer']);
    expect(await apply(ADMIN, addTeam(await load(), newId(), 'TEST'))).toEqual(['addTeam']);
  });

  it('admin usuwa osobę z jednej drużyny, na stałe i całą drużynę', async () => {
    expect(await apply(ADMIN, removeMember(await load(), REDS, EWA))).toEqual(['removePeriod']);
    expect(await apply(ADMIN, removeMember(await load(), REDS, OLA))).toEqual(['removePlayer']);
    expect(await apply(ADMIN, removeTeam(await load(), BLUES))).toEqual(['removeTeam']);
  });

  it('statystyk dodaje osoby i zmienia numer od wybranego dnia', async () => {
    const added = addMembers(await load(), REDS, [{ playerId: newId(), name: 'Iga', number: 9 }], '2026-12-01');
    expect(await apply(STATS, added)).toEqual(['addPlayer']);
    const changed = setPeriods(await load(), REDS, OLA, [period(1, null, '2026-06-30'), period(7, '2026-07-01', null)]);
    expect(await apply(STATS, changed)).toEqual(['changePeriod', 'addPeriod']);
    expect(await apply(STATS, setPeriods(await load(), REDS, OLA, [period(7, null, null)]))).toEqual(['removePeriod', 'changePeriod']);
  });

  it('dowolna zmiana okresów przechodzi bez nakładania w trakcie', async () => {
    // Powtarzalne losowanie.
    let seed = 7;
    const random = (limit: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * limit);
    };
    const day = (index: number) => `2026-01-${String(index + 1).padStart(2, '0')}`;
    function randomPeriods(): Period[] {
      const result: Period[] = [];
      const count = 1 + random(4);
      for (let tries = 0; result.length < count && tries < 60; tries += 1) {
        const from = random(30);
        const next = period(random(5), random(8) === 0 ? null : day(from), random(8) === 0 ? null : day(Math.min(29, from + random(8))));
        if (!result.some((item) => periodsOverlap(item, next))) {
          result.push(next);
        }
      }
      return result;
    }
    for (let round = 0; round < 150; round += 1) {
      await apply(STATS, setPeriods(await load(), REDS, OLA, randomPeriods()));
    }
  }, 60_000);
});
