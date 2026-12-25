// Link do drużyny: kto nim zarządza i co przez niego widać (docs/BAZA.md, punkty 1 i 6).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { computeStats } from '../../src/domain/matchStats';
import { hiddenReason } from '../../src/domain/sharing';
import { readMatch, serializeMatch } from '../../src/storage/matchFormat';
import type { Match } from '../../src/types';
import { newId } from '../../src/utils/ids';
import type { Id } from '../../src/utils/ids';
import fixture from '../fixtures/match-v11.json';
import { createTestDatabase } from './testDatabase';
import type { TestDatabase } from './testDatabase';

const [ADMIN, STATS, OTHER_STATS, NOBODY] = [newId(), newId(), newId(), newId()];
const BLUES = newId();
const DENIED = /permission denied|row-level security/;

const read = readMatch(JSON.stringify(fixture));
if (read.kind !== 'match') {
  throw new Error('Nie da się odczytać wzorcowego meczu.');
}
const MATCH: Match = read.match; // 20.12.2026
const REDS = MATCH.team.id;
const HIDDEN = MATCH.players[0];

interface SharedTeam {
  name: string;
  showsRecordings: boolean;
  matches: { id: Id; date: string | null; opponent: string | null; version: string; sets: unknown[] }[];
}
interface SharedMatch {
  version: string;
  hiddenPlayers?: Id[];
  document?: { match: Match };
}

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
    'insert into public.team_statisticians (user_id, team_id) values ($1, $2), ($3, $4)',
    [STATS, REDS, OTHER_STATS, BLUES]
  );
  for (const { id, name, number } of MATCH.players) {
    await db.as(ADMIN, 'select public.add_player($1, $2, $3, $4)', [id, REDS, name, number]);
  }
  await save(MATCH);
  await share(MATCH.id);
});
afterEach(() => db.reset());

const save = (match: Match, base: number | null = null) =>
  db.as(ADMIN, 'select public.save_match($1::jsonb, $2, $3)', [serializeMatch(match), ADMIN, base]);
const share = (id: Id, isShared = true, user = ADMIN) =>
  db.as(user, 'update public.matches set is_shared = $2 where id = $1 returning id', [id, isShared]);

async function addMatch(changes: Partial<Match>): Promise<Id> {
  const match = { ...MATCH, id: newId(), ...changes };
  await save(match);
  await share(match.id);
  return match.id;
}

async function newLink(team = REDS, user = ADMIN): Promise<string> {
  const [row] = await db.as(user, 'select public.renew_team_link($1) as code', [team]);
  return row.code as string;
}
const disable = (user = ADMIN) => db.as(user, 'select public.disable_team_link($1)', [REDS]);
const readCode = async (user: Id) =>
  (await db.as(user, 'select public.team_link_code($1) as code', [REDS]))[0].code;
const setLink = (changes: string, user = ADMIN) =>
  db.as(user, `update public.team_links set ${changes} where team_id = $1 returning team_id`, [REDS]);

async function openTeam(code: string | null): Promise<SharedTeam | null> {
  const [row] = await db.anonymous('select public.shared_team($1) as data', [code]);
  return row.data as SharedTeam | null;
}
async function openMatch(code: string, id: Id = MATCH.id, known: string | null = null) {
  const [row] = await db.anonymous('select public.shared_match($1, $2, $3) as data', [code, id, known]);
  return row.data as SharedMatch | null;
}
const visible = async (code: string) => (await openTeam(code))!.matches.map(({ id }) => id);

function readShared(shared: SharedMatch | null): Match {
  const result = readMatch(JSON.stringify(shared!.document));
  if (result.kind !== 'match' || result.skipped > 0) {
    throw new Error('Aplikacja nie odczyta udostępnionego meczu w całości.');
  }
  return result.match;
}

