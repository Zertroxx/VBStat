// Drużyny „w bazie” trzymane w pamięci, dla testów ekranów.
import type { RemoteTeams, SaveTeamsResult } from '../src/database/remoteTeams';
import type { StoredTeamData } from '../src/domain/teamSync';
import type { TeamData } from '../src/types';
import { newId } from '../src/utils/ids';

const store = (data: TeamData): StoredTeamData => ({
  ...data,
  memberships: data.memberships.map((item) => ({ ...item, id: newId() })),
});

export function fakeRemoteTeams(initial?: TeamData) {
  const server = {
    data: store(initial ?? { teams: [], players: [], memberships: [] }),
    isOffline: false,
    problem: null as SaveTeamsResult | null, // odpowiedź zamiast zapisu
    copies: new Map<string, StoredTeamData>(),
    saves: 0,
  };
  const remote: RemoteTeams = {
    load: async () => (server.isOffline ? { kind: 'offline' } : { kind: 'ok', data: server.data }),
    async save(_, next) {
      server.saves += 1;
      if (server.problem) {
        return server.problem;
      }
      server.data = store(next);
      return { kind: 'ok' };
    },
    readCopy: (userId) => server.copies.get(userId) ?? null,
    saveCopy: (userId, data) => void server.copies.set(userId, data),
    forgetCopy: () => server.copies.clear(),
  };
  return { remote, server };
}
