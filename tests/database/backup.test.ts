// Kopia zapasowa całej bazy i jej odtworzenie (docs/BAZA.md, punkt 5).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readBackupFile } from '../../src/storage/backupFile';
import { browserTeamsBackup } from '../../src/storage/browserTeams';
import { readMatch, serializeMatch } from '../../src/storage/matchFormat';
import type { Match, TeamData } from '../../src/types';
import { newId } from '../../src/utils/ids';
import type { Id } from '../../src/utils/ids';
import fixture from '../fixtures/match-v12.json';
import { createTestDatabase } from './testDatabase';
import type { Rows, TestDatabase } from './testDatabase';

const [ADMIN, STATS, HOME] = [newId(), newId(), newId()];
const [BLUES, OLD_TEAM, HIDDEN] = [newId(), newId(), newId()];

const DENIED = /permission denied|row-level security/;

const read = readMatch(JSON.stringify(fixture));
if (read.kind !== 'match') {
  throw new Error('Nie da się odczytać wzorcowego meczu.');
}
const MATCH: Match = read.match;
const REDS = MATCH.team.id;
const PLAYER = MATCH.players[0].id;
const SECOND: Match = { ...MATCH, id: newId(), date: null, opponent: null };

interface Part {
  added: unknown[];
  same: number;
  different: unknown[];
  skipped: unknown[];
}
type PartName = 'teams' | 'players' | 'memberships' | 'matches' | 'statisticians';
type Plan = Record<PartName, Part>;
type Backup = Record<PartName, Rows> & { kind: string; backupVersion: number; exportedAt: string };

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
}, 60_000);
afterAll(() => db.close());

beforeEach(async () => {
  await db.begin();
  await db.owner('insert into auth.users (id) values ($1), ($2)', [ADMIN, STATS]);
  await db.owner('update public.accounts set is_admin = true where user_id = $1', [ADMIN]);
  await db.owner(
    `insert into public.teams (id, name, is_archived) values
      ($1, 'Czerwoni', false), ($2, 'Niebiescy', false), ($3, 'Dawna', true)`,
    [REDS, BLUES, OLD_TEAM]
  );
  for (const { id, name, number } of MATCH.players) {
    await db.as(ADMIN, `select public.add_player($1, $2, $3, $4, '2026-09-01')`, [
      id, REDS, name, number,
    ]);
  }
  await db.owner(
    `insert into public.players (id, name, is_archived, is_hidden) values ($1, 'Ukryty', true, true)`,
    [HIDDEN]
  );
  await db.owner(
    `insert into public.memberships (player_id, team_id, number, starts_on, ends_on) values
      ($1, $2, 5, null, '2025-06-30'), ($1, $2, 6, '2025-09-01', null)`,
    [HIDDEN, BLUES]
  );
  await db.owner('insert into public.team_statisticians (user_id, team_id) values ($1, $2)', [
    STATS, REDS,
  ]);
  await save(MATCH);
  await save({ ...MATCH, opponent: 'Poprawiony' }, 1);
  await save(MATCH, 2);
  await save(SECOND);
  await db.as(ADMIN, 'update public.matches set is_shared = true where id = $1', [MATCH.id]);
  await db.owner(`update public.matches set updated_at = '2026-12-20 18:05:07.123456+00'`);
});
afterEach(() => db.reset());

const save = (match: Match, base: number | null = null) =>
  db.as(ADMIN, 'select public.save_match($1::jsonb, $2, $3)', [serializeMatch(match), HOME, base]);

// Przez tekst, tak jak plik zapisany na dysku.
async function exportBackup(): Promise<Backup> {
  const [row] = await db.as(ADMIN, 'select public.export_backup()::text as backup');
  return JSON.parse(row.backup as string) as Backup;
}

async function restore(backup: unknown, apply = true, user: Id = ADMIN) {
  const [row] = await db.as(user, 'select public.restore_backup($1::jsonb, $2) as plan', [
    JSON.stringify(backup), apply,
  ]);
  return row.plan as Plan;
}

// Usuwa wszystko oprócz kont.
async function clear() {
  for (const table of ['matches', 'team_statisticians', 'players', 'teams']) {
    await db.owner(`delete from public.${table}`);
  }
}

