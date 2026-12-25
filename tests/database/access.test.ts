// Uprawnienia sprawdzane bezpośrednio w bazie, z pominięciem aplikacji
// (docs/BAZA.md, punkt 6).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { newId } from '../../src/utils/ids';
import { createTestDatabase } from './testDatabase';
import type { TestDatabase } from './testDatabase';

const [ADMIN, STATS, OTHER_STATS, NOBODY] = [newId(), newId(), newId(), newId()];
const [REDS, BLUES] = [newId(), newId()];
// Ola gra tylko w Czerwonych, Iga tylko w Niebieskich, a Ewa w obu.
const [OLA, IGA, EWA] = [newId(), newId(), newId()];

const DENIED = /permission denied|row-level security/;

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
}, 60_000);
afterAll(() => db.close());

beforeEach(async () => {
  await db.begin();
  await db.owner('insert into auth.users (id) values ($1), ($2), ($3), ($4)', [
    ADMIN, STATS, OTHER_STATS, NOBODY,
  ]);
  await db.owner('update public.accounts set is_admin = true where user_id = $1', [ADMIN]);
  await db.owner(`insert into public.teams (id, name) values ($1, 'Czerwoni'), ($2, 'Niebiescy')`, [
    REDS, BLUES,
  ]);
  await db.owner(
    `insert into public.players (id, name) values ($1, 'Ola'), ($2, 'Iga'), ($3, 'Ewa')`,
    [OLA, IGA, EWA]
  );
  await db.owner(
    `insert into public.memberships (player_id, team_id, number, starts_on, ends_on) values
      ($1, $4, 1, '2026-01-01', '2026-06-30'), ($2, $5, 2, null, null),
      ($3, $4, 3, null, null), ($3, $5, 4, null, null)`,
    [OLA, IGA, EWA, REDS, BLUES]
  );
  await db.owner(
    'insert into public.team_statisticians (user_id, team_id) values ($1, $2), ($3, $4)',
    [STATS, REDS, OTHER_STATS, BLUES]
  );
});
afterEach(() => db.reset());

const TABLES = ['teams', 'players', 'memberships', 'accounts', 'team_statisticians'];

async function names(user: typeof ADMIN, table: 'teams' | 'players') {
  const rows = await db.as(user, `select name from public.${table} order by name`);
  return rows.map(({ name }) => name);
}

describe('bez uprawnień', () => {
  it.each(TABLES)('bez logowania nie da się nic zrobić z tabelą %s', async (table) => {
    await expect(db.anonymous(`select * from public.${table}`)).rejects.toThrow(DENIED);
    await expect(db.anonymous(`insert into public.${table} default values`)).rejects.toThrow(DENIED);
    await expect(db.anonymous(`delete from public.${table}`)).rejects.toThrow(DENIED);
  });

  it('bez logowania nie da się dodać zawodnika funkcją', async () => {
    await expect(
      db.anonymous(`select public.add_player($1, $2, 'Obcy', 9)`, [newId(), REDS])
    ).rejects.toThrow(DENIED);
  });

  it('konto bez przypisanej drużyny widzi tylko własny wiersz konta', async () => {
    for (const table of TABLES.filter((name) => name !== 'accounts')) {
      expect(await db.as(NOBODY, `select * from public.${table}`)).toEqual([]);
    }
    expect(await db.as(NOBODY, 'select * from public.accounts')).toEqual([
      { user_id: NOBODY, is_admin: false },
    ]);
    await expect(
      db.as(NOBODY, `select public.add_player($1, $2, 'Obcy', 9)`, [newId(), REDS])
    ).rejects.toThrow('Brak dostępu');
  });

  it('nowa tabela jest zamknięta, dopóki migracja jej nie otworzy', async () => {
    await db.owner('create table public.later (id int)');
    await expect(db.anonymous('select * from public.later')).rejects.toThrow(DENIED);
    await expect(db.as(ADMIN, 'select * from public.later')).rejects.toThrow(DENIED);
    await db.owner('create function public.later_fn() returns int language sql as $$ select 1 $$');
    await expect(db.anonymous('select public.later_fn()')).rejects.toThrow(DENIED);
  });

  it('każda tabela ma włączone reguły', async () => {
    const open = await db.owner(
      `select relname from pg_class where relnamespace = 'public'::regnamespace
        and relkind = 'r' and not relrowsecurity`
    );
    expect(open).toEqual([]);
  });
});

