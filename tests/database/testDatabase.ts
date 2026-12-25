// Tymczasowa baza Postgres w pamięci, tylko na czas testu. Nie łączy się
// z internetem ani z projektem Supabase.
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import type { Id } from '../../src/utils/ids';

const migrations = import.meta.glob<string>('../../supabase/migrations/*.sql', {
  eager: true,
  query: '?raw',
  import: 'default',
});

// To, co Supabase daje w każdym projekcie: role, konta i rozdawanie uprawnień
// do nowych tabel. To ostatnie jest tu celowo, bo migracja ma je wyłączyć.
const SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create role supabase_auth_admin nologin;
  create schema extensions;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to supabase_auth_admin;
  grant all on auth.users to supabase_auth_admin;
  grant usage on schema public, auth, extensions to anon, authenticated, service_role;
  alter default privileges in schema public
    grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public
    grant all on functions to anon, authenticated, service_role;
`;

export type Rows = Record<string, unknown>[];

export interface TestDatabase {
  owner(sql: string, params?: unknown[]): Promise<Rows>; // jak w panelu Supabase
  as(userId: Id, sql: string, params?: unknown[]): Promise<Rows>; // zalogowana osoba
  anonymous(sql: string, params?: unknown[]): Promise<Rows>; // bez logowania
  loginSystem(sql: string, params?: unknown[]): Promise<Rows>; // zakłada i usuwa konta
  reset(): Promise<void>; // cofa wszystko od poprzedniego begin()
  begin(): Promise<void>;
  close(): Promise<void>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const db = await PGlite.create({ extensions: { btree_gist } });
  await db.exec(SUPABASE);
  for (const path of Object.keys(migrations).toSorted()) {
    await db.exec(migrations[path]);
  }

  // Każde polecenie ma własny punkt powrotu, więc odmowa nie psuje reszty testu.
  async function run(role: string | null, userId: string, sql: string, params: unknown[] = []) {
    await db.exec('savepoint command');
    try {
      await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
      if (role) {
        await db.exec(`set local role ${role}`);
      }
      const { rows } = await db.query(sql, params);
      await db.exec('reset role; release savepoint command');
      return rows as Rows;
    } catch (error) {
      await db.exec('rollback to savepoint command; release savepoint command');
      throw error;
    }
  }

  return {
    owner: (sql, params) => run(null, '', sql, params),
    as: (userId, sql, params) => run('authenticated', userId, sql, params),
    anonymous: (sql, params) => run('anon', '', sql, params),
    loginSystem: (sql, params) => run('supabase_auth_admin', '', sql, params),
    begin: async () => void (await db.exec('begin')),
    reset: async () => void (await db.exec('rollback')),
    close: () => db.close(),
  };
}