// Cała zawartość tabel wprost z bazy. Numer zmiany ma się różnić, a kto edytuje
// i kto zmieniał ostatnio nie wchodzi do kopii.
async function everything() {
  const tables: Record<string, Rows> = {};
  for (const [table, order] of [
    ['teams', 'id'],
    ['players', 'id'],
    ['memberships', 'id'],
    ['team_statisticians', 'user_id, team_id'],
    ['matches', 'id'],
    ['match_players', 'match_id, player_id'],
  ]) {
    const rows = await db.owner(
      `select to_jsonb(t) - 'revision' - 'editor_id' - 'editor_user' - 'updated_by' as row
       from public.${table} as t order by ${order}`
    );
    expect(rows.length).toBeGreaterThan(0);
    tables[table] = rows;
  }
  return tables;
}

const revision = async (id: Id) =>
  (await db.owner('select revision from public.matches where id = $1', [id]))[0].revision as number;

describe('kopia i odtworzenie', () => {
  it('w pustej bazie wraca dokładnie to samo', async () => {
    const before = await everything();
    const backup = await exportBackup();
    await clear();
    const plan = await restore(backup);
    expect(await everything()).toEqual(before);
    for (const part of ['teams', 'players', 'memberships', 'matches', 'statisticians'] as const) {
      expect(plan[part]).toMatchObject({ same: 0, different: [], skipped: [] });
      expect(plan[part].added).toHaveLength(backup[part].length);
    }
    // Aplikacja odczyta odtworzony mecz tak jak przed kopią.
    const [{ document }] = await db.owner('select document from public.matches where id = $1', [
      MATCH.id,
    ]);
    expect(readMatch(JSON.stringify(document))).toMatchObject({
      kind: 'match',
      skipped: 0,
      match: { ...MATCH, sets: MATCH.sets.map((set) => ({ ...set, undo: [] })) },
    });
  });

  it('kopia odtworzonej bazy ma te same dane', async () => {
    const backup = await exportBackup();
    await clear();
    await restore(backup);
    const again = await exportBackup();
    const plain = (copy: Backup) => ({
      ...copy,
      exportedAt: null,
      matches: copy.matches.map((match) => ({ ...match, revision: null })),
    });
    expect(plain(again)).toEqual(plain(backup));
  });

  it('ponowne wczytanie niczego nie zmienia', async () => {
    const backup = await exportBackup();
    await clear();
    await restore(backup);
    const before = [await everything(), await revision(MATCH.id)];
    const plan = await restore(backup);
    expect([await everything(), await revision(MATCH.id)]).toEqual(before);
    for (const part of Object.values(plan)) {
      expect(part).toMatchObject({ added: [], different: [], skipped: [] });
    }
  });

  it('pusta baza też daje poprawną kopię', async () => {
    await clear();
    const backup = await exportBackup();
    expect(backup).toMatchObject({ teams: [], players: [], memberships: [], matches: [] });
    expect((await restore(backup)).matches).toMatchObject({ added: [], same: 0 });
  });

  it('aplikacja przyjmuje plik z taką kopią', async () => {
    const backup = await exportBackup();
    expect(await readBackupFile(new File([JSON.stringify(backup)], 'kopia.json'))).toEqual(backup);
  });

  it('kopia nie zawiera adresów e-mail, ról ani tego, kto edytuje', async () => {
    await db.owner(`update auth.users set email = 'ktos@przyklad.pl'`);
    const text = JSON.stringify(await exportBackup());
    expect(text).not.toContain('przyklad.pl');
    expect(text).not.toContain('is_admin');
    expect(text).not.toContain(HOME);
    expect(text).not.toContain(ADMIN);
  });
});

