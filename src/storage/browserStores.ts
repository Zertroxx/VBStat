// Zapis w tej przeglądarce, używany przez aplikację.
import { browserMatchStore } from './matchStorage';
import type { Stores } from './stores';
import { browserTeamStore } from './teamStorage';

export const browserStores: Stores = {
  matches: browserMatchStore,
  teams: browserTeamStore,
};
