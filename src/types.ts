// Wspólne typy używane w kilku plikach aplikacji.

// Pojedyncze zdarzenie, np. przyjęcie lub atak konkretnego zawodnika.
export interface VolleyballEvent {
  id: number;
  time: string;
  player: string;
  action: string;
  result: string;
  detail: string | null;
  isFavorite: boolean;
}

// Akcja, czyli grupa zdarzeń należących do jednej wymiany.
export interface ActionGroup {
  id: number;
  events: VolleyballEvent[];
}

// Wybór w panelu: ID zawodnika, cała drużyna albo nic.
export type SelectedPlayer = number | 'team' | null;
