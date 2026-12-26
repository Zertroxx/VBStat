// Zapis meczów w bazie: numer zmiany, kto edytuje, skład i dostęp
// (docs/BAZA.md, punkty 3 i 6).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readMatch, serializeMatch } from '../../src/storage/matchFormat';
import type { Match } from '../../src/types';
import { newId } from '../../src/utils/ids';
import type { Id } from '../../src/utils/ids';
// Wzorcowy mecz w obecnym formacie, z historią cofania.
import fixture from '../fixtures/match-v12.json';
import { createTestDatabase } from './testDatabase';
import type { TestDatabase } from './testDatabase';

const [ADMIN, STATS, OTHER_STATS] = [newId(), newId(), newId()];
const [HOME, LAPTOP] = [newId(), newId()]; // dwie przeglądarki
const [BLUES, STRANGER] = [newId(), newId()];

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
  for (const { id, name, number } of MATCH.players) {
    await db.as(ADMIN, 'select public.add_player($1, $2, $3, $4)', [id, REDS, name, number]);
  }
  await db.as(ADMIN, `select public.add_player($1, $2, 'Obcy', 7)`, [STRANGER, BLUES]);
  await db.owner(
    'insert into public.team_statisticians (user_id, team_id) values ($1, $2), ($3, $4)',
    [STATS, REDS, OTHER_STATS, BLUES]
  );
});
afterEach(() => db.reset());

async function save(user: Id, match: Match, base: number | null = null, editor = HOME) {
  const [row] = await db.as(user, 'select public.save_match($1::jsonb, $2, $3) as revision', [
    serializeMatch(match), editor, base,
  ]);
  return row.revision;
}

async function claim(user: Id, editor: Id, takeOver = false) {
  const [row] = await db.as(user, 'select public.claim_match($1, $2, $3) as ok', [
    MATCH.id, editor, takeOver,
  ]);
  return row.ok;
}

async function stored(user: Id = ADMIN) {
  const rows = await db.as(user, 'select *, played_on::text as day from public.matches');
  return rows[0];
}

const renamed = (opponent: string): Match => ({ ...MATCH, opponent });

describe('dokument', () => {
  it('po odczycie z bazy mecz jest taki sam, tylko bez historii cofania', async () => {
    expect(MATCH.sets.some(({ undo }) => undo.length > 0)).toBe(true);
    expect(await save(STATS, MATCH)).toBe(1);
    const row = await stored(STATS);
    const result = readMatch(JSON.stringify(row.document));
    expect(result).toMatchObject({ kind: 'match', skipped: 0 });
    expect(result.kind === 'match' && result.match).toEqual({
      ...MATCH,
      sets: MATCH.sets.map((set) => ({ ...set, undo: [] })),
    });
  });

  it('data, przeciwnik, wersje i skład pochodzą z dokumentu', async () => {
    await save(STATS, MATCH);
    expect(await stored()).toMatchObject({
      team_id: REDS,
      day: MATCH.date,
      opponent: MATCH.opponent,
      format_version: fixture.formatVersion,
      rules_version: MATCH.rulesVersion,
      is_shared: false,
      updated_by: STATS,
    });
    await save(STATS, { ...MATCH, date: null, opponent: null, players: MATCH.players.slice(1) }, 1);
    expect(await stored()).toMatchObject({ day: null, opponent: null, revision: 2 });
    expect(await db.as(STATS, 'select * from public.match_players')).toHaveLength(
      MATCH.players.length - 1
    );
  });

  it('nazwy i numery w składzie zostają z dnia meczu', async () => {
    const [{ id, name }] = MATCH.players;
    await save(STATS, MATCH);
    await db.as(ADMIN, `update public.players set name = 'Nowa nazwa' where id = $1`, [id]);
    expect(
      await db.as(STATS, 'select name from public.match_players where player_id = $1', [id])
    ).toEqual([{ name }]);
  });

  it.each([
    ['pusty', '{}'],
    ['bez setów', JSON.stringify({ formatVersion: 11, match: { ...MATCH, sets: null } })],
    ['bez wersji', JSON.stringify({ match: MATCH })],
  ])('niepoprawny zapis jest odrzucany: %s', async (_, document) => {
    await expect(
      db.as(STATS, 'select public.save_match($1::jsonb, $2)', [document, HOME])
    ).rejects.toThrow();
    expect(await stored()).toBeUndefined();
  });
});

