// Lista meczów zalogowanej osoby: pobierana po otwarciu ekranu i po każdej
// zmianie, która mogła ją zmienić.
import { useEffect, useState } from 'react';
import type { MatchEntry, MatchSync, SyncState } from '../database/matchSync';
import type { ListedMatch } from '../database/remoteMatches';
import type { Id } from '../utils/ids';

export type ListConnection = 'loading' | 'ready' | 'offline' | 'failed' | 'signedOut';

export function useMatchList(
  sync: MatchSync | null,
  syncState: SyncState | null,
  isVisible: boolean,
  isSignedIn: boolean
) {
  const [answer, setAnswer] = useState<{
    connection: ListConnection;
    listed: ListedMatch[] | null;
  }>({ connection: 'loading', listed: null });
  const [round, setRound] = useState(0);
  const reload = () => setRound((current) => current + 1);

  // Po wysłaniu zmian w bazie jest coś nowego.
  const status = syncState?.status;
  const waiting = syncState?.waiting.length;
  useEffect(() => {
    if (!sync || !isVisible || !isSignedIn) {
      return;
    }
    let isLatest = true;
    void sync
      .list()
      .catch(() => ({ kind: 'failed' as const }))
      .then((result) => {
        if (isLatest) {
          setAnswer(
            result.kind === 'ok'
              ? { connection: 'ready', listed: result.matches }
              : { connection: result.kind === 'offline' ? 'offline' : 'failed', listed: null }
          );
        }
      });
    return () => {
      isLatest = false;
    };
  }, [sync, isVisible, isSignedIn, status, waiting, round]);

  useEffect(() => {
    window.addEventListener('online', reload);
    window.addEventListener('offline', reload);
    return () => {
      window.removeEventListener('online', reload);
      window.removeEventListener('offline', reload);
    };
  }, []);

  const connection = isSignedIn ? answer.connection : 'signedOut';
  const entries: MatchEntry[] =
    sync && isVisible && connection !== 'loading'
      ? sync.entries(isSignedIn ? answer.listed : null)
      : [];

  return {
    connection,
    entries,
    listedCount: connection === 'ready' ? (answer.listed?.length ?? null) : null, // ile jest w bazie
    reload,
    // Od razu po usunięciu, zanim przyjdzie nowa lista.
    forget: (id: Id) =>
      setAnswer((current) => ({
        ...current,
        listed: current.listed?.filter((match) => match.id !== id) ?? null,
      })),
  };
}
