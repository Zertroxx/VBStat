// Zapis w pamięci zamiast w przeglądarce. Potwierdza, że aplikacja korzysta
// tylko z opisu w storage/stores.ts.
import { createStartingTeamData } from '../src/data/startingTeam';
import type { LoadedMatch, Stores } from '../src/storage/stores';
import type { Match, TeamData } from '../src/types';

export function createMemoryStores(initial: { match?: Match; teams?: TeamData } = {}) {
  const saved = {
    match: initial.match ?? null,
    previous: null as Match | null,
    teams: initial.teams ?? createStartingTeamData(),
  };
  const listeners = new Set<(loaded: LoadedMatch) => void>();
  const settings = { isFull: false }; // true: zapis się nie udaje

  const stores: Stores = {
    matches: {
      load: () => ({ match: saved.match, canSave: true, notice: null }),
      save(match) {
        if (!settings.isFull) {
          saved.match = match;
        }
        return !settings.isFull;
      },
      replace(kept, next) {
        if (!settings.isFull) {
          saved.previous = kept ?? saved.previous;
          saved.match = next;
        }
        return !settings.isFull;
      },
      loadPrevious: () => saved.previous,
      subscribe(onChange) {
        listeners.add(onChange);
        return () => listeners.delete(onChange);
      },
    },
    teams: {
      load: () => ({ data: saved.teams, canSave: true, notice: null }),
      save(data) {
        saved.teams = data;
        return true;
      },
      subscribe: () => () => {},
    },
    playerOrder: { load: () => [], save() {} },
  };

  return {
    stores,
    saved,
    settings,
    listeners,
    changeElsewhere(loaded: LoadedMatch) {
      listeners.forEach((onChange) => onChange(loaded));
    },
  };
}
