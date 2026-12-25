// Drużyny i zawodnicy w bazie: odczyt, zapis różnic i kopia do oglądania bez
// internetu. Kto co może zmienić, pilnuje baza (docs/BAZA.md, punkt 1).
import type { SupabaseClient } from '@supabase/supabase-js';
import { planTeamChanges } from '../domain/teamSync';
import type { StoredTeamData, TeamChange } from '../domain/teamSync';
import type { TeamData } from '../types';
import type { Id } from '../utils/ids';
import { getClient } from './client';

export const TEAMS_COPY_KEY = 'vbstat:database-teams';

export type LoadTeamsResult =
  | { kind: 'ok'; data: StoredTeamData }
  | { kind: 'offline' | 'failed' };

// text: dlaczego nie zapisano, gotowe do pokazania.
export type SaveTeamsResult = { kind: 'ok' } | { kind: 'offline' | 'failed'; text: string };

export interface RemoteTeams {
  load(): Promise<LoadTeamsResult>;
  save(current: StoredTeamData, next: TeamData): Promise<SaveTeamsResult>;
  readCopy(userId: string): StoredTeamData | null; // ostatnio pobrane
  saveCopy(userId: string, data: StoredTeamData): void;
  forgetCopy(): void;
}

interface Answer {
  data: unknown;
  error: { code?: string } | null;
  status: number; // 0: nie było odpowiedzi
}

const PROBLEMS: Record<string, string> = {
  '42501': 'Nie masz uprawnień do tej zmiany. Może ją zrobić admin.',
  '23503': 'Nie można usunąć, bo w bazie jest mecz z tą drużyną lub zawodnikiem.',
  '23P01': 'Okresy tej osoby w drużynie by się nałożyły. Sprawdź daty.',
};

function send(client: SupabaseClient, change: TeamChange): PromiseLike<Answer> {
  switch (change.kind) {
    case 'addTeam': {
      const { id, name, isArchived } = change.team;
      // Bez odczytu w tym samym pytaniu: reguły widzą nową drużynę dopiero po zapisie.
      return client.from('teams').insert({ id, name, is_archived: isArchived });
    }
    case 'changeTeam': {
      const { id, name, isArchived } = change.team;
      return client.from('teams').update({ name, is_archived: isArchived }).eq('id', id).select('id');
    }
    case 'removeTeam':
      return client.from('teams').delete().eq('id', change.id).select('id');
    case 'addPlayer': {
      const { teamId, number, from } = change.membership;
      return client.rpc('add_player', {
        player_id: change.player.id,
        team_id: teamId,
        name: change.player.name,
        number,
        starts_on: from,
      });
    }
    case 'changePlayer': {
      const { id, name, isArchived } = change.player;
      return client.from('players').update({ name, is_archived: isArchived }).eq('id', id).select('id');
    }
    case 'removePlayer':
      return client.from('players').delete().eq('id', change.id).select('id');
    case 'addPeriod': {
      const { playerId, teamId, number, from, to } = change.membership;
      return client
        .from('memberships')
        .insert({ player_id: playerId, team_id: teamId, number, starts_on: from, ends_on: to })
        .select('id');
    }
    case 'changePeriod': {
      const { number, from, to } = change.period;
      return client
        .from('memberships')
        .update({ number, starts_on: from, ends_on: to })
        .eq('id', change.id)
        .select('id');
    }
    case 'removePeriod':
      return client.from('memberships').delete().eq('id', change.id).select('id');
  }
}

interface NamedRow {
  id: Id;
  name: string;
  is_archived: boolean;
}

interface MembershipRow {
  id: string;
  player_id: Id;
  team_id: Id;
  number: number;
  starts_on: string | null;
  ends_on: string | null;
}

const toNamed = ({ id, name, is_archived }: NamedRow) => ({ id, name, isArchived: is_archived });

export function createRemoteTeams(connect: () => SupabaseClient = getClient): RemoteTeams {
  return {
    async load() {
      const client = connect();
      const [teams, players, memberships] = await Promise.all([
        client.from('teams').select('id,name,is_archived'),
        client.from('players').select('id,name,is_archived'),
        client.from('memberships').select('id,player_id,team_id,number,starts_on,ends_on'),
      ]);
      const answers = [teams, players, memberships];
      if (answers.some(({ error }) => error)) {
        return { kind: answers.some(({ status }) => status === 0) ? 'offline' : 'failed' };
      }
      return {
        kind: 'ok',
        data: {
          teams: (teams.data as NamedRow[])
            .map(toNamed)
            .toSorted((a, b) => a.name.localeCompare(b.name, 'pl')),
          players: (players.data as NamedRow[]).map(toNamed),
          memberships: (memberships.data as MembershipRow[]).map((row) => ({
            id: row.id,
            playerId: row.player_id,
            teamId: row.team_id,
            number: row.number,
            from: row.starts_on,
            to: row.ends_on,
          })),
        },
      };
    },

    async save(current, next) {
      const client = connect();
      const changes = planTeamChanges(current, next);
      for (const [index, change] of changes.entries()) {
        const { data, error, status } = await send(client, change);
        // Reguły nie zgłaszają błędu, tylko pomijają niedozwolony wiersz.
        const isSkipped = !error && Array.isArray(data) && data.length === 0;
        if (!error && !isSkipped) {
          continue;
        }
        const partly = index > 0 ? ' Część zmian jest już zapisana, więc sprawdź listę.' : '';
        if (status === 0) {
          return { kind: 'offline', text: `Brak połączenia z bazą, więc zmian nie zapisano.${partly}` };
        }
        const text =
          PROBLEMS[isSkipped ? '42501' : (error?.code ?? '')] ??
          'Baza nie przyjęła zmian. Spróbuj ponownie.';
        return { kind: 'failed', text: text + partly };
      }
      return { kind: 'ok' };
    },

    readCopy(userId) {
      try {
        const saved = JSON.parse(localStorage.getItem(TEAMS_COPY_KEY) ?? 'null') as {
          userId: string;
          data: StoredTeamData;
        } | null;
        const isReadable =
          saved?.userId === userId &&
          [saved.data?.teams, saved.data?.players, saved.data?.memberships].every(Array.isArray);
        return isReadable ? saved.data : null;
      } catch {
        return null;
      }
    },

    saveCopy(userId, data) {
      try {
        localStorage.setItem(TEAMS_COPY_KEY, JSON.stringify({ userId, data }));
      } catch {
        // Bez kopii drużyny widać tylko z internetem.
      }
    },

    forgetCopy() {
      try {
        localStorage.removeItem(TEAMS_COPY_KEY);
      } catch {
        // Przeglądarka nie pozwala na zapis, więc kopii nie ma.
      }
    },
  };
}

export const supabaseTeams = createRemoteTeams();
