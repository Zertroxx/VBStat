// Mecze „w bazie” trzymane w pamięci, z takimi samymi zasadami zapisu jak
// funkcja save_match. Dla testów ekranów.
import { createMatchSync } from '../src/database/matchSync';
import type { RemoteMatches } from '../src/database/remoteMatches';
import type { Match } from '../src/types';
import type { Id } from '../src/utils/ids';

interface Row {
  text: string;
  revision: number;
  editor: string | null;
  updatedAt: string;
}

const withoutUndo = (text: string) => {
  const saved = JSON.parse(text) as { match: { sets: object[] } };
  saved.match.sets = saved.match.sets.map((set) => ({ ...set, undo: [] }));
  return JSON.stringify(saved);
};

export function fakeRemoteMatches() {
  const server = {
    rows: new Map<Id, Row>(),
    isOffline: false,
    problem: null as string | null,
    saves: 0,
  };
  const offline = { kind: 'offline' } as const;
  const missing = { kind: 'missing' } as const;

  const remote: RemoteMatches = {
    async list() {
      if (server.isOffline) return offline;
      const matches = [...server.rows.values()].map(({ text, editor, updatedAt }) => {
        const { match } = JSON.parse(text) as { match: Match };
        const { id, team, date, opponent } = match;
        const sets = match.sets.map(({ status, officialScore }) => ({ status, officialScore }));
        const competitionId = match.competition?.id ?? null;
        return { id, team, date, opponent, competitionId, sets, editorId: editor, updatedAt };
      });
      return { kind: 'ok', matches };
    },
    async remove(id) {
      if (server.isOffline) return offline;
      return server.rows.delete(id) ? { kind: 'ok' } : missing;
    },
    async findLatest() {
      const latest = [...server.rows.values()].toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      return server.isOffline ? offline : latest ? { kind: 'ok', match: latest } : missing;
    },
    async load(id) {
      const row = server.rows.get(id);
      return server.isOffline ? offline : row ? { kind: 'ok', match: row } : missing;
    },
    async readHeader(id) {
      const row = server.rows.get(id);
      return server.isOffline
        ? offline
        : row
          ? { kind: 'ok', header: { revision: row.revision, editorId: row.editor, isEditorMe: true, updatedAt: row.updatedAt } }
          : missing;
    },
    async save(raw, editor, base) {
      if (server.isOffline) return offline;
      if (server.problem) return { kind: 'failed', text: server.problem };
      server.saves += 1;
      const text = withoutUndo(raw);
      const { id } = (JSON.parse(raw) as { match: { id: Id } }).match;
      const row = server.rows.get(id);
      if (!row && base !== null) return missing;
      if (row?.text === text) return { kind: 'ok', revision: row.revision };
      if ((row?.revision ?? null) !== base) return { kind: 'conflict' };
      if (row?.editor && row.editor !== editor) return { kind: 'locked' };
      const revision = (row?.revision ?? 0) + 1;
      server.rows.set(id, { text, revision, editor, updatedAt: new Date().toISOString() });
      return { kind: 'ok', revision };
    },
    async claim(id, editor, takeOver) {
      const row = server.rows.get(id);
      if (server.isOffline) return offline;
      if (!row) return missing;
      if (row.editor && row.editor !== editor && !takeOver) return { kind: 'locked' };
      row.editor = editor;
      return { kind: 'ok' };
    },
    async release(id, editor) {
      const row = server.rows.get(id);
      if (!server.isOffline && row?.editor === editor) row.editor = null;
    },
  };

  return {
    remote,
    server,
    createSync: (userId: string) => createMatchSync(remote, userId, { delay: 5, retryDelay: 20 }),
  };
}