describe('zarządzanie linkiem', () => {
  it('admin tworzy link, a nowy od razu wyłącza poprzedni', async () => {
    expect(await readCode(ADMIN)).toBeNull();
    const first = await newLink();
    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect(await readCode(ADMIN)).toBe(first);

    const second = await newLink();
    expect(second).not.toBe(first);
    expect(await openTeam(first)).toBeNull();
    expect(await openMatch(first)).toBeNull();
    expect((await openTeam(second))?.name).toBe('Czerwoni');
  });

  it('wymiana i wyłączenie zostawiają zakres dat i ustawienie nagrań', async () => {
    await newLink();
    await setLink(`starts_on = '2026-09-01', shows_recordings = true`);
    await disable();
    await newLink();
    expect(
      await db.as(
        ADMIN,
        'select is_active, starts_on::text, ends_on, shows_recordings from public.team_links'
      )
    ).toEqual([{ is_active: true, starts_on: '2026-09-01', ends_on: null, shows_recordings: true }]);
  });

  it('wyłączony link niczego nie pokazuje, także przy pustym kodzie', async () => {
    const code = await newLink();
    await disable();
    expect(await openTeam(code)).toBeNull();
    expect(await openTeam(null)).toBeNull();
    expect(await openTeam('')).toBeNull();
    expect(await readCode(ADMIN)).toBeNull();
  });

  it('statystyk widzi zakres linku swojej drużyny, ale nie kod, i niczego nie zmienia', async () => {
    const code = await newLink();
    const columns = 'select team_id, is_active, starts_on, ends_on from public.team_links';
    expect(await db.as(STATS, columns)).toHaveLength(1);
    expect(await db.as(OTHER_STATS, columns)).toEqual([]);
    expect(await db.as(NOBODY, columns)).toEqual([]);

    await expect(db.as(STATS, 'select code from public.team_links')).rejects.toThrow(DENIED);
    await expect(readCode(STATS)).rejects.toThrow('tylko admin');
    await expect(newLink(REDS, STATS)).rejects.toThrow('tylko admin');
    await expect(disable(STATS)).rejects.toThrow('tylko admin');
    expect(await setLink('shows_recordings = true', STATS)).toEqual([]);
    expect(await readCode(ADMIN)).toBe(code);
  });

  it('nikt nie wpisze własnego kodu ani nie doda linku z pominięciem funkcji', async () => {
    await newLink();
    await expect(setLink(`code = 'latwy'`)).rejects.toThrow(DENIED);
    await expect(
      db.as(ADMIN, `insert into public.team_links (team_id, code) values ($1, 'latwy')`, [BLUES])
    ).rejects.toThrow(DENIED);
  });

  it('zakres nie może się kończyć przed początkiem', async () => {
    await newLink();
    await expect(setLink(`starts_on = '2026-12-02', ends_on = '2026-12-01'`)).rejects.toThrow(
      'team_links_dates'
    );
  });

  it('link znika razem z drużyną i nie ma go w kopii zapasowej', async () => {
    const code = await newLink(BLUES);
    const [row] = await db.as(ADMIN, 'select public.export_backup()::text as backup');
    expect(row.backup).not.toContain(code);
    await db.as(ADMIN, 'delete from public.teams where id = $1', [BLUES]);
    expect(await openTeam(code)).toBeNull();
  });
});

