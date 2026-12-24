// Czego aplikacja potrzebuje od zapisu. Ekrany i logika meczu znają tylko ten
// opis, a nie miejsce, w którym są dane.
//
// Zapis jest zawsze lokalny i natychmiastowy, więc rejestrowanie nigdy nie czeka
// na internet. Wysyłanie do bazy będzie działać za nim (docs/BAZA.md, punkt 3).
import type { Match, TeamData } from '../types';

export interface LoadedMatch {
  match: Match | null; // null: brak zapisu albo nie da się go odczytać
  canSave: boolean; // false: zapis zniszczyłby dane, których nie rozumiemy
  notice: string | null; // komunikat dla użytkownika
}

export interface LoadedTeams {
  data: TeamData;
  canSave: boolean; // jak w LoadedMatch
  notice: string | null;
}

export interface MatchStore {
  load(): LoadedMatch;
  save(match: Match): boolean; // false: zapis się nie udał

  // Zapisuje nowy bieżący mecz, a `kept` odkłada jako poprzedni. null: niczego
  // nie odkłada. false: nie udało się i oba dotychczasowe zapisy zostały.
  replace(kept: Match | null, next: Match): boolean;

  loadPrevious(): Match | null;

  // Zgłasza zmiany zrobione poza tą kartą. Zwraca funkcję, która to kończy.
  subscribe(onChange: (loaded: LoadedMatch) => void): () => void;
}

export interface TeamStore {
  load(): LoadedTeams;
  save(data: TeamData): boolean;
  subscribe(onChange: (loaded: LoadedTeams) => void): () => void;
}

export interface Stores {
  matches: MatchStore;
  teams: TeamStore;
}
