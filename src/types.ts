// Wspólne typy używane w kilku plikach aplikacji.
import type { ActionId, AttackTypeId } from './data/mockData';

// Pojedyncze zdarzenie, np. przyjęcie lub atak konkretnego zawodnika.
// Przechowuje same ID; nazwy do wyświetlenia daje utils/eventDisplay.ts.
export interface VolleyballEvent {
  id: number;
  timeSeconds: number; // czas w nagraniu, w sekundach
  playerId: number | 'team';
  actionId: ActionId;
  resultId: string;
  attackTypeId: AttackTypeId | null; // tylko dla ataku
  isFavorite: boolean;
}

// Akcja, czyli grupa zdarzeń należących do jednej wymiany.
export interface ActionGroup {
  id: number;
  events: VolleyballEvent[];
}

// Wybór w panelu: ID zawodnika, cała drużyna albo nic.
export type SelectedPlayer = number | 'team' | null;