describe('dodawanie brakujących danych', () => {
  it('podgląd niczego nie zapisuje i zapowiada to samo, co zrobi odtworzenie', async () => {
    const backup = await exportBackup();
    await db.as(ADMIN, 'delete from public.matches where id = $1', [SECOND.id]);
    const before = await everything();
    const preview = await restore(backup, false);
    expect(await everything()).toEqual(before);
    expect(preview.matches).toEqual({ added: [SECOND.id], same: 1, different: [], skipped: [] });
    expect(await restore(backup)).toEqual(preview);
    expect(await db.owner('select id from public.matches')).toHaveLength(2);
  });

  it('wraca usunięty zawodnik ze swoim okresem i meczami', async () => {
    const before = await everything();
    const backup = await exportBackup();
    await db.as(ADMIN, 'delete from public.matches');
    await db.as(ADMIN, 'delete from public.players where id = $1', [PLAYER]);
    const plan = await restore(backup);
    expect(plan.players.added).toEqual([PLAYER]);
    expect(plan.memberships.added).toHaveLength(1);
    expect(await everything()).toEqual(before);
  });

  it('to, co się różni albo jest nowe w bazie, zostaje bez zmian', async () => {
    const backup = await exportBackup();
    await db.as(ADMIN, `update public.teams set name = 'Nowa nazwa' where id = $1`, [REDS]);
    await db.as(ADMIN, `update public.players set name = 'Nowe' where id = $1`, [PLAYER]);
    await db.as(ADMIN, 'update public.memberships set number = 77 where player_id = $1', [PLAYER]);
    await save({ ...MATCH, opponent: 'Po kopii' }, 3);
    await save({ ...MATCH, id: newId(), opponent: 'Nowy mecz' });
    const before = [await everything(), await revision(MATCH.id)];
    const plan = await restore(backup);
    expect([await everything(), await revision(MATCH.id)]).toEqual(before);
    expect(plan.teams).toMatchObject({ added: [], same: 2, different: [REDS] });
    expect(plan.players).toMatchObject({ added: [], different: [PLAYER] });
    expect(plan.memberships).toMatchObject({ added: [] });
    expect(plan.memberships.different).toHaveLength(1);
    expect(plan.matches).toMatchObject({ added: [], same: 1, different: [MATCH.id] });
  });

  it('zmienione udostępnienie meczu też jest różnicą', async () => {
    const backup = await exportBackup();
    await db.as(ADMIN, 'update public.matches set is_shared = false');
    expect((await restore(backup)).matches.different).toEqual([MATCH.id]);
    expect(await db.owner('select id from public.matches where is_shared')).toEqual([]);
  });

  it('ten sam okres wpisany od nowa się nie dubluje, a nakładający się nie wchodzi', async () => {
    const backup = await exportBackup();
    await db.owner('delete from public.memberships where player_id = $1', [HIDDEN]);
    await db.owner(
      `insert into public.memberships (player_id, team_id, number, starts_on, ends_on) values
        ($1, $2, 5, null, '2025-06-30'), ($1, $2, 9, '2025-08-01', '2025-10-01')`,
      [HIDDEN, BLUES]
    );
    const before = await everything();
    const { memberships } = await restore(backup);
    expect(memberships).toMatchObject({ added: [], same: MATCH.players.length + 1 });
    expect(memberships.different).toHaveLength(1);
    expect(await everything()).toEqual(before);
  });
});

describe('drużyny z przeglądarki', () => {
  it('trafiają do bazy, a powtórzenie z nowymi ID okresów nic nie zmienia', async () => {
    const [team, other, player] = [newId(), newId(), newId()];
    const data: TeamData = {
      teams: [
        { id: team, name: 'Słońce', isArchived: false },
        { id: other, name: 'Ciastka', isArchived: false },
      ],
      players: [{ id: player, name: 'Ewa', isArchived: false }],
      memberships: [
        { playerId: player, teamId: team, number: 5, from: null, to: '2026-08-31' },
        { playerId: player, teamId: team, number: 6, from: '2026-09-01', to: null },
        { playerId: player, teamId: other, number: 5, from: null, to: null },
      ],
    };
    const first = await restore(browserTeamsBackup(data));
    expect([first.teams, first.players, first.memberships].map(({ added }) => added.length)).toEqual([2, 1, 3]);
    const saved = await exportBackup();
    const second = await restore(browserTeamsBackup(data));
    expect(second.memberships).toMatchObject({ added: [], same: 3, different: [] });
    expect({ ...(await exportBackup()), exportedAt: '' }).toEqual({ ...saved, exportedAt: '' });
  });
});

