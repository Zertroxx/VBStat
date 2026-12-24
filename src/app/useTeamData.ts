// Drużyny i zawodnicy: odczyt, zapis po każdej zmianie i zmiany z innych kart.
import { useEffect, useState } from 'react';
import { loadTeamData, parseTeamData, saveTeamData, TEAMS_KEY } from '../storage/teamStorage';
import type { TeamData } from '../types';

export function useTeamData() {
  const [loaded, setLoaded] = useState(loadTeamData);

  useEffect(() => {
    function handleStorage(change: StorageEvent) {
      const update =
        change.key === TEAMS_KEY && change.newValue !== null
          ? parseTeamData(change.newValue)
          : null;
      if (update) {
        setLoaded(update);
      }
    }

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  return {
    ...loaded,

    change(data: TeamData) {
      if (!loaded.canSave) {
        return;
      }
      const isSaved = saveTeamData(data);
      setLoaded({
        data,
        canSave: true,
        notice: isSaved
          ? null
          : 'Nie udało się zapisać drużyn w przeglądarce. Nie zamykaj strony i spróbuj ponownie.',
      });
    },
  };
}