describe('numer zmiany', () => {
  it('rośnie z każdym zapisem', async () => {
    expect(await save(STATS, MATCH)).toBe(1);
    expect(await save(STATS, renamed('A'), 1)).toBe(2);
    expect(await save(STATS, renamed('B'), 2)).toBe(3);
  });

  it('starsza wersja nie nadpisuje nowszej', async () => {
    await save(STATS, MATCH);
    await save(STATS, renamed('Nowszy'), 1);
    await expect(save(STATS, renamed('Stary'), 1)).rejects.toMatchObject({ code: 'PT409' });
    await expect(save(STATS, renamed('Stary'), null)).rejects.toMatchObject({ code: 'PT409' });
    await expect(save(STATS, renamed('Z przyszłości'), 9)).rejects.toMatchObject({ code: 'PT409' });
    expect(await stored()).toMatchObject({ opponent: 'Nowszy', revision: 2 });
  });

  it('ten sam zapis wysłany drugi raz nie jest konfliktem', async () => {
    expect(await save(STATS, MATCH)).toBe(1);
    expect(await save(STATS, MATCH)).toBe(1);
    expect(await save(STATS, renamed('A'), 1)).toBe(2);
    expect(await save(STATS, renamed('A'), 1)).toBe(2);
  });

  it('usunięty mecz nie wraca sam', async () => {
    await save(STATS, MATCH);
    await db.as(ADMIN, 'delete from public.matches where id = $1', [MATCH.id]);
    await expect(save(STATS, renamed('A'), 1)).rejects.toMatchObject({ code: 'PT404' });
    expect(await save(STATS, MATCH)).toBe(1); // świadomie jako nowy
  });
});

describe('kto edytuje', () => {
  it('druga przeglądarka nie zapisze, dopóki nie przejmie edycji', async () => {
    await save(STATS, MATCH);
    await expect(save(ADMIN, renamed('A'), 1, LAPTOP)).rejects.toMatchObject({ code: 'PT423' });
    expect(await claim(ADMIN, LAPTOP)).toBe(false);
    expect(await claim(ADMIN, LAPTOP, true)).toBe(true);
    expect(await save(ADMIN, renamed('A'), 1, LAPTOP)).toBe(2);
    await expect(save(STATS, renamed('B'), 2, HOME)).rejects.toMatchObject({ code: 'PT423' });
    expect(await stored()).toMatchObject({ opponent: 'A', editor_user: ADMIN });
  });

  it('po zakończeniu edycji może zacząć ktoś inny, a cudzej nie da się zakończyć', async () => {
    await save(STATS, MATCH);
    await db.as(ADMIN, 'select public.release_match($1, $2)', [MATCH.id, LAPTOP]);
    expect(await claim(ADMIN, LAPTOP)).toBe(false);
    await db.as(STATS, 'select public.release_match($1, $2)', [MATCH.id, HOME]);
    expect(await claim(ADMIN, LAPTOP)).toBe(true);
    expect(await claim(ADMIN, LAPTOP)).toBe(true);
  });

  it('przejęcie nie zmienia meczu ani numeru', async () => {
    await save(STATS, MATCH);
    const before = await stored();
    await claim(ADMIN, LAPTOP, true);
    expect(await stored()).toEqual({ ...before, editor_id: LAPTOP, editor_user: ADMIN });
  });
});

