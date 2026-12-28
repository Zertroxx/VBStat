// Rozgrywki drużyn zalogowanej osoby. Pobierane przy wejściu na ekran, na którym
// je widać, a bez internetu brane z kopii w przeglądarce.
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { CompetitionChange, RemoteCompetitions } from '../database/remoteCompetitions';
import type { Competition, MatchCompetition } from '../types';
import type { Id } from '../utils/ids';
import { newId } from '../utils/ids';

export interface Competitions {
  list: Competition[];
  canAdd: boolean; // false: brak połączenia z bazą
  problem: string | null; // dlaczego ostatniej zmiany nie zapisano
  // Zwraca rozgrywki do wybrania, także te, które już miały tę nazwę.
  add(teamId: Id, name: string): Promise<MatchCompetition | null>;
  // true: zapisano w bazie.
  change(id: Id, change: CompetitionChange): Promise<boolean>;
}

interface State {
  userId: string | null;
  list: Competition[];
  isReady: boolean;
  problem: string | null;
}

export function useCompetitions(
  remote: RemoteCompetitions,
  userId: string | null,
  isNeeded: boolean
): Competitions {
  const start = (id: string | null): State => ({
    userId: id,
    list: (id !== null && remote.readCopy(id)) || [],
    isReady: false,
    problem: null,
  });
  const [state, setState] = useState(() => start(userId));
  // Spóźniona odpowiedź nie trafia do osoby, która zalogowała się w międzyczasie.
  const activeUser = useRef(userId);

  if (state.userId !== userId) {
    setState(start(userId));
  }

  function update(change: (current: State) => Partial<State>) {
    setState((current) =>
      current.userId === userId ? { ...current, ...change(current) } : current
    );
  }

  async function reload() {
    if (userId === null) {
      return;
    }
    const result = await remote.load().catch(() => ({ kind: 'failed' as const }));
    if (activeUser.current !== userId) {
      return;
    }
    if (result.kind === 'ok') {
      remote.saveCopy(userId, result.competitions);
      update(() => ({ list: result.competitions, isReady: true }));
    } else {
      update(() => ({ isReady: false }));
    }
  }

  const refresh = useEffectEvent(() => void reload());

  useEffect(() => {
    activeUser.current = userId;
    if (userId === null) {
      remote.forgetCopy();
    }
  }, [remote, userId]);

  useEffect(() => {
    if (userId === null || !isNeeded) {
      return;
    }
    const first = setTimeout(refresh);
    window.addEventListener('online', refresh);
    return () => {
      clearTimeout(first);
      window.removeEventListener('online', refresh);
    };
  }, [userId, isNeeded]);

  // Zapisana zmiana od razu widać na liście i w kopii.
  function keep(change: (list: Competition[]) => Competition[]) {
    update((current) => {
      const list = change(current.list).toSorted((a, b) => a.name.localeCompare(b.name, 'pl'));
      remote.saveCopy(userId!, list);
      return { list, problem: null };
    });
  }

  return {
    list: state.list,
    canAdd: state.isReady,
    problem: state.problem,

    async add(teamId, name) {
      const trimmed = name.trim();
      const same = state.list.find(
        (item) =>
          item.teamId === teamId &&
          item.name.localeCompare(trimmed, 'pl', { sensitivity: 'accent' }) === 0
      );
      if (same) {
        return { id: same.id, name: same.name };
      }
      if (userId === null || !trimmed) {
        return null;
      }
      const competition = { id: newId(), teamId, name: trimmed, isFinished: false };
      const result = await remote.add(competition).catch(() => ({
        kind: 'failed' as const,
        text: 'Nie udało się dodać rozgrywek.',
      }));
      if (activeUser.current !== userId) {
        return null;
      }
      if (result.kind !== 'ok') {
        update(() => ({ problem: result.text }));
        return null;
      }
      keep((list) => [...list, competition]);
      return { id: competition.id, name: competition.name };
    },

    async change(id, change) {
      if (userId === null) {
        return false;
      }
      const result = await remote.change(id, change).catch(() => ({
        kind: 'failed' as const,
        text: 'Nie udało się zapisać zmiany.',
      }));
      if (activeUser.current !== userId) {
        return false;
      }
      if (result.kind !== 'ok') {
        update(() => ({ problem: result.text }));
        return false;
      }
      keep((list) => list.map((item) => (item.id === id ? { ...item, ...change } : item)));
      return true;
    },
  };
}
