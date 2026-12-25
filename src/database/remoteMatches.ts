// Mecze w bazie: pojedyncze pytania i odpowiedzi. Kiedy je wysyłać, decyduje
// matchSync.ts, a zasad zapisu pilnuje baza (docs/BAZA.md, punkt 3).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Id } from '../utils/ids';
import { getClient } from './client';

// Czemu się nie udało. missing: meczu nie ma w bazie.
export type Refusal = { kind: 'offline' } | { kind: 'missing' } | { kind: 'failed'; text: string };

export interface MatchHeader {
  revision: number;
  editorId: string | null; // przeglądarka, która edytuje; null: nikt
  isEditorMe: boolean; // to samo konto, być może na innym komputerze
  updatedAt: string;
}

export interface RemoteMatch {
  text: string; // zapis meczu w formacie pliku
  revision: number;
  updatedAt: string;
}

export interface RemoteMatches {
  findLatest(): Promise<{ kind: 'ok'; match: RemoteMatch } | Refusal>; // ostatnio zmieniony
  readHeader(id: Id): Promise<{ kind: 'ok'; header: MatchHeader } | Refusal>;
  load(id: Id): Promise<{ kind: 'ok'; match: RemoteMatch } | Refusal>;
  // conflict: w bazie jest inna wersja niż base, locked: edytuje inna przeglądarka.
  save(
    text: string,
    editor: string,
    base: number | null
  ): Promise<{ kind: 'ok'; revision: number } | { kind: 'conflict' } | { kind: 'locked' } | Refusal>;
  claim(id: Id, editor: string, takeOver: boolean): Promise<{ kind: 'ok' } | { kind: 'locked' } | Refusal>;
  release(id: Id, editor: string): Promise<void>;
}

const PROBLEMS: Record<string, string> = {
  '42501': 'Drużyny tego meczu nie ma w bazie albo nie masz do niej dostępu.',
  '23503':
    'W składzie jest osoba, której nie ma w Twoich drużynach w bazie. Dodaj ją na ekranie drużyn albo usuń ze składu.',
};

function refuse(error: { code?: string }, status: number): Refusal {
  if (status === 0) {
    return { kind: 'offline' };
  }
  if (error.code === 'PT404') {
    return { kind: 'missing' };
  }
  return {
    kind: 'failed',
    text: PROBLEMS[error.code ?? ''] ?? 'Baza nie przyjęła zapisu. Aplikacja spróbuje ponownie.',
  };
}

interface MatchRow {
  document: unknown;
  revision: number;
  updated_at: string;
}

const toMatch = (row: MatchRow): RemoteMatch => ({
  text: JSON.stringify(row.document),
  revision: row.revision,
  updatedAt: row.updated_at,
});

export function createRemoteMatches(connect: () => SupabaseClient = getClient): RemoteMatches {
  const table = () => connect().from('matches');

  // Bez ponawiania w bibliotece: o kolejnej próbie decyduje matchSync.ts.
  async function readOne(id: Id | null) {
    const query = table().select('document,revision,updated_at');
    const { data, error, status } = await (id === null
      ? query.order('updated_at', { ascending: false }).limit(1)
      : query.eq('id', id)
    ).retry(false);
    if (error) {
      return refuse(error, status);
    }
    const [row] = data as MatchRow[];
    return row ? { kind: 'ok' as const, match: toMatch(row) } : { kind: 'missing' as const };
  }

  return {
    findLatest: () => readOne(null),
    load: (id) => readOne(id),

    async readHeader(id) {
      const client = connect();
      const [{ data, error, status }, session] = await Promise.all([
        table().select('revision,editor_id,editor_user,updated_at').eq('id', id).retry(false),
        client.auth.getSession(),
      ]);
      if (error) {
        return refuse(error, status);
      }
      const row = data[0] as
        | { revision: number; editor_id: string | null; editor_user: string | null; updated_at: string }
        | undefined;
      return row
        ? {
            kind: 'ok',
            header: {
              revision: row.revision,
              editorId: row.editor_id,
              isEditorMe: row.editor_user !== null && row.editor_user === session.data.session?.user.id,
              updatedAt: row.updated_at,
            },
          }
        : { kind: 'missing' };
    },

    async save(text, editor, base) {
      const { data, error, status } = await connect().rpc('save_match', {
        document: JSON.parse(text) as unknown,
        editor,
        base_revision: base,
      });
      if (!error) {
        return { kind: 'ok', revision: data as number };
      }
      if (error.code === 'PT409' || error.code === 'PT423') {
        return { kind: error.code === 'PT409' ? 'conflict' : 'locked' };
      }
      return refuse(error, status);
    },

    async claim(id, editor, takeOver) {
      const { data, error, status } = await connect().rpc('claim_match', {
        match_id: id,
        editor,
        take_over: takeOver,
      });
      return error ? refuse(error, status) : { kind: data ? 'ok' : 'locked' };
    },

    async release(id, editor) {
      await connect().rpc('release_match', { match_id: id, editor });
    },
  };
}

export const supabaseMatches = createRemoteMatches();
