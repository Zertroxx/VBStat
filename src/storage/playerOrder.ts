// Własna kolejność koszulek w panelu rejestracji, osobno dla każdej drużyny.
// To ustawienie tej przeglądarki, a nie dane meczu, więc nie ma go w pliku meczu.
import { isId } from '../utils/ids';
import type { Id } from '../utils/ids';
import type { PlayerOrderStore } from './stores';

export const PLAYER_ORDER_KEY = 'vbstat:player-order';

type SavedOrders = Record<Id, Id[]>;

// Uszkodzone ustawienie pomijamy: wraca kolejność domyślna.
function loadAll(): SavedOrders {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PLAYER_ORDER_KEY) ?? '{}');
    return Object.fromEntries(
      Object.entries(saved ?? {}).filter(
        ([teamId, order]) => isId(teamId) && Array.isArray(order) && order.every(isId)
      )
    ) as SavedOrders;
  } catch {
    return {};
  }
}

export const browserPlayerOrderStore: PlayerOrderStore = {
  load: (teamId) => loadAll()[teamId] ?? [],

  save(teamId, order) {
    try {
      localStorage.setItem(PLAYER_ORDER_KEY, JSON.stringify({ ...loadAll(), [teamId]: order }));
    } catch {
      // Brak miejsca: kolejność zadziała do odświeżenia strony.
    }
  },
};