describe('numer zmiany po odtworzeniu', () => {
  it('stara kopia z innej przeglądarki nie nadpisze odtworzonego meczu', async () => {
    const backup = await exportBackup(); // numer 3
    await save({ ...MATCH, opponent: 'A' }, 3);
    await save({ ...MATCH, opponent: 'B' }, 4); // przeglądarka zna numer 5
    await db.as(ADMIN, 'delete from public.matches where id = $1', [MATCH.id]);
    await restore(backup);
    const restored = await revision(MATCH.id);
    expect(restored).toBeGreaterThan(5);
    await expect(save({ ...MATCH, opponent: 'C' }, 5)).rejects.toMatchObject({ code: 'PT409' });
    await save({ ...MATCH, opponent: 'Po odtworzeniu' }, restored);
    expect(await revision(MATCH.id)).toBe(restored + 1);
  });

  it('odtworzonego meczu nikt nie edytuje', async () => {
    const backup = await exportBackup();
    await clear();
    await restore(backup);
    expect(
      await db.owner('select distinct editor_id, editor_user, updated_by from public.matches')
    ).toEqual([{ editor_id: null, editor_user: null, updated_by: null }]);
  });
});

describe('statystycy', () => {
  it('przypisanie wraca tylko dla istniejącego konta', async () => {
    const backup = await exportBackup();
    await db.owner('delete from public.team_statisticians');
    expect((await restore(backup)).statisticians.added).toEqual([{ user_id: STATS, team_id: REDS }]);
    expect(await db.owner('select * from public.team_statisticians')).toHaveLength(1);
    await db.loginSystem('delete from auth.users where id = $1', [STATS]);
    expect((await restore(backup)).statisticians).toEqual({
      added: [], same: 0, different: [], skipped: [{ user_id: STATS, team_id: REDS }],
    });
    expect(await db.owner('select * from public.accounts')).toHaveLength(1);
  });
});

describe('odmowy', () => {
  it('kopii nie pobierze ani nie wczyta nikt poza adminem', async () => {
    const backup = await exportBackup();
    await expect(db.as(STATS, 'select public.export_backup()')).rejects.toThrow('tylko admin');
    await expect(restore(backup, false, STATS)).rejects.toThrow('tylko admin');
    await expect(restore(backup, true, STATS)).rejects.toThrow('tylko admin');
    await expect(db.anonymous('select public.export_backup()')).rejects.toThrow(DENIED);
    await expect(
      db.anonymous('select public.restore_backup($1::jsonb, true)', [JSON.stringify(backup)])
    ).rejects.toThrow(DENIED);
  });

  it.each([
    ['inny plik', () => ({ formatVersion: 11, match: MATCH })],
    ['nowsza wersja kopii', (backup: Backup) => ({ ...backup, backupVersion: 2 })],
    ['brak części danych', (backup: Backup) => ({ ...backup, players: undefined })],
    ['pusta wartość', () => null],
  ])('nie do odczytania: %s', async (_, change) => {
    const backup = change(await exportBackup());
    await expect(restore(backup, false)).rejects.toMatchObject({ code: '22023' });
    await expect(restore(backup)).rejects.toMatchObject({ code: '22023' });
  });

  it.each([
    ['mecz bez swojej drużyny', (backup: Backup) => ({ ...backup, teams: [], memberships: [], statisticians: [] })],
    ['mecz bez swoich zawodników', (backup: Backup) => ({ ...backup, players: [], memberships: [] })],
    ['uszkodzony mecz', (backup: Backup) => ({
      ...backup,
      matches: backup.matches.map((match) =>
        match.id === SECOND.id ? { ...match, document: { formatVersion: 11 } } : match
      ),
    })],
    ['mecz pod cudzym ID', (backup: Backup) => ({
      ...backup,
      matches: backup.matches.map((match) => ({ ...match, id: newId() })),
    })],
    ['powtórzona drużyna', (backup: Backup) => ({ ...backup, teams: [...backup.teams, backup.teams[0]] })],
  ])('błąd w trakcie cofa całość: %s', async (_, change) => {
    const backup = change(await exportBackup());
    await clear();
    await expect(restore(backup)).rejects.toThrow();
    for (const table of ['teams', 'players', 'memberships', 'matches', 'team_statisticians']) {
      expect(await db.owner(`select * from public.${table}`)).toEqual([]);
    }
  });
});
