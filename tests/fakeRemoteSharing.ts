// Udostępnianie „w bazie” trzymane w pamięci, dla testów ekranów.
import type { RemoteSharing, SharingOutcome } from '../src/database/remoteSharing';
import type { TeamLink } from '../src/domain/sharing';
import type { Match } from '../src/types';
import type { Id } from '../src/utils/ids';
import type { fakeRemoteMatches } from './fakeRemoteMatches';

type MatchServer = ReturnType<typeof fakeRemoteMatches>['server'];

export function fakeRemoteSharing(matches?: MatchServer) {
  const server = {
    links: new Map<Id, TeamLink & { code: string }>(),
    shared: new Set<Id>(),
    hidden: new Set<Id>(),
    isOffline: false,
    problem: null as string | null, // odpowiedź zamiast zapisu
    codes: 0,
  };
  const change = (apply: () => void): SharingOutcome => {
    if (server.problem) {
      return { kind: 'problem', text: server.problem };
    }
    apply();
    return { kind: 'ok' };
  };
  const toggle = (set: Set<Id>, id: Id, isOn: boolean) => void (isOn ? set.add(id) : set.delete(id));

  const remote: RemoteSharing = {
    async load() {
      if (server.isOffline) return { kind: 'offline' };
      return {
        kind: 'ok',
        sharing: {
          links: [...server.links.values()].map(({ teamId, isActive, createdAt, from, to, showsRecordings }) => ({
            teamId, isActive, createdAt, from, to, showsRecordings,
          })),
          matches: [...(matches?.rows.values() ?? [])].map(({ text }) => {
            const { id, team, date } = (JSON.parse(text) as { match: Match }).match;
            return { id, teamId: team.id, date, isShared: server.shared.has(id) };
          }),
          hiddenPlayers: [...server.hidden],
        },
      };
    },
    readCode: async (teamId) => ({ kind: 'ok', code: server.links.get(teamId)?.code || null }),
    renewLink: async (teamId) =>
      change(() => {
        server.codes += 1;
        const old = server.links.get(teamId);
        const createdAt = `2026-12-28T10:00:0${server.codes}Z`;
        server.links.set(teamId, {
          teamId, from: old?.from ?? null, to: old?.to ?? null, showsRecordings: old?.showsRecordings ?? false, isActive: true, createdAt, code: `kod${server.codes}`,
        });
      }),
    disableLink: async (teamId) =>
      change(() => void Object.assign(server.links.get(teamId)!, { isActive: false, code: '' })),
    setRange: async (teamId, from, to) =>
      change(() => void Object.assign(server.links.get(teamId)!, { from, to })),
    setRecordings: async (teamId, showsRecordings) =>
      change(() => void Object.assign(server.links.get(teamId)!, { showsRecordings })),
    setShared: async (id, isShared) => change(() => toggle(server.shared, id, isShared)),
    setHidden: async (id, isHidden) => change(() => toggle(server.hidden, id, isHidden)),
  };
  return { remote, server };
}
