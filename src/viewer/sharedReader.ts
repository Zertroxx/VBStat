// Odczyt przez link do drużyny. Baza oddaje tylko to, co wolno zobaczyć z danym
// kodem (docs/BAZA.md, punkt 1).
// Tylko część biblioteki od zapytań: bez logowania i plików strona jest dużo lżejsza.
import { PostgrestClient } from '@supabase/postgrest-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from '../database/project';
import { readMatch } from '../storage/matchFormat';
import type { Match, MatchCompetition, Score, SetStatus } from '../types';
import type { Id } from '../utils/ids';

export interface SharedListItem {
  id: Id;
  date: string | null;
  opponent: string | null;
  version: string; // zmienia się z każdą zmianą, którą widzi oglądający
  sets: { status: SetStatus; officialScore: Score | null }[];
  competition?: MatchCompetition | null;
  isFinished?: boolean; // zakończony przyciskiem „Zakończ mecz”
}

export interface SharedTeam {
  name: string;
  showsRecordings: boolean;
  matches: SharedListItem[]; // bez daty na górze, dalej od najnowszego
}

export interface SharedMatch {
  match: Match;
  hiddenPlayers: Id[];
}

// invalid: link jest zły, wyłączony albo zastąpiony nowym. outdated: strona jest
// starsza niż zapis meczu i trzeba ją odświeżyć.
export type ReadProblem = 'invalid' | 'offline' | 'unavailable' | 'outdated';
export type Answer<T> = { kind: 'ok'; value: T } | { kind: ReadProblem };

export interface SharedReader {
  readTeam(code: string): Promise<Answer<SharedTeam>>;
  // invalid: meczu nie widać już przez ten link.
  readMatch(code: string, item: Pick<SharedListItem, 'id' | 'version'>): Promise<Answer<SharedMatch>>;
}

interface MatchResponse {
  version: string;
  hiddenPlayers: Id[];
  document: unknown;
}

const copyKey = (id: Id) => `vbstat-ogladaj:${id}`;

// Kopia na czas otwartej karty, żeby odświeżenie strony nie pobierało od nowa
// meczu, który się nie zmienił.
function readCopy(id: Id, version: string): MatchResponse | null {
  try {
    const copy = JSON.parse(sessionStorage.getItem(copyKey(id)) ?? 'null') as MatchResponse | null;
    return copy?.version === version ? copy : null;
  } catch {
    return null;
  }
}

function saveCopy(id: Id, response: MatchResponse) {
  try {
    sessionStorage.setItem(copyKey(id), JSON.stringify(response));
  } catch {
    // Bez kopii mecz pobierze się ponownie.
  }
}

type Client = Pick<SupabaseClient, 'rpc'>;

// Zawsze sam klucz publiczny, nigdy zapamiętane logowanie: strona działa tak samo
// u admina i u oglądających.
const connectAnonymously = (): Client =>
  new PostgrestClient(`${SUPABASE_URL}/rest/v1`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  }) as unknown as Client;

export function createSharedReader(connect: () => Client = connectAnonymously): SharedReader {
  let client: Client | null = null;

  async function ask<T>(name: string, params: object): Promise<Answer<T>> {
    client ??= connect();
    const { data, error } = await client.rpc(name, params);
    if (error) {
      return { kind: navigator.onLine ? 'unavailable' : 'offline' };
    }
    return data === null ? { kind: 'invalid' } : { kind: 'ok', value: data as T };
  }

  return {
    readTeam: (code) => ask<SharedTeam>('shared_team', { code }),

    async readMatch(code, { id, version }) {
      let response = readCopy(id, version);
      if (!response) {
        const answer = await ask<MatchResponse>('shared_match', { code, match_id: id });
        if (answer.kind !== 'ok') {
          return answer;
        }
        response = answer.value;
        saveCopy(id, response);
      }
      const result = readMatch(JSON.stringify(response.document));
      if (result.kind !== 'match') {
        return { kind: result.kind === 'newer' ? 'outdated' : 'unavailable' };
      }
      return { kind: 'ok', value: { match: result.match, hiddenPlayers: response.hiddenPlayers } };
    },
  };
}

export const sharedReader = createSharedReader();
