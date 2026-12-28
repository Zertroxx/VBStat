// Rozgrywki drużyn w bazie: odczyt, dodawanie i kopia do wyboru bez internetu.
// Kto co może, pilnuje baza (docs/BAZA.md, punkt 1).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Competition } from '../types';
import type { Id } from '../utils/ids';
import { getClient } from './client';

export const COMPETITIONS_COPY_KEY = 'vbstat:database-competitions';

export type LoadCompetitionsResult =
  | { kind: 'ok'; competitions: Competition[] }
  | { kind: 'offline' | 'failed' };

// text: dlaczego nie zapisano, gotowe do pokazania.
export type CompetitionChange = Partial<Pick<Competition, 'name' | 'isFinished'>>;

export type AddCompetitionResult = { kind: 'ok' } | { kind: 'offline' | 'failed'; text: string };

export interface RemoteCompetitions {
  load(): Promise<LoadCompetitionsResult>;
  add(competition: Competition): Promise<AddCompetitionResult>;
  change(id: Id, change: CompetitionChange): Promise<AddCompetitionResult>;
  readCopy(userId: string): Competition[] | null; // ostatnio pobrane
  saveCopy(userId: string, competitions: Competition[]): void;
  forgetCopy(): void;
}

interface Row {
  id: Id;
  team_id: Id;
  name: string;
  is_finished: boolean;
}

export function createRemoteCompetitions(
  connect: () => SupabaseClient = getClient
): RemoteCompetitions {
  return {
    async load() {
      const { data, error, status } = await connect()
        .from('competitions')
        .select('id,team_id,name,is_finished');
      if (error) {
        return { kind: status === 0 ? 'offline' : 'failed' };
      }
      return {
        kind: 'ok',
        competitions: (data as Row[])
          .map((row) => ({
            id: row.id,
            teamId: row.team_id,
            name: row.name,
            isFinished: row.is_finished,
          }))
          .toSorted((a, b) => a.name.localeCompare(b.name, 'pl')),
      };
    },

    async add({ id, teamId, name }) {
      const { error, status } = await connect()
        .from('competitions')
        .insert({ id, team_id: teamId, name });
      if (!error) {
        return { kind: 'ok' };
      }
      if (status === 0) {
        return { kind: 'offline', text: 'Brak połączenia z bazą, więc rozgrywek nie dodano.' };
      }
      return {
        kind: 'failed',
        text:
          error.code === '42501'
            ? 'Nie masz uprawnień, żeby dodać rozgrywki tej drużynie.'
            : 'Baza nie przyjęła rozgrywek. Spróbuj ponownie.',
      };
    },

    async change(id, { name, isFinished }) {
      const { data, error, status } = await connect()
        .from('competitions')
        .update({ name, is_finished: isFinished })
        .eq('id', id)
        .select('id');
      if (status === 0) {
        return { kind: 'offline', text: 'Brak połączenia z bazą, więc zmiany nie zapisano.' };
      }
      // Reguły nie zgłaszają błędu, tylko pomijają niedozwolony wiersz.
      return !error && data.length > 0
        ? { kind: 'ok' }
        : { kind: 'failed', text: 'Baza nie przyjęła zmiany. Spróbuj ponownie.' };
    },

    readCopy(userId) {
      try {
        const saved = JSON.parse(localStorage.getItem(COMPETITIONS_COPY_KEY) ?? 'null') as {
          userId: string;
          competitions: Competition[];
        } | null;
        return saved?.userId === userId && Array.isArray(saved.competitions)
          ? saved.competitions
          : null;
      } catch {
        return null;
      }
    },

    saveCopy(userId, competitions) {
      try {
        localStorage.setItem(COMPETITIONS_COPY_KEY, JSON.stringify({ userId, competitions }));
      } catch {
        // Bez kopii rozgrywki widać tylko z internetem.
      }
    },

    forgetCopy() {
      try {
        localStorage.removeItem(COMPETITIONS_COPY_KEY);
      } catch {
        // Przeglądarka nie pozwala na zapis, więc kopii nie ma.
      }
    },
  };
}

export const supabaseCompetitions = createRemoteCompetitions();
