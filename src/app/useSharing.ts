// Udostępnianie na ekranach drużyn i listy meczów: pobierane po ich otwarciu
// i po każdej zmianie.
import { useEffect, useState } from 'react';
import type { RemoteSharing, Sharing, SharingOutcome } from '../database/remoteSharing';
import type { Id } from '../utils/ids';

export interface SharingControls {
  connection: 'loading' | 'ready' | 'failed';
  sharing: Sharing | null; // null: nic nie pobrano albo nie ma połączenia
  isBusy: boolean; // trwa zapis
  readCode: RemoteSharing['readCode'];
  // Tekst problemu albo null, gdy zmiana jest już w bazie i na ekranie.
  renewLink(teamId: Id): Promise<string | null>;
  disableLink(teamId: Id): Promise<string | null>;
  setRange(teamId: Id, from: string | null, to: string | null): Promise<string | null>;
  setRecordings(teamId: Id, isShown: boolean): Promise<string | null>;
  setShared(matchId: Id, isShared: boolean): Promise<string | null>;
  setHidden(playerId: Id, isHidden: boolean): Promise<string | null>;
}

const UNKNOWN = 'Nie udało się zapisać zmiany. Spróbuj ponownie.';

// refreshKey: zmienia się, gdy w bazie mogło przybyć coś nowego, np. wysłany mecz.
export function useSharing(
  remote: RemoteSharing,
  isVisible: boolean,
  refreshKey: string
): SharingControls {
  const [state, setState] = useState<Pick<SharingControls, 'connection' | 'sharing'>>({
    connection: 'loading',
    sharing: null,
  });
  const [isBusy, setIsBusy] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!isVisible) {
      return;
    }
    let isLatest = true;
    void load(remote).then((next) => {
      if (isLatest) {
        setState(next);
      }
    });
    return () => {
      isLatest = false;
    };
  }, [remote, isVisible, refreshKey, round]);

  useEffect(() => {
    const reload = () => setRound((current) => current + 1);
    window.addEventListener('online', reload);
    window.addEventListener('offline', reload);
    return () => {
      window.removeEventListener('online', reload);
      window.removeEventListener('offline', reload);
    };
  }, []);

  async function run(action: () => Promise<SharingOutcome>): Promise<string | null> {
    setIsBusy(true);
    const outcome = await action().catch(() => ({ kind: 'problem' as const, text: UNKNOWN }));
    // Także po błędzie: odpowiedź mogła nie dotrzeć, choć baza zapisała zmianę.
    setState(await load(remote));
    setIsBusy(false);
    return outcome.kind === 'ok' ? null : outcome.text;
  }

  return {
    ...state,
    isBusy,
    readCode: remote.readCode,
    renewLink: (teamId) => run(() => remote.renewLink(teamId)),
    disableLink: (teamId) => run(() => remote.disableLink(teamId)),
    setRange: (teamId, from, to) => run(() => remote.setRange(teamId, from, to)),
    setRecordings: (teamId, isShown) => run(() => remote.setRecordings(teamId, isShown)),
    setShared: (matchId, isShared) => run(() => remote.setShared(matchId, isShared)),
    setHidden: (playerId, isHidden) => run(() => remote.setHidden(playerId, isHidden)),
  };
}

async function load(
  remote: RemoteSharing
): Promise<Pick<SharingControls, 'connection' | 'sharing'>> {
  const result = await remote.load().catch(() => ({ kind: 'failed' as const }));
  return result.kind === 'ok'
    ? { connection: 'ready', sharing: result.sharing }
    : { connection: 'failed', sharing: null };
}
