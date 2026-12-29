// Zapis meczów z dwóch komputerów do prawdziwej bazy: brak internetu, przejęcie
// edycji i różne wersje. Internet jest podstawiony, a zasady zapisu prawdziwe.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMatchSync } from '../../src/database/matchSync';
import type { MatchSync } from '../../src/database/matchSync';
import type { ListedMatch, RemoteMatches } from '../../src/database/remoteMatches';
import { isEmptyMatch } from '../../src/domain/setOperations';
import { readMatch, serializeMatch } from '../../src/storage/matchFormat';
import type { Match } from '../../src/types';
import { newId } from '../../src/utils/ids';
import type { Id } from '../../src/utils/ids';
import fixture from '../fixtures/match-v15.json';
import { createTestDatabase } from './testDatabase';
import type { TestDatabase } from './testDatabase';

const [ADMIN, STATS] = [newId(), newId()];

const read = readMatch(JSON.stringify(fixture));
if (read.kind !== 'match') {
  throw new Error('Nie da się odczytać wzorcowego meczu.');
}
const MATCH: Match = read.match;
const edited = (opponent: string, match = MATCH): Match => ({ ...match, opponent });
const withoutUndo = (match: Match): Match => ({
  ...match,
  sets: match.sets.map((set) => ({ ...set, undo: [] })),
});

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
}, 60_000);
afterAll(() => db.close());

beforeEach(async () => {
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  await db.begin();
  await db.owner('insert into auth.users (id) values ($1), ($2)', [ADMIN, STATS]);
  await db.owner('update public.accounts set is_admin = true where user_id = $1', [ADMIN]);
  await db.owner(`insert into public.teams (id, name) values ($1, 'Czerwoni')`, [MATCH.team.id]);
  for (const { id, name, number } of MATCH.players) {
    await db.as(ADMIN, 'select public.add_player($1, $2, $3, $4)', [id, MATCH.team.id, name, number]);
  }
  await db.owner('insert into public.team_statisticians (user_id, team_id) values ($1, $2)', [STATS, MATCH.team.id]);
});
const stops: (() => void)[] = [];
afterEach(async () => {
  stops.splice(0).forEach((stop) => stop());
  await idle();
  vi.unstubAllGlobals();
  await db.reset();
});

// Baza w teście ma jedno połączenie, więc pytania idą po kolei.
let line: Promise<unknown> = Promise.resolve();
const idle = async () => {
  for (let round = 0; round < 5; round += 1) {
    await line.catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
};

async function owner(sql: string) {
  const answer = line.catch(() => {}).then(() => db.owner(sql));
  line = answer;
  return answer;
}

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
    clear: () => values.clear(),
  };
}