describe('które mecze widać przez link', () => {
  it('zły kod nie zwraca niczego', async () => {
    await newLink();
    expect(await openTeam('0'.repeat(32))).toBeNull();
    expect(await openMatch('0'.repeat(32))).toBeNull();
  });

  it('tylko udostępnione, a cofnięcie działa od razu', async () => {
    const code = await newLink();
    const secret = { ...MATCH, id: newId() };
    await save(secret);
    expect(await visible(code)).toEqual([MATCH.id]);
    expect(await openMatch(code, secret.id)).toBeNull();

    expect(await share(MATCH.id, false, STATS)).toHaveLength(1);
    expect(await visible(code)).toEqual([]);
    expect(await openMatch(code)).toBeNull();
  });

  it('tylko swojej drużyny', async () => {
    const reds = await newLink();
    const blues = await newLink(BLUES);
    const id = await addMatch({ team: { id: BLUES, name: 'Niebiescy' } });
    expect(await visible(blues)).toEqual([id]);
    expect(await visible(reds)).toEqual([MATCH.id]);
    expect(await openMatch(reds, id)).toBeNull();
    expect(await openMatch(blues, MATCH.id)).toBeNull();
  });

  it('z zakresem: razem z pierwszym i ostatnim dniem, bez meczów bez daty', async () => {
    const code = await newLink();
    const [before, first, last, after, undated] = [
      await addMatch({ date: '2026-08-31' }),
      await addMatch({ date: '2026-09-01' }),
      await addMatch({ date: '2027-05-31' }),
      await addMatch({ date: '2027-06-01' }),
      await addMatch({ date: null }),
    ];
    // Od najnowszego, a mecz bez daty na początku.
    expect(await visible(code)).toEqual([undated, after, last, MATCH.id, first, before]);

    await setLink(`starts_on = '2026-09-01', ends_on = '2027-05-31'`);
    expect(await visible(code)).toEqual([last, MATCH.id, first]);
    for (const id of [before, after, undated]) {
      expect(await openMatch(code, id)).toBeNull();
    }

    await setLink('ends_on = null');
    expect(await visible(code)).toEqual([after, last, MATCH.id, first]);
    await setLink(`starts_on = null, ends_on = '2026-08-31'`);
    expect(await visible(code)).toEqual([before]);
  });

  it('podpowiedź na liście meczów zgadza się z bazą', async () => {
    const code = await newLink();
    const dates = [null, '2026-08-31', '2026-09-01', '2027-05-31', '2027-06-01'];
    const ids = new Map<string | null, Id>();
    for (const date of dates) {
      ids.set(date, await addMatch({ date }));
    }
    for (const [from, to] of [
      [null, null],
      ['2026-09-01', null],
      [null, '2027-05-31'],
      ['2026-09-01', '2027-05-31'],
    ]) {
      await db.as(ADMIN, 'update public.team_links set starts_on = $1, ends_on = $2', [from, to]);
      const seen = await visible(code);
      const link = { teamId: REDS, isActive: true, createdAt: '', from, to, showsRecordings: false };
      for (const date of dates) {
        expect(hiddenReason(date, link) === null).toBe(seen.includes(ids.get(date)!));
      }
    }
  });

  it('lista ma wyniki zakończonych setów i stan seta w toku', async () => {
    const team = await openTeam(await newLink());
    expect(team).toMatchObject({ name: 'Czerwoni', showsRecordings: false });
    expect(team!.matches[0]).toMatchObject({
      date: MATCH.date,
      opponent: MATCH.opponent,
      sets: MATCH.sets.map(({ status, officialScore }) => ({ status, officialScore })),
    });
  });
});

