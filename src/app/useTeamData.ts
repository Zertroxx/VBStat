// Drużyny i zawodnicy: odczyt, zapis po każdej zmianie i zmiany z innych kart.
import { useEffect, useState } from 'react';
import type { TeamStore } from '../storage/stores';
import type { TeamData } from '../types';

export function useTeamData(store: TeamStore) {
  const [loaded, setLoaded] = useState(() => store.load());

  useEffect(() => store.subscribe(setLoaded), [store]);

  return {
    ...loaded,

    change(data: TeamData) {
      if (!loaded.canSave) {
        return;
      }
      const isSaved = store.save(data);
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
