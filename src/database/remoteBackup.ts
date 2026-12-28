// Kopia zapasowa całej bazy: pobranie i odtworzenie. Co wolno dodać, decyduje
// baza (docs/BAZA.md, punkt 5).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Id } from '../utils/ids';
import { getClient } from './client';

export const BACKUP_VERSION = 1;

export interface BackupTeam {
  id: Id;
  name: string;
  is_archived: boolean;
}

export interface BackupCompetition {
  id: Id;
  team_id: Id;
  name: string;
  is_finished: boolean;
}

export interface BackupPlayer extends BackupTeam {
  is_hidden: boolean;
}

export interface BackupPeriod {
  id: Id;
  player_id: Id;
  team_id: Id;
  number: number;
  starts_on: string | null;
  ends_on: string | null;
}

export interface BackupMatch {
  id: Id;
  document: unknown; // zapis meczu w formacie pliku
  revision: number;
  is_shared: boolean;
  updated_at: string;
}

export interface BackupStatistician {
  user_id: Id;
  team_id: Id;
}

export interface Backup {
  kind: 'vbstat-backup';
  backupVersion: number;
  exportedAt: string;
  teams: BackupTeam[];
  competitions?: BackupCompetition[]; // brak w starszych kopiach
  players: BackupPlayer[];
  memberships: BackupPeriod[];
  matches: BackupMatch[];
  statisticians: BackupStatistician[];
}

interface PlanPart<T = Id> {
  added: T[];
  same: number; // ile jest już w bazie
  different: T[]; // w bazie są inne dane i zostają bez zmian
  skipped: T[]; // nie da się dodać, bo nie ma takiego konta
}

export interface RestorePlan {
  teams: PlanPart;
  competitions: PlanPart;
  players: PlanPart;
  memberships: PlanPart;
  matches: PlanPart;
  statisticians: PlanPart<BackupStatistician>;
}

// uncertain: odpowiedź nie dotarła, więc nie wiadomo, czy dane się zapisały.
export type BackupRefusal = { kind: 'offline' | 'refused' | 'broken' | 'failed' | 'uncertain' };

export interface RemoteBackup {
  read(): Promise<{ kind: 'ok'; backup: Backup } | BackupRefusal>;
  // Tylko sprawdza, co by się stało.
  plan(backup: Backup): Promise<{ kind: 'ok'; plan: RestorePlan } | BackupRefusal>;
  restore(backup: Backup): Promise<{ kind: 'ok'; plan: RestorePlan } | BackupRefusal>;
}

function refuse(error: { code?: string }, status: number, isWriting: boolean): BackupRefusal {
  // Serwer pośredniczący też mógł przerwać czekanie na bazę.
  if (status === 0 || status === 502 || status === 504) {
    return { kind: isWriting ? 'uncertain' : 'offline' };
  }
  const code = error.code ?? '';
  if (code === '42501' || status === 401) {
    return { kind: 'refused' };
  }
  // Klasy 22 i 23: złe dane albo brak powiązanych, np. mecz bez drużyny.
  return { kind: /^2[23]/.test(code) ? 'broken' : 'failed' };
}

export function createRemoteBackup(connect: () => SupabaseClient = getClient): RemoteBackup {
  async function send(backup: Backup, apply: boolean) {
    const { data, error, status } = await connect().rpc('restore_backup', { backup, apply });
    return error
      ? refuse(error, status, apply)
      : { kind: 'ok' as const, plan: data as RestorePlan };
  }

  return {
    async read() {
      const { data, error, status } = await connect().rpc('export_backup');
      return error ? refuse(error, status, false) : { kind: 'ok', backup: data as Backup };
    },
    plan: (backup) => send(backup, false),
    restore: (backup) => send(backup, true),
  };
}

export const supabaseBackup = createRemoteBackup();
