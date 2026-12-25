// Drużyny zalogowanej osoby: pobieranie z bazy, zapis zmian i praca bez internetu.
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { RemoteTeams } from '../database/remoteTeams';
import type { StoredTeamData } from '../domain/teamSync';
import type { TeamData } from '../types';

type Connection = 'loading' | 'ready' | 'offline' | 'failed';

interface State {
  userId: string | null;
  data: StoredTeamData | null; // null: jeszcze nic nie pobrano
  connection: Connection;
  isSaving: boolean;
  problem: string | null; // dlaczego ostatniej zmiany nie zapisano
}

export function useRemoteTeams(remote: RemoteTeams, userId: string | null, isSignedIn: boolean) {
  const start = (id: string | null): State => ({
    userId: id,
    data: id === null ? null : remote.readCopy(id),
    connection: 'loading',
    isSaving: false,
    problem: null,
  });
  const [state, setState] = useState(() => start(userId));
  // Odpowiedź na starsze pytanie, np. sprzed wylogowania, niczego nie zmienia.
  const latestRequest = useRef(0);
  const activeUser = useRef(userId);

  if (state.userId !== userId) {
    setState(start(userId));
  }

  // Spóźniona odpowiedź nie trafia do osoby, która zalogowała się w międzyczasie.
  function update(changes: Partial<State>) {
    setState((current) => (current.userId === userId ? { ...current, ...changes } : current));
  }

  async function reload() {
    if (userId === null) {
      return;
    }
    const request = ++latestRequest.current;
    const result = await remote.load();
    if (request !== latestRequest.current || activeUser.current !== userId) {
      return;
    }
    if (result.kind === 'ok') {
      remote.saveCopy(userId, result.data);
      update({ data: result.data, connection: 'ready' });
    } else {
      update({ connection: result.kind });
    }
  }

  const refresh = useEffectEvent(() => void reload());
  const loseConnection = useEffectEvent(() => update({ connection: 'offline' }));

  useEffect(() => {
    activeUser.current = userId;
    if (userId === null) {
      latestRequest.current += 1;
      remote.forgetCopy();
      return;
    }
    const first = setTimeout(refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', loseConnection);
    return () => {
      clearTimeout(first);
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', loseConnection);
    };
    // Ponowne zalogowanie po wygaśnięciu odświeża drużyny.
  }, [remote, userId, isSignedIn]);

  return {
    data: state.data,
    connection: state.connection,
    problem: state.problem,
    canChange: state.connection === 'ready' && !state.isSaving,
    reload,

    // true: zapisano i dane są już odświeżone.
    async change(next: TeamData): Promise<boolean> {
      const { data, connection, isSaving } = state;
      if (!data || connection !== 'ready' || isSaving) {
        return false;
      }
      update({ isSaving: true, problem: null });
      const result = await remote
        .save(data, next)
        .catch(() => ({ kind: 'failed' as const, text: 'Nie udało się zapisać zmian.' }));
      // Także po błędzie: część zmian mogła się zapisać, a dane mogły być stare.
      await reload();
      update({ isSaving: false, problem: result.kind === 'ok' ? null : result.text });
      return result.kind === 'ok';
    },
  };
}
