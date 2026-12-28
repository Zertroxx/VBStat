// Rozgrywki „w bazie” trzymane w pamięci, dla testów ekranów.
import type { AddCompetitionResult, RemoteCompetitions } from '../src/database/remoteCompetitions';
import type { Competition } from '../src/types';

export function fakeRemoteCompetitions(initial: Competition[] = []) {
  const server = {
    data: [...initial],
    isOffline: false,
    problem: null as AddCompetitionResult | null, // odpowiedź zamiast dodania
    copies: new Map<string, Competition[]>(),
  };
  const remote: RemoteCompetitions = {
    load: async () =>
      server.isOffline ? { kind: 'offline' } : { kind: 'ok', competitions: server.data },
    async add(competition) {
      if (server.problem) {
        return server.problem;
      }
      server.data = [...server.data, competition];
      return { kind: 'ok' };
    },
    async change(id, change) {
      if (server.problem) {
        return server.problem;
      }
      server.data = server.data.map((item) => (item.id === id ? { ...item, ...change } : item));
      return { kind: 'ok' };
    },
    readCopy: (userId) => server.copies.get(userId) ?? null,
    saveCopy: (userId, competitions) => void server.copies.set(userId, competitions),
    forgetCopy: () => server.copies.clear(),
  };
  return { remote, server };
}