// Komputer: własna pamięć przeglądarki i internet, który można wyłączyć.
function computer(user: Id = STATS, storage = memoryStorage()) {
  const net = { isOffline: false, losesAnswer: false, saves: 0 };
  async function ask<T>(sql: string, params: unknown[]) {
    if (net.isOffline) {
      return { kind: 'offline' as const };
    }
    const answer = line.catch(() => {}).then(() => db.as(user, sql, params));
    line = answer;
    try {
      const rows = (await answer) as T[];
      return net.losesAnswer ? { kind: 'offline' as const } : { kind: 'ok' as const, rows };
    } catch (error) {
      const code = (error as { code: string }).code;
      return code === 'PT404' ? { kind: 'missing' as const } : { kind: 'failed' as const, text: code };
    }
  }
  const document = 'select document, revision, updated_at from public.matches';
  type Row = { document: unknown; revision: number; updated_at: Date };
  const one = (answer: Awaited<ReturnType<typeof ask<Row>>>) =>
    answer.kind !== 'ok'
      ? answer
      : answer.rows[0]
        ? {
            kind: 'ok' as const,
            match: {
              text: JSON.stringify(answer.rows[0].document),
              revision: answer.rows[0].revision,
              updatedAt: String(answer.rows[0].updated_at),
            },
          }
        : { kind: 'missing' as const };
  const remote: RemoteMatches = {
    findLatest: async () => one(await ask<Row>(`${document} order by updated_at desc limit 1`, [])),
    load: async (id) => one(await ask<Row>(`${document} where id = $1`, [id])),
    async readHeader(id) {
      const answer = await ask<{ revision: number; editor_id: string | null; editor_user: string | null }>(
        'select revision, editor_id, editor_user from public.matches where id = $1',
        [id]
      );
      if (answer.kind !== 'ok') return answer;
      const [row] = answer.rows;
      return row
        ? { kind: 'ok', header: { revision: row.revision, editorId: row.editor_id, isEditorMe: row.editor_user === user, updatedAt: 'x' } }
        : { kind: 'missing' };
    },
    async save(text, editor, base) {
      net.saves += 1;
      const answer = await ask<{ revision: number }>('select public.save_match($1::jsonb, $2, $3) as revision', [text, editor, base]);
      if (answer.kind === 'failed' && answer.text === 'PT409') return { kind: 'conflict' };
      if (answer.kind === 'failed' && answer.text === 'PT423') return { kind: 'locked' };
      return answer.kind === 'ok' ? { kind: 'ok', revision: answer.rows[0].revision } : answer;
    },
    async claim(id, editor, takeOver) {
      const answer = await ask<{ ok: boolean }>('select public.claim_match($1, $2, $3) as ok', [id, editor, takeOver]);
      return answer.kind === 'ok' ? { kind: answer.rows[0].ok ? 'ok' : 'locked' } : answer;
    },
    async release(id, editor) {
      await ask('select public.release_match($1, $2)', [id, editor]);
    },
    async list() {
      type ListRow = { id: Id; team_id: Id; team_name: string; day: string | null; opponent: string | null; competition_id: Id | null; sets: ListedMatch['sets']; editor_id: string | null; updated_at: Date };
      const answer = await ask<ListRow>('select *, played_on::text as day from public.match_list', []);
      return answer.kind !== 'ok'
        ? answer
        : {
            kind: 'ok',
            matches: answer.rows.map((row) => ({
              id: row.id, team: { id: row.team_id, name: row.team_name }, date: row.day, opponent: row.opponent,
              competitionId: row.competition_id, sets: row.sets, editorId: row.editor_id, updatedAt: String(row.updated_at),
            })),
          };
    },
    async remove(id) {
      const answer = await ask<{ id: Id }>('delete from public.matches where id = $1 returning id', [id]);
      return answer.kind !== 'ok' ? answer : answer.rows[0] ? { kind: 'ok' } : { kind: 'missing' };
    },
  };

  const sync = createMatchSync(remote, user, { storage, delay: 5, retryDelay: 20 });
  const shown: (Match | null)[] = [];
  sync.store.subscribe(({ match }) => shown.push(match));
  return {
    sync,
    net,
    storage,
    shown, // mecze, które ekran dostał z bazy
    async start() {
      stops.push(sync.start());
      await idle();
    },
    status: () => sync.getState().status,
    current: () => sync.store.load().match,
    begin: (match: Match) => sync.store.replace(sync.store.load().match, match),
  };
}

const until = (sync: MatchSync, status: string) =>
  vi.waitFor(() => expect(sync.getState().status).toBe(status), { timeout: 3000, interval: 5 });

async function stored() {
  const [row] = await owner('select document, revision, editor_id from public.matches');
  if (!row) return null;
  const result = readMatch(JSON.stringify(row.document));
  return { opponent: result.kind === 'match' ? result.match.opponent : '?', revision: row.revision, editor: row.editor_id };
}

