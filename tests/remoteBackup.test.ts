// Pytania o kopię zapasową wysyłane do Supabase i rozpoznawanie odpowiedzi.
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { createRemoteBackup } from '../src/database/remoteBackup';
import type { Backup } from '../src/database/remoteBackup';

const BACKUP: Backup = {
  kind: 'vbstat-backup', backupVersion: 1, exportedAt: '2027-01-10T17:05:00Z',
  teams: [], players: [], memberships: [], matches: [], statisticians: [],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const refusal = (code: string, status: number) => () => json({ code, message: 'x' }, status);
const noInternet = (): Response => {
  throw new TypeError('Failed to fetch');
};

function connect(answer: () => Response) {
  const requests: { path: string; body: unknown }[] = [];
  const remote = createRemoteBackup(() =>
    createClient('https://test.supabase.co', 'sb_publishable_test', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: {
        fetch: async (input, init) => {
          requests.push({
            path: new URL(String(input)).pathname.replace('/rest/v1/', ''),
            body: init?.body ? (JSON.parse(String(init.body)) as unknown) : null,
          });
          return answer();
        },
      },
    })
  );
  return { remote, requests };
}

describe('kopia zapasowa', () => {
  it('pobiera całość jednym pytaniem', async () => {
    const { remote, requests } = connect(() => json(BACKUP));
    expect(await remote.read()).toEqual({ kind: 'ok', backup: BACKUP });
    expect(requests.map(({ path }) => path)).toEqual(['rpc/export_backup']);
  });

  it('podgląd nie zapisuje, a odtworzenie tak', async () => {
    const { remote, requests } = connect(() => json({}));
    expect(await remote.plan(BACKUP)).toEqual({ kind: 'ok', plan: {} });
    expect(await remote.restore(BACKUP)).toEqual({ kind: 'ok', plan: {} });
    expect(requests).toEqual([
      { path: 'rpc/restore_backup', body: { backup: BACKUP, apply: false } },
      { path: 'rpc/restore_backup', body: { backup: BACKUP, apply: true } },
    ]);
  });

  it('brak odpowiedzi przy zapisie jest niepewny, a przy odczycie to brak internetu', async () => {
    for (const answer of [noInternet, () => new Response('', { status: 504 })]) {
      const { remote, requests } = connect(answer);
      expect(await remote.restore(BACKUP)).toEqual({ kind: 'uncertain' });
      expect(requests).toHaveLength(1); // nie wysyła zapisu drugi raz
      expect(await remote.plan(BACKUP)).toEqual({ kind: 'offline' });
      expect(await remote.read()).toEqual({ kind: 'offline' });
    }
  });

  it.each([
    ['42501', 403, 'refused'],
    ['PGRST301', 401, 'refused'],
    ['22023', 400, 'broken'],
    ['23503', 409, 'broken'],
    ['57014', 500, 'failed'],
  ])('odmowa %s', async (code, status, kind) => {
    expect(await connect(refusal(code, status)).remote.restore(BACKUP)).toEqual({ kind });
  });
});