describe('statystyk', () => {
  it('widzi tylko swoją drużynę, jej zawodników i okresy', async () => {
    expect(await names(STATS, 'teams')).toEqual(['Czerwoni']);
    expect(await names(STATS, 'players')).toEqual(['Ewa', 'Ola']);
    const periods = await db.as(STATS, 'select distinct team_id from public.memberships');
    expect(periods).toEqual([{ team_id: REDS }]);
  });

  it('traci dostęp od razu po odebraniu drużyny', async () => {
    await db.as(ADMIN, 'delete from public.team_statisticians where user_id = $1', [STATS]);
    expect(await names(STATS, 'teams')).toEqual([]);
    expect(await names(STATS, 'players')).toEqual([]);
  });

  it('dodaje nową osobę do swojej drużyny, ale nie do cudzej', async () => {
    const id = newId();
    await db.as(STATS, `select public.add_player($1, $2, 'Nowa', 9, '2026-12-25')`, [id, REDS]);
    expect(await names(STATS, 'players')).toEqual(['Ewa', 'Nowa', 'Ola']);
    await expect(
      db.as(STATS, `select public.add_player($1, $2, 'Obca', 9)`, [newId(), BLUES])
    ).rejects.toThrow('Brak dostępu');
  });

  it('dodaje i poprawia okresy w swojej drużynie', async () => {
    await db.as(
      STATS,
      `insert into public.memberships (player_id, team_id, number, starts_on)
        values ($1, $2, 11, '2026-09-01')`,
      [OLA, REDS]
    );
    const changed = await db.as(
      STATS,
      `update public.memberships set number = 12 where player_id = $1 and number = 11 returning number`,
      [OLA]
    );
    expect(changed).toEqual([{ number: 12 }]);
  });

  it('nie rusza okresów w cudzej drużynie', async () => {
    await expect(
      db.as(STATS, 'insert into public.memberships (player_id, team_id, number) values ($1, $2, 8)', [
        OLA, BLUES,
      ])
    ).rejects.toThrow(DENIED);
    expect(
      await db.as(STATS, 'update public.memberships set number = 99 where team_id = $1 returning id', [BLUES])
    ).toEqual([]);
    expect(
      await db.as(STATS, 'delete from public.memberships where team_id = $1 returning id', [BLUES])
    ).toEqual([]);
  });

  it('nie dopisze osoby, której nie widzi, ani nie przeniesie okresu', async () => {
    await expect(
      db.as(STATS, 'insert into public.memberships (player_id, team_id, number) values ($1, $2, 8)', [
        IGA, REDS,
      ])
    ).rejects.toThrow(DENIED);
    await expect(
      db.as(STATS, 'update public.memberships set player_id = $1 where player_id = $2', [IGA, OLA])
    ).rejects.toThrow(DENIED);
  });

  it('usuwa zbędny okres, ale nie ostatni', async () => {
    await db.as(
      STATS,
      `insert into public.memberships (player_id, team_id, number, starts_on)
        values ($1, $2, 11, '2026-09-01')`,
      [OLA, REDS]
    );
    await db.as(STATS, 'delete from public.memberships where player_id = $1 and number = 11', [OLA]);
    await expect(
      db.as(STATS, 'delete from public.memberships where player_id = $1', [OLA])
    ).rejects.toThrow('usuwa tylko admin');
  });

  it('nie usunie wszystkich okresów osoby jednym poleceniem', async () => {
    await db.owner(
      `insert into public.memberships (player_id, team_id, number, starts_on)
        values ($1, $2, 11, '2026-09-01')`,
      [OLA, REDS]
    );
    await expect(
      db.as(STATS, 'delete from public.memberships where player_id = $1', [OLA])
    ).rejects.toThrow('usuwa tylko admin');
  });

  it('zmienia nazwę osoby tylko ze swojej drużyny', async () => {
    const rename = `update public.players set name = 'X' where id = $1 returning name`;
    expect(await db.as(STATS, rename, [OLA])).toEqual([{ name: 'X' }]);
    expect(await db.as(STATS, rename, [EWA])).toEqual([]); // gra też w Niebieskich
    expect(await db.as(STATS, rename, [IGA])).toEqual([]);
  });

  it('nie ukrywa zawodnika przed oglądającymi', async () => {
    await expect(
      db.as(STATS, 'update public.players set is_hidden = true where id = $1', [OLA])
    ).rejects.toThrow('tylko admin');
  });

  it('nie tworzy, nie zmienia i nie usuwa drużyn ani zawodników', async () => {
    await expect(db.as(STATS, `insert into public.teams (name) values ('X')`)).rejects.toThrow(DENIED);
    await expect(db.as(STATS, `insert into public.players (name) values ('X')`)).rejects.toThrow(DENIED);
    expect(await db.as(STATS, `update public.teams set name = 'X' returning id`)).toEqual([]);
    expect(await db.as(STATS, 'delete from public.teams returning id')).toEqual([]);
    expect(await db.as(STATS, 'delete from public.players returning id')).toEqual([]);
  });

  it('nie zmienia uprawnień, także swoich', async () => {
    expect(await db.as(STATS, 'update public.accounts set is_admin = true returning user_id')).toEqual([]);
    await expect(
      db.as(STATS, 'insert into public.team_statisticians (user_id, team_id) values ($1, $2)', [STATS, BLUES])
    ).rejects.toThrow(DENIED);
    expect(await db.as(STATS, 'delete from public.team_statisticians returning user_id')).toEqual([]);
    expect(await db.as(STATS, 'select user_id from public.accounts')).toEqual([{ user_id: STATS }]);
  });

  it('nie wyłączy zabezpieczeń ani nie wyczyści tabeli', async () => {
    await expect(db.as(STATS, 'truncate public.memberships')).rejects.toThrow(DENIED);
    await expect(
      db.as(STATS, 'alter table public.players disable row level security')
    ).rejects.toThrow('must be owner');
  });
});