describe('jeden komputer', () => {
  it('zapisuje od razu lokalnie, a potem sam wysyła', async () => {
    const pc = computer();
    await pc.start();
    expect(pc.status()).toBe('none');
    expect(pc.begin(MATCH)).toBe(true);
    expect(pc.status()).toBe('saving');
    expect(pc.current()).toEqual(MATCH);
    await until(pc.sync, 'saved');
    pc.sync.store.save(edited('A'));
    pc.sync.store.save(edited('B'));
    await until(pc.sync, 'saved');
    expect(await stored()).toMatchObject({ opponent: 'B', revision: 2 });
    expect(pc.current()?.sets.some(({ undo }) => undo.length > 0)).toBe(true); // cofanie zostaje
  });

  it('zapis tego samego meczu niczego nie wysyła', async () => {
    const pc = computer();
    await pc.start();
    pc.begin(MATCH);
    await until(pc.sync, 'saved');
    pc.sync.store.save(MATCH);
    pc.sync.store.save(pc.current()!);
    expect(pc.status()).toBe('saved');
    expect(pc.net.saves).toBe(1);
  });

  it('bez internetu zbiera zmiany i wysyła je po powrocie', async () => {
    const pc = computer();
    await pc.start();
    pc.net.isOffline = true;
    pc.begin(MATCH);
    await until(pc.sync, 'offline');
    pc.sync.store.save(edited('A'));
    expect(pc.status()).toBe('offline');
    pc.net.isOffline = false;
    window.dispatchEvent(new Event('online'));
    await until(pc.sync, 'saved');
    expect(await stored()).toMatchObject({ opponent: 'A', revision: 1 });
  });

  it('zgubiona odpowiedź nie daje konfliktu z samym sobą', async () => {
    const pc = computer();
    await pc.start();
    pc.begin(MATCH);
    await until(pc.sync, 'saved');
    pc.net.losesAnswer = true;
    pc.sync.store.save(edited('A'));
    await until(pc.sync, 'offline');
    pc.net.losesAnswer = false;
    await until(pc.sync, 'saved');
    expect(await stored()).toMatchObject({ opponent: 'A', revision: 2 });
  });

  it('po zamknięciu bez internetu niewysłane zmiany czekają na następne uruchomienie', async () => {
    const pc = computer();
    await pc.start();
    pc.net.isOffline = true;
    pc.begin(MATCH);
    await until(pc.sync, 'offline');
    stops.splice(0).forEach((stop) => stop());
    const again = computer(STATS, pc.storage);
    expect(again.current()).toEqual(MATCH);
    await again.start();
    await until(again.sync, 'saved');
    expect(await stored()).toMatchObject({ revision: 1 });
  });

  it('kilka meczów rozpoczętych bez internetu trafia do bazy', async () => {
    const pc = computer();
    await pc.start();
    pc.net.isOffline = true;
    const matches = ['A', 'B', 'C'].map((name) => ({ ...edited(name), id: newId() }));
    matches.forEach((match) => pc.begin(match));
    await until(pc.sync, 'offline');
    expect(pc.sync.getState().waiting.map(({ opponent }) => opponent).toSorted()).toEqual(['A', 'B']);
    pc.net.isOffline = false;
    await until(pc.sync, 'saved');
    await vi.waitFor(() => expect(pc.sync.getState().waiting).toEqual([]));
    expect(await owner('select id from public.matches')).toHaveLength(3);
    expect(pc.sync.store.loadPrevious()?.opponent).toBe('B');
  });

  it('odmowa bazy podaje powód, a po usunięciu przyczyny zapis przechodzi', async () => {
    const pc = computer();
    await pc.start();
    const stranger = { id: newId(), name: 'Obcy', number: 99, isActive: true };
    pc.begin({ ...MATCH, players: [...MATCH.players, stranger] });
    await until(pc.sync, 'failed');
    expect(pc.sync.getState().problem).toBe('23503');
    pc.sync.store.save(MATCH);
    await until(pc.sync, 'saved');
  });

  it('po wygaśnięciu logowania zmiany czekają', async () => {
    const pc = computer();
    await pc.start();
    pc.sync.setSignedIn(false);
    pc.begin(MATCH);
    expect(pc.status()).toBe('signedOut');
    await idle();
    expect(pc.net.saves).toBe(0);
    pc.sync.setSignedIn(true);
    await until(pc.sync, 'saved');
  });

  it('po wylogowaniu zostają tylko niewysłane mecze', async () => {
    const pc = computer();
    await pc.start();
    pc.begin(MATCH);
    await until(pc.sync, 'saved');
    expect(await pc.sync.finish()).toBe(true);
    pc.sync.forgetSent();
    expect(pc.current()).toBeNull();
    const again = computer(STATS, pc.storage);
    await again.start(); // pobiera z bazy
    expect(again.current()).toEqual(withoutUndo(MATCH));
    again.net.isOffline = true;
    again.sync.store.save(edited('A'));
    expect(await again.sync.finish()).toBe(false);
    again.sync.forgetSent();
    expect(again.current()?.opponent).toBe('A');
  });

  it('mecz usunięty z bazy nie wraca sam', async () => {
    const pc = computer();
    await pc.start();
    pc.begin(MATCH);
    await until(pc.sync, 'saved');
    await owner('delete from public.matches');
    pc.sync.store.save(edited('A'));
    await until(pc.sync, 'missing');
    await idle();
    expect(await stored()).toBeNull();
    await pc.sync.saveAgain();
    await until(pc.sync, 'saved');
    expect(await stored()).toMatchObject({ opponent: 'A', revision: 1 });
  });
});