describe('dostęp', () => {
  it('bez logowania nie da się nic', async () => {
    await save(STATS, MATCH);
    for (const table of ['matches', 'match_players']) {
      await expect(db.anonymous(`select * from public.${table}`)).rejects.toThrow(DENIED);
      await expect(db.anonymous(`delete from public.${table}`)).rejects.toThrow(DENIED);
    }
    await expect(
      db.anonymous('select public.save_match($1::jsonb, $2)', [serializeMatch(MATCH), HOME])
    ).rejects.toThrow(DENIED);
    await expect(
      db.anonymous('select public.claim_match($1, $2, true)', [MATCH.id, HOME])
    ).rejects.toThrow(DENIED);
    await expect(
      db.anonymous('select public.release_match($1, $2)', [MATCH.id, HOME])
    ).rejects.toThrow(DENIED);
  });

  it('statystyk innej drużyny nie widzi meczu i nic z nim nie zrobi', async () => {
    await save(STATS, MATCH);
    expect(await stored(OTHER_STATS)).toBeUndefined();
    expect(await db.as(OTHER_STATS, 'select * from public.match_players')).toEqual([]);
    await expect(save(OTHER_STATS, renamed('A'), 1)).rejects.toThrow('Brak dostępu');
    await expect(claim(OTHER_STATS, LAPTOP, true)).rejects.toMatchObject({ code: 'PT404' });
    await db.as(OTHER_STATS, 'select public.release_match($1, $2)', [MATCH.id, HOME]);
    expect(await stored()).toMatchObject({ editor_id: HOME });
    // Nie przejmie go też, podając w dokumencie własną drużynę.
    const stolen: Match = { ...MATCH, team: { id: BLUES, name: 'Niebiescy' }, players: [] };
    await expect(save(OTHER_STATS, stolen, 1)).rejects.toThrow('Brak dostępu do tego meczu');
    await expect(save(OTHER_STATS, stolen)).rejects.toThrow('Brak dostępu do tego meczu');
  });

  it('mecz zapisuje się tylko funkcją, a bezpośrednio zmienia tylko udostępnienie', async () => {
    await save(STATS, MATCH);
    await expect(db.as(ADMIN, 'update public.matches set revision = 9')).rejects.toThrow(DENIED);
    await expect(db.as(ADMIN, `update public.matches set document = '{}'`)).rejects.toThrow(DENIED);
    await expect(db.as(ADMIN, 'delete from public.match_players')).rejects.toThrow(DENIED);
    await expect(
      db.as(ADMIN, 'select private.save_match_players($1, $2::jsonb)', [MATCH.id, '[]'])
    ).rejects.toThrow(DENIED);
    const share = 'update public.matches set is_shared = true returning is_shared';
    expect(await db.as(OTHER_STATS, share)).toEqual([]);
    expect(await db.as(STATS, share)).toEqual([{ is_shared: true }]);
  });

  it('zapis zostawia udostępnienie, a zmiana drużyny je cofa', async () => {
    await save(ADMIN, MATCH);
    await db.as(ADMIN, 'update public.matches set is_shared = true');
    await save(ADMIN, renamed('A'), 1);
    expect(await stored()).toMatchObject({ is_shared: true });
    await save(ADMIN, { ...MATCH, team: { id: BLUES, name: 'Niebiescy' } }, 2);
    expect(await stored()).toMatchObject({ team_id: BLUES, is_shared: false });
  });

  it('usuwa tylko admin, razem ze składem', async () => {
    await save(STATS, MATCH);
    expect(await db.as(STATS, 'delete from public.matches returning id')).toEqual([]);
    expect(await db.as(ADMIN, 'delete from public.matches returning id')).toHaveLength(1);
    expect(await db.owner('select * from public.match_players')).toEqual([]);
  });
});