describe('admin', () => {
  it('widzi wszystko, także osobę bez drużyny', async () => {
    await db.as(ADMIN, `insert into public.players (name) values ('Bez drużyny')`);
    expect(await names(ADMIN, 'teams')).toEqual(['Czerwoni', 'Niebiescy']);
    expect(await names(ADMIN, 'players')).toEqual(['Bez drużyny', 'Ewa', 'Iga', 'Ola']);
    expect(await db.as(ADMIN, 'select * from public.accounts')).toHaveLength(4);
  });

  it('tworzy i zmienia drużyny, przypisuje statystyka i ukrywa zawodnika', async () => {
    const id = newId();
    await db.as(ADMIN, `insert into public.teams (id, name) values ($1, 'TEST')`, [id]);
    await db.as(ADMIN, `update public.teams set is_archived = true where id = $1`, [id]);
    await db.as(ADMIN, 'insert into public.team_statisticians (user_id, team_id) values ($1, $2)', [
      NOBODY, id,
    ]);
    expect(await names(NOBODY, 'teams')).toEqual(['TEST']);
    expect(
      await db.as(ADMIN, 'update public.players set is_hidden = true where id = $1 returning is_hidden', [EWA])
    ).toEqual([{ is_hidden: true }]);
  });

  it('usuwa drużynę z okresami, a zawodnicy zostają', async () => {
    await db.as(ADMIN, 'delete from public.teams where id = $1', [REDS]);
    expect(await names(ADMIN, 'players')).toEqual(['Ewa', 'Iga', 'Ola']);
    expect(await db.as(ADMIN, 'select * from public.memberships')).toHaveLength(2);
  });

  it('nadaje i odbiera uprawnienia admina, ale ostatni zostaje', async () => {
    await db.as(ADMIN, 'update public.accounts set is_admin = true where user_id = $1', [NOBODY]);
    await db.as(NOBODY, 'update public.accounts set is_admin = false where user_id = $1', [ADMIN]);
    expect(await names(ADMIN, 'teams')).toEqual([]);
    await expect(
      db.as(NOBODY, 'update public.accounts set is_admin = false where user_id = $1', [NOBODY])
    ).rejects.toThrow('ostatniemu adminowi');
  });

  it('ostatniego admina nie da się usunąć także w panelu', async () => {
    await expect(db.owner('delete from auth.users where id = $1', [ADMIN])).rejects.toThrow(
      'ostatniemu adminowi'
    );
    await db.owner('update public.accounts set is_admin = true');
    await expect(db.owner('update public.accounts set is_admin = false')).rejects.toThrow(
      'ostatniemu adminowi'
    );
  });
});

describe('dane pilnowane przez bazę', () => {
  const addPeriod = (from: string | null, to: string | null) =>
    db.owner(
      `insert into public.memberships (player_id, team_id, number, starts_on, ends_on)
        values ($1, $2, 1, $3, $4)`,
      [OLA, REDS, from, to]
    );

  it.each([
    ['ten sam dzień końca i początku', '2026-06-30', null],
    ['okres w środku', '2026-02-01', '2026-03-01'],
    ['bez dat', null, null],
  ])('okresy jednej osoby w drużynie się nie nakładają: %s', async (_, from, to) => {
    await expect(addPeriod(from, to)).rejects.toThrow('memberships_no_overlap');
  });

  it('kolejny okres może zacząć się następnego dnia', async () => {
    await addPeriod('2026-07-01', null);
  });

  it('koniec nie może być przed początkiem', async () => {
    await expect(addPeriod('2026-09-02', '2026-09-01')).rejects.toThrow();
  });

  it('nazwa nie może być pusta', async () => {
    await expect(db.owner(`insert into public.teams (name) values ('  ')`)).rejects.toThrow('teams_name_check');
  });

  // Konta zakłada i usuwa system logowania, który sam nie ma dostępu do tych tabel.
  it('nowe konto powstaje bez uprawnień, a usunięte znika razem z przypisaniami', async () => {
    const id = newId();
    await db.loginSystem('insert into auth.users (id) values ($1)', [id]);
    expect(await db.owner('select is_admin from public.accounts where user_id = $1', [id])).toEqual([
      { is_admin: false },
    ]);
    await db.loginSystem('delete from auth.users where id = $1', [STATS]);
    expect(await db.owner('select * from public.accounts where user_id = $1', [STATS])).toEqual([]);
    expect(await db.owner('select * from public.team_statisticians where user_id = $1', [STATS])).toEqual([]);
  });
});