describe('dwa komputery', () => {
  async function twoComputers(user: Id = STATS) {
    const first = computer();
    await first.start();
    first.begin(MATCH);
    first.sync.open();
    await until(first.sync, 'saved');
    const second = computer(user);
    await second.start();
    return { first, second };
  }

  it('drugi pobiera mecz i pyta o przejęcie edycji', async () => {
    const { first, second } = await twoComputers();
    expect(second.current()).toEqual(withoutUndo(MATCH));
    expect(second.status()).toBe('saved');
    second.sync.open();
    await until(second.sync, 'locked');
    expect(second.sync.getState().question).toMatchObject({ kind: 'locked', isMine: true });

    await second.sync.takeOver();
    await until(second.sync, 'saved');
    second.sync.store.save(edited('Drugi', withoutUndo(MATCH)));
    await until(second.sync, 'saved');

    // Pierwszy dowiaduje się przy następnej zmianie, a jego zmiana nie ginie.
    first.sync.store.save(edited('Pierwszy'));
    await until(first.sync, 'conflict');
    expect(first.current()?.opponent).toBe('Pierwszy');
    expect(await stored()).toMatchObject({ opponent: 'Drugi' });
  });

  it('inna osoba widzi, że to nie ona edytuje', async () => {
    const { second } = await twoComputers(ADMIN);
    second.sync.open();
    await until(second.sync, 'locked');
    expect(second.sync.getState().question).toMatchObject({ isMine: false });
  });

  it('po wyjściu do menu drugi może edytować bez pytania', async () => {
    const { first, second } = await twoComputers();
    first.sync.close();
    await idle();
    expect(await stored()).toMatchObject({ editor: null });
    second.sync.open();
    await idle();
    expect(second.status()).toBe('saved');
    expect((await stored())?.editor).not.toBeNull();
  });

  it('przejście do innego meczu z niewysłaną zmianą zwalnia poprzedni', async () => {
    const first = computer();
    await first.start();
    first.begin(MATCH);
    first.sync.open();
    await until(first.sync, 'saved');
    await idle();
    first.sync.store.save(edited('ostatnia zmiana'));
    first.sync.close();
    const next = { ...edited('następny'), id: newId() };
    first.begin(next);
    first.sync.open();
    const held = () =>
      owner('select opponent, editor_id is not null as held from public.matches order by opponent');
    await vi.waitFor(async () =>
      expect(await held()).toEqual([
        { opponent: 'następny', held: true },
        { opponent: 'ostatnia zmiana', held: false },
      ])
    );

    // Powrót do poprzedniego znowu go zajmuje, a zwalnia ten drugi.
    first.sync.close();
    first.begin(edited('ostatnia zmiana'));
    first.sync.open();
    await vi.waitFor(async () =>
      expect(await held()).toEqual([
        { opponent: 'następny', held: false },
        { opponent: 'ostatnia zmiana', held: true },
      ])
    );
    expect(first.status()).toBe('saved');
  });

  it('powrót do karty pokazuje nowszą wersję, gdy nie ma własnych zmian', async () => {
    const { first, second } = await twoComputers();
    second.sync.open();
    await until(second.sync, 'locked');
    await second.sync.takeOver();
    second.sync.store.save(edited('Drugi', withoutUndo(MATCH)));
    await until(second.sync, 'saved');
    document.dispatchEvent(new Event('visibilitychange'));
    await until(first.sync, 'locked');
    expect(first.current()?.opponent).toBe('Drugi');
    expect(first.shown.at(-1)?.opponent).toBe('Drugi');
  });

  async function conflict() {
    const { first, second } = await twoComputers();
    first.net.isOffline = true;
    first.sync.store.save(edited('Pierwszy'));
    second.sync.open();
    await until(second.sync, 'locked');
    await second.sync.takeOver();
    second.sync.store.save(edited('Drugi', withoutUndo(MATCH)));
    await until(second.sync, 'saved');
    first.net.isOffline = false;
    window.dispatchEvent(new Event('online'));
    await until(first.sync, 'conflict');
    return { first, second };
  }

  it('konflikt: czeka na decyzję i niczego nie wysyła', async () => {
    const { first } = await conflict();
    const { saves } = first.net;
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(first.net.saves).toBe(saves);
    expect(first.sync.getState().question).toMatchObject({ kind: 'conflict', remote: { opponent: 'Drugi' } });
    expect(first.current()?.opponent).toBe('Pierwszy');
    expect(await stored()).toMatchObject({ opponent: 'Drugi' });
  });

  it('konflikt: wybór wersji z bazy oddaje własną, zanim zniknie', async () => {
    const { first } = await conflict();
    const rejected: Match[] = [];
    await first.sync.resolve('remote', (match) => rejected.push(match));
    await until(first.sync, 'saved');
    expect(rejected.map(({ opponent }) => opponent)).toEqual(['Pierwszy']);
    expect(first.shown.at(-1)?.opponent).toBe('Drugi');
    expect(await stored()).toMatchObject({ opponent: 'Drugi' });
  });

  it('konflikt: wybór własnej wersji zapisuje ją i przejmuje edycję', async () => {
    const { first, second } = await conflict();
    const rejected: Match[] = [];
    await first.sync.resolve('local', (match) => rejected.push(match));
    await until(first.sync, 'saved');
    expect(rejected.map(({ opponent }) => opponent)).toEqual(['Drugi']);
    expect(await stored()).toMatchObject({ opponent: 'Pierwszy' });
    second.sync.store.save(edited('Znowu drugi', withoutUndo(MATCH)));
    await until(second.sync, 'conflict');
    expect(await stored()).toMatchObject({ opponent: 'Pierwszy' });
  });

  it('przejęcie z niewysłanymi zmianami nie nadpisuje cudzej pracy', async () => {
    const { first, second } = await twoComputers();
    second.net.isOffline = true;
    second.sync.store.save(edited('Drugi', withoutUndo(MATCH)));
    first.sync.store.save(edited('Pierwszy'));
    await until(first.sync, 'saved');
    second.net.isOffline = false;
    second.sync.open();
    await until(second.sync, 'conflict');
    expect(await stored()).toMatchObject({ opponent: 'Pierwszy' });
  });
});

