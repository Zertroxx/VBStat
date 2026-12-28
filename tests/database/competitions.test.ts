// Rozgrywki: kto nimi zarządza, przypisanie meczu, lista, link i kopia
// (docs/BAZA.md, punkty 1, 2 i 5).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readMatch, serializeMatch } from '../../src/storage/matchFormat';
import type { Match } from '../../src/types';
import { newId } from '../../src/utils/ids';
import type { Id } from '../../src/utils/ids';
import oldText from '../fixtures/match-v14.json?raw';
import fixture from '../fixtures/match-v15.json';
import { createTestDatabase } from './testDatabase';
import type { Rows, TestDatabase } from './testDatabase';

const [ADMIN, STATS, OTHER_STATS] = [newId(), newId(), newId()];
const BLUES = newId();
const [LEAGUE, CUP] = [newId(), newId()]; // Czerwonych i Niebieskich
const DENIED = /permission denied|row-level security/;

const read = readMatch(JSON.stringify(fixture));
if (read.kind !== 'match') {
  throw new Error('Nie da się odczytać wzorcowego meczu.');
}
const MATCH: Match = read.match;
const REDS = MATCH.team.id;

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
}, 60_000);
afterAll(() => db.close());

beforeEach(async () => {
  await db.begin();
  await db.owner('insert into auth.users (id) values ($1), ($2), ($3)', [ADMIN, STATS, OTHER_STATS]);
  await db.owner('update public.accounts set is_admin = true where user_id = $1', [ADMIN]);
  await db.owner(`insert into public.teams (id, name) values ($1, 'Czerwoni'), ($2, 'Niebiescy')`, [
    REDS, BLUES,
  ]);
  await db.owner(
    'insert into public.team_statisticians (user_id, team_id) values ($1, $2), ($3, $4)',
    [STATS, REDS, OTHER_STATS, BLUES]
  );
  for (const { id, name, number } of MATCH.players) {
    await db.as(ADMIN, 'select public.add_player($1, $2, $3, $4)', [id, REDS, name, number]);
  }
  await db.owner(
    `insert into public.competitions (id, team_id, name) values
      ($1, $2, 'Liga AAA'), ($3, $4, 'Turniej XYZ')`,
    [LEAGUE, REDS, CUP, BLUES]
  );
});
afterEach(() => db.reset());

const document = (competition: Match['competition'] = null) =>
  serializeMatch({ ...MATCH, competition });
const league = { id: LEAGUE, name: 'Liga AAA' };
const save = (data: string, base: number | null = null) =>
  db.as(STATS, 'select public.save_match($1::jsonb, $2, $3)', [data, STATS, base]);
const assigned = () => db.as(STATS, 'select competition_id from public.match_list');
const names = async (user: Id) =>
  (await db.as(user, 'select name from public.competitions order by name')).map(({ name }) => name);

describe('rozgrywki drużyny', () => {
  it('każdy widzi tylko rozgrywki swoich drużyn, a bez logowania żadnych', async () => {
    expect(await names(STATS)).toEqual(['Liga AAA']);
    expect(await names(OTHER_STATS)).toEqual(['Turniej XYZ']);
    expect(await names(ADMIN)).toEqual(['Liga AAA', 'Turniej XYZ']);
    await expect(db.anonymous('select * from public.competitions')).rejects.toThrow(DENIED);
  });

  it('statystyk dodaje, zmienia i kończy rozgrywki tylko w swojej drużynie', async () => {
    const add = 'insert into public.competitions (team_id, name) values ($1, $2)';
    await db.as(STATS, add, [REDS, 'Liga BBB']);
    await expect(db.as(STATS, add, [BLUES, 'Obca'])).rejects.toThrow(DENIED);
    await expect(db.as(STATS, add, [REDS, '  '])).rejects.toMatchObject({ code: '23514' });
    const change = `update public.competitions set name = 'Nowa', is_finished = true
      where id = $1 returning id`;
    expect(await db.as(STATS, change, [LEAGUE])).toHaveLength(1);
    expect(await db.as(STATS, change, [CUP])).toEqual([]);
    await expect(
      db.as(ADMIN, 'update public.competitions set team_id = $1', [BLUES])
    ).rejects.toThrow(DENIED);
  });

  it('usuwa tylko admin i tylko bez meczów', async () => {
    const remove = 'delete from public.competitions where id = $1 returning id';
    expect(await db.as(STATS, remove, [LEAGUE])).toEqual([]);
    await save(document(league));
    await expect(db.as(ADMIN, remove, [LEAGUE])).rejects.toMatchObject({ code: '23503' });
    expect(await db.as(ADMIN, remove, [CUP])).toHaveLength(1);
  });

  it('drużynę bez meczów można usunąć razem z rozgrywkami', async () => {
    await db.as(ADMIN, 'delete from public.teams where id = $1', [BLUES]);
    expect(await names(ADMIN)).toEqual(['Liga AAA']);
  });
});

