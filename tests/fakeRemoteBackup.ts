// Kopia bazy trzymanej w pamięci, z tymi samymi zasadami co funkcja
// restore_backup: dodaje brakujące, a różnice zostawia. Dla testów ekranu.
import type { Id } from '../src/utils/ids';
import type { Backup, BackupRefusal, RemoteBackup, RestorePlan } from '../src/database/remoteBackup';

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function fakeRemoteBackup(initial: Backup) {
  const server = {
    data: structuredClone(initial),
    refusal: null as BackupRefusal['kind'] | null, // odpowiedź zamiast danych
    writes: 0,
    accounts: null as string[] | null, // istniejące konta; null: wszystkie
  };

  function compare(backup: Backup): RestorePlan {
    const part = (name: 'teams' | 'competitions' | 'players' | 'memberships' | 'matches') => {
      const saved = (id: Id) =>
        ((server.data[name] ?? []) as { id: Id }[]).find((item) => item.id === id);
      const items = (backup[name] ?? []) as { id: Id }[];
      return {
        added: items.filter(({ id }) => !saved(id)).map(({ id }) => id),
        same: items.filter((item) => isSame(saved(item.id), item)).length,
        different: items.filter((item) => saved(item.id) && !isSame(saved(item.id), item)).map(({ id }) => id),
        skipped: [],
      };
    };
    const isNew = (item: object) => !server.data.statisticians.some((other) => isSame(other, item));
    const hasAccount = (id: string) => server.accounts?.includes(id) ?? true;
    const missing = backup.statisticians.filter(isNew);
    return {
      teams: part('teams'),
      competitions: part('competitions'),
      players: part('players'),
      memberships: part('memberships'),
      matches: part('matches'),
      statisticians: {
        added: missing.filter(({ user_id }) => hasAccount(user_id)),
        same: backup.statisticians.length - missing.length,
        different: [],
        skipped: missing.filter(({ user_id }) => !hasAccount(user_id)),
      },
    };
  }

  const remote: RemoteBackup = {
    async read() {
      return server.refusal
        ? { kind: server.refusal }
        : { kind: 'ok', backup: { ...structuredClone(server.data), exportedAt: new Date().toISOString() } };
    },
    async plan(backup) {
      return server.refusal ? { kind: server.refusal } : { kind: 'ok', plan: compare(backup) };
    },
    async restore(backup) {
      if (server.refusal) return { kind: server.refusal };
      server.writes += 1;
      const plan = compare(backup);
      for (const name of ['teams', 'players', 'memberships', 'matches'] as const) {
        const added = (backup[name] as { id: Id }[]).filter(({ id }) => plan[name].added.includes(id));
        (server.data[name] as { id: Id }[]).push(...added);
      }
      server.data.statisticians.push(...plan.statisticians.added);
      return { kind: 'ok', plan };
    },
  };
  return { remote, server };
}