it('mecz odczytany z bazy i zapisany ponownie jest tym samym tekstem', async () => {
  const pc = computer();
  await pc.start();
  pc.begin(MATCH);
  await until(pc.sync, 'saved');
  const other = computer();
  await other.start();
  const match = other.current()!;
  expect(isEmptyMatch(match)).toBe(false);
  other.sync.store.save(match);
  other.sync.store.save(JSON.parse(serializeMatch(match)).match as Match);
  expect(other.status()).toBe('saved');
});

describe('po zmianie formatu zapisu', () => {
  // Format 14 nie miał pola rozgrywek, a mecz pobrany z bazy nie ma cofania.
  const { competition: _competition, ...older } = withoutUndo(MATCH);
  const document = JSON.stringify({ formatVersion: 14, match: older });

  // Dwie przeglądarki z tą samą, wysłaną kopią w formacie 14. Jeszcze nieotwarte.
  async function twoOldCopies() {
    await db.as(STATS, 'select public.save_match($1::jsonb, $2, null)', [document, newId()]);
    await db.owner('update public.matches set editor_id = null, editor_user = null');
    return [0, 1].map(() => {
      const storage = memoryStorage();
      const prefix = `vbstat:database:${STATS}:`;
      storage.setItem(`${prefix}match:${MATCH.id}`, document);
      storage.setItem(
        `${prefix}state:${MATCH.id}`,
        JSON.stringify({ revision: 1, isPending: false, changedAt: '2026-12-20T10:00:00.000Z' })
      );
      storage.setItem(`${prefix}current`, MATCH.id);
      return computer(STATS, storage);
    });
  }

  // Tak jak w aplikacji: odczytany mecz jest od razu zapisywany, potem rusza synchronizacja.
  async function openApp(pc: ReturnType<typeof computer>) {
    pc.sync.store.save(pc.current()!);
    await pc.start();
    await new Promise((resolve) => setTimeout(resolve, 30));
    await idle();
  }

  it('samo otwarcie niczego nie wysyła i nie daje konfliktu', async () => {
    const computers = await twoOldCopies();
    for (const pc of computers) {
      await openApp(pc);
    }
    expect(computers.map((pc) => pc.status())).toEqual(['saved', 'saved']);
    expect(await stored()).toMatchObject({ revision: 1 });
  });

  it('prawdziwa zmiana po odczycie nadal trafia do bazy', async () => {
    const [pc] = await twoOldCopies();
    await openApp(pc);
    pc.sync.store.save(edited('Zmiana', pc.current()!));
    await until(pc.sync, 'saved');
    expect(await stored()).toMatchObject({ opponent: 'Zmiana', revision: 2 });
    const [row] = await owner('select format_version from public.matches');
    expect(row).toMatchObject({ format_version: 15 });
  });

  // Dawny błąd: kopia oznaczona jako niewysłana, a w bazie jest już nowsza zmiana.
  async function markedAsUnsent(local: Match) {
    const [pc, other] = await twoOldCopies();
    await openApp(other);
    other.sync.store.save(edited('Poprawka', other.current()!));
    await until(other.sync, 'saved');
    const prefix = `vbstat:database:${STATS}:`;
    pc.storage.setItem(`${prefix}match:${MATCH.id}`, serializeMatch(local));
    pc.storage.setItem(
      `${prefix}state:${MATCH.id}`,
      JSON.stringify({ revision: 1, isPending: true, changedAt: '2026-12-20T10:00:00.000Z' })
    );
    await openApp(pc);
    return pc;
  }

  it('ta sama treść co w bazie nie daje pytania, a cofanie zostaje', async () => {
    const local = edited('Poprawka');
    expect(local.sets.some(({ undo }) => undo.length > 0)).toBe(true);
    const pc = await markedAsUnsent(local);
    await until(pc.sync, 'saved');
    expect(pc.sync.getState().question).toBeNull();
    expect(pc.current()!.sets.map(({ undo }) => undo)).toEqual(local.sets.map(({ undo }) => undo));
    expect(pc.sync.unsent()).toEqual([]);
    expect(await stored()).toMatchObject({ opponent: 'Poprawka', revision: 2 });
  });

  it('inna treść nadal daje pytanie o dwie wersje', async () => {
    const pc = await markedAsUnsent(edited('Coś innego'));
    await until(pc.sync, 'conflict');
    expect(pc.current()).toMatchObject({ opponent: 'Coś innego' });
    expect(await stored()).toMatchObject({ opponent: 'Poprawka', revision: 2 });
  });
});