describe('przypisanie meczu', () => {
  it('lista meczów podaje rozgrywki z dokumentu i ich zmianę', async () => {
    await save(document(league));
    expect(await assigned()).toEqual([{ competition_id: LEAGUE }]);
    await save(document(null), 1);
    expect(await assigned()).toEqual([{ competition_id: null }]);
  });

  it('mecz bez tego pola, czyli ze starszej aplikacji, zapisuje się jak dotąd', async () => {
    await save(oldText);
    expect(await assigned()).toEqual([{ competition_id: null }]);
  });

  it.each([
    ['innej drużyny', CUP],
    ['którego nie ma', newId()],
  ])('nie przyjmuje rozgrywek %s', async (_, id) => {
    await expect(save(document({ id, name: 'X' }))).rejects.toMatchObject({ code: '23503' });
  });
});

describe('przez link', () => {
  async function shared(data: string) {
    await save(data);
    await db.as(ADMIN, 'update public.matches set is_shared = true');
    const [{ code }] = await db.as(ADMIN, 'select public.renew_team_link($1) as code', [REDS]);
    const [row] = await db.anonymous('select public.shared_match($1, $2) as data', [code, MATCH.id]);
    return (row.data as { document: { match: Record<string, unknown> } }).document.match;
  }

  async function listed(data: string) {
    await save(data);
    await db.as(ADMIN, 'update public.matches set is_shared = true');
    const [{ code }] = await db.as(ADMIN, 'select public.renew_team_link($1) as code', [REDS]);
    const team = async () => {
      const [row] = await db.anonymous('select public.shared_team($1) as data', [code]);
      return (row.data as { matches: Record<string, unknown>[] }).matches;
    };
    return team;
  }

  it('lista meczów podaje rozgrywki z aktualną nazwą i czy mecz jest zakończony', async () => {
    const team = await listed(serializeMatch({ ...MATCH, competition: league, isFinished: true }));
    expect(await team()).toMatchObject([{ competition: league, isFinished: true }]);
    await db.as(ADMIN, "update public.competitions set name = 'Liga A' where id = $1", [LEAGUE]);
    expect(await team()).toMatchObject([{ competition: { id: LEAGUE, name: 'Liga A' } }]);
  });

  it('mecz bez rozgrywek i w toku, także starszy, ma na liście puste rozgrywki', async () => {
    const team = await listed(oldText);
    expect(await team()).toMatchObject([{ competition: null, isFinished: false }]);
  });

  it('mecz ma nazwę rozgrywek z zapisu', async () => {
    expect((await shared(document(league))).competition).toEqual(league);
  });

  it('starszy mecz nie dostaje nowego pola', async () => {
    expect(await shared(oldText)).not.toHaveProperty('competition');
  });
});

describe('kopia zapasowa', () => {
  type Backup = Record<string, Rows>;
  async function exportBackup(): Promise<Backup> {
    const [row] = await db.as(ADMIN, 'select public.export_backup()::text as backup');
    return JSON.parse(row.backup as string) as Backup;
  }
  async function restore(backup: unknown, apply = true) {
    const [row] = await db.as(ADMIN, 'select public.restore_backup($1::jsonb, $2) as plan', [
      JSON.stringify(backup), apply,
    ]);
    return row.plan as Record<string, { added: unknown[]; same: number; different: unknown[] }>;
  }
  const clear = async () => {
    for (const table of ['matches', 'team_statisticians', 'players', 'teams']) {
      await db.owner(`delete from public.${table}`);
    }
  };
  const all = () => db.owner('select * from public.competitions order by id');

  it('rozgrywki wracają razem z przypisanymi meczami', async () => {
    await save(document(league));
    await db.owner('update public.competitions set is_finished = true where id = $1', [CUP]);
    const before = await all();
    const backup = await exportBackup();
    await clear();
    const plan = await restore(backup);
    expect(plan.competitions.added).toHaveLength(2);
    expect(await all()).toEqual(before);
    expect(await assigned()).toEqual([{ competition_id: LEAGUE }]);
  });

  it('zmienione rozgrywki zostają i są na liście różnic', async () => {
    const backup = await exportBackup();
    await db.owner(`update public.competitions set name = 'Inna' where id = $1`, [LEAGUE]);
    const plan = await restore(backup);
    expect(plan.competitions).toMatchObject({ added: [], same: 1, different: [LEAGUE] });
    expect(await names(STATS)).toEqual(['Inna']);
  });

  it('starsza kopia, bez rozgrywek, nadal się odtwarza', async () => {
    await save(document());
    const backup = await exportBackup();
    delete backup.competitions;
    await clear();
    expect((await restore(backup)).competitions).toMatchObject({ added: [], same: 0 });
    expect(await assigned()).toEqual([{ competition_id: null }]);
  });
});