describe('co jest w udostępnionym meczu', () => {
  it('aplikacja odczyta go w całości, a statystyki są takie same', async () => {
    const shared = readShared(await openMatch(await newLink()));
    expect(computeStats(shared.sets)).toEqual(computeStats(MATCH.sets));
    expect(shared.players).toEqual(MATCH.players);
  });

  it('bez zgody na nagrania nie ma adresów, czasów i wyróżnień', async () => {
    const response = await openMatch(await newLink());
    const text = JSON.stringify(response);
    for (const word of ['WH3BUlqTc-4', 'abcdefghijk', 'videoId', 'recordingId', '"isFavorite":true']) {
      expect(text).not.toContain(word);
    }
  });

  it('ze zgodą są nagrania, czasy i wyróżnienia, ale nie adres usuniętego filmu', async () => {
    const code = await newLink();
    await setLink('shows_recordings = true');
    const response = await openMatch(code);
    expect(JSON.stringify(response)).toContain('WH3BUlqTc-4');
    expect(JSON.stringify(response)).not.toContain('abcdefghijk');
    const shared = readShared(response);
    expect(shared.sets.map(({ timeline }) => timeline)).toEqual(
      MATCH.sets.map(({ timeline }) => timeline)
    );
  });

  it('nieznane pola meczu i seta nie wychodzą z bazy', async () => {
    const [first, ...rest] = MATCH.sets;
    const extended = { ...MATCH, notatka: 'tajne', sets: [{ ...first, uwagi: 'tajne' }, ...rest] };
    await save(extended as Match, 1);
    expect(JSON.stringify(await openMatch(await newLink()))).not.toContain('tajne');
  });

  it('ukryty zawodnik nie ma nazwy i numeru, a statystyki i zapisany mecz się nie zmieniają', async () => {
    const code = await newLink();
    await db.as(ADMIN, 'update public.players set is_hidden = true where id = $1', [HIDDEN.id]);
    const response = await openMatch(code);
    expect(JSON.stringify(response)).not.toContain(HIDDEN.name);
    expect(response!.hiddenPlayers).toEqual([HIDDEN.id]);

    const shared = readShared(response);
    expect(shared.players[0]).toEqual({ ...HIDDEN, name: 'Zawodnik ukryty', number: 0 });
    expect(shared.players.slice(1)).toEqual(MATCH.players.slice(1));
    expect(computeStats(shared.sets)).toEqual(computeStats(MATCH.sets));

    const [saved] = await db.as(ADMIN, 'select document::text as text from public.matches');
    expect(saved.text).toContain(HIDDEN.name);
  });

  it('niezmieniony mecz nie jest wysyłany ponownie, a każda widoczna zmiana daje nową wersję', async () => {
    const code = await newLink();
    const versions = new Set<string>();
    const check = async () => {
      const { version } = (await openMatch(code))!;
      expect(await openMatch(code, MATCH.id, version)).toEqual({ version });
      expect((await openTeam(code))!.matches[0].version).toBe(version);
      versions.add(version);
    };
    await check();
    await save({ ...MATCH, opponent: 'Poprawiony' }, 1);
    await check();
    await db.as(ADMIN, 'update public.players set is_hidden = true where id = $1', [HIDDEN.id]);
    await check();
    await setLink('shows_recordings = true');
    await check();
    expect(versions.size).toBe(4);
  });
});

describe('bez logowania', () => {
  it('nie ma dostępu do żadnej tabeli i widoku', async () => {
    await newLink();
    const relations = await db.owner(
      `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v')`
    );
    expect(relations.length).toBeGreaterThanOrEqual(9);
    for (const { relname } of relations) {
      await expect(db.anonymous(`select 1 from public.${relname}`)).rejects.toThrow(DENIED);
      await expect(db.anonymous(`delete from public.${relname}`)).rejects.toThrow(DENIED);
    }
  });

  it('działają tylko dwie funkcje do odczytu', async () => {
    const functions = await db.owner(
      `select nspname || '.' || proname as name from pg_proc
        join pg_namespace on pg_namespace.oid = pronamespace
        where nspname in ('public', 'private') and prokind = 'f'
          and has_function_privilege('anon', pg_proc.oid, 'execute')
        order by 1`
    );
    expect(functions.map(({ name }) => name)).toEqual([
      'private.shared_match',
      'private.shared_team',
      'public.shared_match',
      'public.shared_team',
    ]);
  });

  it('zalogowany bez drużyny też może otworzyć link, ale nic poza nim', async () => {
    const code = await newLink();
    const [row] = await db.as(NOBODY, 'select public.shared_team($1) as data', [code]);
    expect((row.data as SharedTeam).matches).toHaveLength(1);
    expect(await db.as(NOBODY, 'select id from public.matches')).toEqual([]);
  });
});
