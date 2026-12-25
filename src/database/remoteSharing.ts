// Udostępnianie w bazie: linki do drużyn, udostępnione mecze i ukryci zawodnicy.
// Kto co może zmienić, pilnuje baza (docs/BAZA.md, punkt 1).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SharedState, TeamLink } from '../domain/sharing';
import type { Id } from '../utils/ids';
import { getClient } from './client';

export interface Sharing {
  links: TeamLink[]; // bez kodów: te widzi tylko admin
  matches: SharedState[]; // wszystkie mecze zalogowanej osoby
  hiddenPlayers: Id[];
}

export type LoadSharingResult = { kind: 'ok'; sharing: Sharing } | { kind: 'offline' | 'failed' };

// problem: tekst dla użytkownika. Nic się wtedy nie zmieniło.
export type SharingOutcome = { kind: 'ok' } | { kind: 'problem'; text: string };

export interface RemoteSharing {
  load(): Promise<LoadSharingResult>;
  readCode(teamId: Id): Promise<{ kind: 'ok'; code: string | null } | { kind: 'problem'; text: string }>;
  renewLink(teamId: Id): Promise<SharingOutcome>; // tworzy albo wymienia
  disableLink(teamId: Id): Promise<SharingOutcome>;
  setRange(teamId: Id, from: string | null, to: string | null): Promise<SharingOutcome>;
  setRecordings(teamId: Id, isShown: boolean): Promise<SharingOutcome>;
  setShared(matchId: Id, isShared: boolean): Promise<SharingOutcome>;
  setHidden(playerId: Id, isHidden: boolean): Promise<SharingOutcome>;
}

const OFFLINE = 'Brak połączenia z bazą, więc nic się nie zmieniło. Spróbuj ponownie.';
const DENIED = 'Nie masz uprawnień do tej zmiany albo tej pozycji nie ma już w bazie.';
const FAILED = 'Baza nie przyjęła zmiany. Spróbuj ponownie.';

interface Answer {
  data: unknown;
  error: { code?: string } | null;
  status: number; // 0: nie było odpowiedzi
}

function problemOf({ error, status }: Answer): { kind: 'problem'; text: string } {
  return {
    kind: 'problem',
    text: status === 0 ? OFFLINE : error?.code === '42501' ? DENIED : FAILED,
  };
}

// Zmiana wiersza. Reguły nie zgłaszają błędu, tylko pomijają niedozwolony wiersz.
async function change(request: PromiseLike<Answer>): Promise<SharingOutcome> {
  const answer = await request;
  if (answer.error) {
    return problemOf(answer);
  }
  return (answer.data as unknown[]).length > 0 ? { kind: 'ok' } : { kind: 'problem', text: DENIED };
}

async function call(request: PromiseLike<Answer>): Promise<SharingOutcome> {
  const answer = await request;
  return answer.error ? problemOf(answer) : { kind: 'ok' };
}

interface LinkRow {
  team_id: Id;
  is_active: boolean;
  code_created_at: string;
  starts_on: string | null;
  ends_on: string | null;
  shows_recordings: boolean;
}

interface MatchRow {
  id: Id;
  team_id: Id;
  played_on: string | null;
  is_shared: boolean;
}

export function createRemoteSharing(connect: () => SupabaseClient = getClient): RemoteSharing {
  return {
    async load() {
      const client = connect();
      const answers = await Promise.all([
        client
          .from('team_links')
          .select('team_id,is_active,code_created_at,starts_on,ends_on,shows_recordings'),
        client.from('matches').select('id,team_id,played_on,is_shared'),
        client.from('players').select('id').eq('is_hidden', true),
      ]);
      const [links, matches, players] = answers;
      if (answers.some(({ error }) => error)) {
        return { kind: answers.some(({ status }) => status === 0) ? 'offline' : 'failed' };
      }
      return {
        kind: 'ok',
        sharing: {
          links: (links.data as LinkRow[]).map((row) => ({
            teamId: row.team_id,
            isActive: row.is_active,
            createdAt: row.code_created_at,
            from: row.starts_on,
            to: row.ends_on,
            showsRecordings: row.shows_recordings,
          })),
          matches: (matches.data as MatchRow[]).map((row) => ({
            id: row.id,
            teamId: row.team_id,
            date: row.played_on,
            isShared: row.is_shared,
          })),
          hiddenPlayers: (players.data as { id: Id }[]).map(({ id }) => id),
        },
      };
    },

    async readCode(teamId) {
      const answer: Answer = await connect().rpc('team_link_code', { team_id: teamId });
      return answer.error ? problemOf(answer) : { kind: 'ok', code: answer.data as string | null };
    },

    renewLink: (teamId) => call(connect().rpc('renew_team_link', { team_id: teamId })),
    disableLink: (teamId) => call(connect().rpc('disable_team_link', { team_id: teamId })),

    setRange: (teamId, from, to) =>
      change(
        connect()
          .from('team_links')
          .update({ starts_on: from, ends_on: to })
          .eq('team_id', teamId)
          .select('team_id')
      ),
    setRecordings: (teamId, isShown) =>
      change(
        connect()
          .from('team_links')
          .update({ shows_recordings: isShown })
          .eq('team_id', teamId)
          .select('team_id')
      ),
    setShared: (matchId, isShared) =>
      change(
        connect().from('matches').update({ is_shared: isShared }).eq('id', matchId).select('id')
      ),
    setHidden: (playerId, isHidden) =>
      change(
        connect().from('players').update({ is_hidden: isHidden }).eq('id', playerId).select('id')
      ),
  };
}

export const supabaseSharing = createRemoteSharing();