describe('lista meczów', () => {
  const always = () => true;
  const second = { ...edited('drugi'), id: newId() };
  const listed = async (pc: ReturnType<typeof computer>) => {
    const answer = await pc.sync.list();
    return pc.sync.entries(answer.kind === 'ok' ? answer.matches : null);
  };
  const rowOf = async (pc: ReturnType<typeof computer>, id: Id) =>
    (await listed(pc)).find((entry) => entry.id === id);
  const held = async (id: Id) =>
    (await owner('select id, editor_id from public.matches')).find((row) => row.id === id)?.editor_id;

  async function twoMatches(user: Id = ADMIN) {
    const pc = computer(user);
    await pc.start();
    pc.begin(MATCH);
    await until(pc.sync, 'saved');
    pc.begin(second);
    pc.sync.open();
    await until(pc.sync, 'saved');
    await vi.waitFor(() => expect(pc.sync.getState().waiting).toEqual([]));
    await idle();
    return pc;
  }

  it('łączy mecze z bazy z niewysłanymi zmianami', async () => {
    const pc = await twoMatches();
    expect(await rowOf(pc, second.id)).toMatchObject({ isCurrent: true, isPending: false, isElsewhere: false });
    expect(await rowOf(pc, MATCH.id)).toMatchObject({ isCurrent: false, isPending: false, date: MATCH.date });
    pc.net.isOffline = true;
    pc.sync.store.save({ ...second, opponent: 'poprawiony' });
    pc.net.isOffline = false;
    expect(await rowOf(pc, second.id)).toMatchObject({ opponent: 'poprawiony', isPending: true });
    // Inny komputer widzi, że mecz jest otwarty gdzie indziej.
    const other = computer(STATS);
    expect(await rowOf(other, second.id)).toMatchObject({ isElsewhere: true, isCurrent: false });
  });

  it('otwarcie zajmuje wybrany mecz, a zwalnia poprzedni', async () => {
    const pc = await twoMatches();
    pc.sync.close();
    expect(await pc.sync.choose(MATCH.id, always)).toEqual({ kind: 'ok' });
    pc.sync.open();
    await idle();
    expect(pc.current()?.id).toBe(MATCH.id);
    expect(pc.shown.at(-1)?.id).toBe(MATCH.id);
    expect(pc.status()).toBe('saved');
    expect(await held(MATCH.id)).not.toBeNull();
    expect(await held(second.id)).toBeNull();
  });

  it('niewysłana zmiana wysyła się po otwarciu innego meczu i nie zostawia go zajętego', async () => {
    const pc = await twoMatches();
    pc.sync.store.save({ ...second, opponent: 'ostatnia zmiana' });
    pc.sync.close();
    await pc.sync.choose(MATCH.id, always);
    pc.sync.open();
    await vi.waitFor(async () => {
      expect((await rowOf(pc, second.id))?.opponent).toBe('ostatnia zmiana');
      expect(await held(second.id)).toBeNull();
    });
    expect(await held(MATCH.id)).not.toBeNull();
  });

  it('własna kopia ma historię cofania i otwiera się bez internetu', async () => {
    const pc = await twoMatches();
    pc.net.isOffline = true;
    expect(await pc.sync.choose(MATCH.id, always)).toEqual({ kind: 'ok' });
    expect(pc.current()).toEqual(MATCH);
  });

  it('własna kopia dostaje po otwarciu nowszą wersję z bazy', async () => {
    const pc = await twoMatches();
    const other = computer(STATS);
    await other.start();
    await other.sync.choose(MATCH.id, always);
    other.sync.open();
    await idle();
    other.sync.store.save({ ...other.current()!, opponent: 'nowszy' });
    await until(other.sync, 'saved');
    other.sync.close();
    await idle();
    await pc.sync.choose(MATCH.id, always);
    await vi.waitFor(() => expect(pc.current()?.opponent).toBe('nowszy'));
    expect(pc.status()).toBe('saved');
  });

  it('meczu spoza przeglądarki nie otworzy bez internetu ani po rezygnacji', async () => {
    await twoMatches();
    const other = computer(STATS);
    await other.start();
    const before = other.current()?.id;
    const missingId = before === MATCH.id ? second.id : MATCH.id;
    expect(await other.sync.choose(missingId, () => false)).toEqual({ kind: 'ok' });
    expect(other.current()?.id).toBe(before);
    other.net.isOffline = true;
    expect(await other.sync.choose(missingId, always)).toMatchObject({ kind: 'problem' });
    expect(other.current()?.id).toBe(before);
    expect((await listed(other)).map(({ id }) => id)).toEqual([before]);
  });

  it('usunięcie bieżącego meczu zostawia aplikację bez meczu, a inny zostaje', async () => {
    const pc = await twoMatches();
    pc.sync.store.save({ ...second, opponent: 'niewysłane' });
    expect(await pc.sync.remove(second.id)).toEqual({ kind: 'ok' });
    expect(pc.current()).toBeNull();
    expect(pc.shown.at(-1)).toBeNull();
    expect(pc.status()).toBe('none');
    // Spóźniony zapis z ekranu nie przywraca meczu.
    pc.sync.store.save(second);
    await idle();
    expect((await owner('select id from public.matches')).map(({ id }) => id)).toEqual([MATCH.id]);
    expect((await listed(pc)).map(({ id }) => id)).toEqual([MATCH.id]);
  });

  it('usunięcie bez internetu albo bez uprawnień niczego nie zmienia', async () => {
    const pc = await twoMatches();
    pc.net.isOffline = true;
    expect(await pc.sync.remove(second.id)).toMatchObject({ kind: 'problem' });
    expect(pc.current()?.id).toBe(second.id);
  });

  it('mecz usunięty na innym komputerze zostaje na liście tylko jako bieżący', async () => {
    const pc = await twoMatches();
    await owner('delete from public.matches');
    expect((await listed(pc)).map(({ id }) => id)).toEqual([second.id]);
    pc.sync.open();
    await idle();
    expect(await rowOf(pc, second.id)).toMatchObject({ question: 'missing' });
  });

  it('do pliku trafia wersja z niewysłanymi zmianami, a bez nich ta z bazy', async () => {
    const pc = await twoMatches();
    expect(await pc.sync.read(MATCH.id)).toMatchObject({ kind: 'ok', match: withoutUndo(MATCH) });
    pc.net.isOffline = true;
    pc.sync.store.save({ ...second, opponent: 'niewysłane' });
    expect(await pc.sync.read(second.id)).toMatchObject({ match: { opponent: 'niewysłane' } });
  });
});