describe('lista meczów', () => {
  const list = (user: Id) =>
    db.as(user, 'select *, played_on::text as day from public.match_list order by played_on');

  it('ma dane meczu i wyniki setów, ale bez dokumentu', async () => {
    await save(STATS, MATCH);
    const [row] = await list(STATS);
    expect(row).toMatchObject({
      id: MATCH.id,
      team_id: REDS,
      team_name: MATCH.team.name,
      day: MATCH.date,
      opponent: MATCH.opponent,
      sets: MATCH.sets.map(({ status, officialScore }) => ({ status, officialScore })),
      revision: 1,
      is_shared: false,
      editor_id: HOME,
      editor_user: STATS,
    });
    expect(row).not.toHaveProperty('document');
    // Zmiana drużyny lub meczu od razu widoczna, a nazwa drużyny zostaje z dnia meczu.
    await db.owner(`update public.teams set name = 'Nowa nazwa' where id = $1`, [REDS]);
    await save(STATS, renamed('A'), 1);
    expect((await list(STATS))[0]).toMatchObject({
      opponent: 'A', revision: 2, team_name: MATCH.team.name,
    });
  });

  it('mecz bez daty, przeciwnika i setów też jest na liście', async () => {
    await save(STATS, { ...MATCH, date: null, opponent: null, sets: [] });
    expect(await list(STATS)).toMatchObject([{ day: null, opponent: null, sets: [] }]);
  });

  it('każdy widzi tylko mecze swoich drużyn, a admin wszystkie', async () => {
    const blue: Match = {
      ...MATCH, id: newId(), date: '2026-12-21', team: { id: BLUES, name: 'Niebiescy' }, players: [],
    };
    await save(STATS, MATCH);
    await save(OTHER_STATS, blue);
    const ids = async (user: Id) => (await list(user)).map(({ id }) => id);
    expect(await ids(STATS)).toEqual([MATCH.id]);
    expect(await ids(OTHER_STATS)).toEqual([blue.id]);
    expect(await ids(ADMIN)).toEqual([MATCH.id, blue.id]);
    const noTeams = newId();
    await db.owner('insert into auth.users (id) values ($1)', [noTeams]);
    expect(await ids(noTeams)).toEqual([]);
    await expect(db.anonymous('select * from public.match_list')).rejects.toThrow(DENIED);
  });

  it('jest tylko do odczytu, także dla admina', async () => {
    await save(STATS, MATCH);
    for (const change of [
      'delete from public.match_list',
      'update public.match_list set is_shared = true',
      `insert into public.match_list (id) values ('${newId()}')`,
    ]) {
      await expect(db.as(ADMIN, change)).rejects.toThrow(DENIED);
    }
  });
});

describe('powiązania', () => {
  const stranger = { id: STRANGER, name: 'Obcy', number: 7, isActive: true };

  it('statystyk nie doda do składu osoby spoza swoich drużyn, a admin może', async () => {
    const mixed: Match = { ...MATCH, players: [...MATCH.players, stranger] };
    await expect(save(STATS, mixed)).rejects.toThrow('której nie ma w Twoich drużynach');
    expect(await stored()).toBeUndefined();
    await save(ADMIN, mixed);
    // Kto już jest w meczu, nie blokuje kolejnych zapisów statystyka.
    expect(await save(STATS, { ...mixed, opponent: 'A' }, 1)).toBe(2);
  });

  it('osoby, której nie ma w bazie, nie zapisze nawet admin', async () => {
    const unknown = { ...stranger, id: newId() };
    await expect(save(ADMIN, { ...MATCH, players: [unknown] })).rejects.toMatchObject({
      code: '23503',
    });
  });

  it('drużyny i zawodnika z meczem nie da się usunąć, a po usunięciu meczu już tak', async () => {
    await save(STATS, MATCH);
    const player = MATCH.players[0].id;
    await expect(db.as(ADMIN, 'delete from public.teams where id = $1', [REDS])).rejects.toMatchObject({ code: '23503' });
    await expect(db.as(ADMIN, 'delete from public.players where id = $1', [player])).rejects.toMatchObject({ code: '23503' });
    await db.as(ADMIN, 'delete from public.matches');
    await db.as(ADMIN, 'delete from public.players where id = $1', [player]);
    await db.as(ADMIN, 'delete from public.teams where id = $1', [REDS]);
  });

  it('usunięcie konta nie usuwa jego meczów', async () => {
    await save(STATS, MATCH);
    await db.loginSystem('delete from auth.users where id = $1', [STATS]);
    expect(await stored()).toMatchObject({ editor_user: null, updated_by: null, revision: 1 });
  });
});
