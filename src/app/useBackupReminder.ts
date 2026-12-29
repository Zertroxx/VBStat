// Przypomnienie o kopii zapasowej w menu. Listę meczów z bazy pobiera tylko wtedy,
// gdy ostatnia kopia z tej przeglądarki jest stara albo jej nie ma. Bez
// internetu i przy błędzie po prostu nic nie pokazuje.
import { useEffect, useState } from 'react';
import type { MatchSync } from '../database/matchSync';
import { readLastBackup } from '../storage/backupFile';
import { backupReminder, isBackupDue } from '../utils/backupText';

export function useBackupReminder(sync: MatchSync | null, isShown: boolean): string | null {
  const [reminder, setReminder] = useState<string | null>(null);

  useEffect(() => {
    if (!sync || !isShown) {
      return;
    }
    const lastBackup = readLastBackup();
    if (!isBackupDue(lastBackup, new Date())) {
      return;
    }
    let isLatest = true;
    void sync
      .list()
      .catch(() => null)
      .then((answer) => {
        if (isLatest && answer?.kind === 'ok') {
          const changes = answer.matches.map(({ updatedAt }) => updatedAt);
          setReminder(backupReminder(lastBackup, changes, new Date()));
        }
      });
    // Po wyjściu z menu zapomina, więc po pobraniu kopii pasek nie wraca.
    return () => {
      isLatest = false;
      setReminder(null);
    };
  }, [sync, isShown]);

  return reminder;
}
