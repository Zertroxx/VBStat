// Wybór w statystykach zaawansowanych: widok, sekcja, układ liczb i zawodnik.
import type { PlayerRole } from '../data/roles';
import type { StatMode } from '../domain/statFormulas';
import type { Id } from './ids';
import type { SectionId } from './statSections';

export type StatView = 'player' | 'compare' | 'team';

// Przechowuje to ekran, który pokazuje statystyki.
export interface StatViewState {
  view: StatView;
  sectionId: SectionId;
  mode: StatMode;
  playerId: Id | null; // null: pierwszy z listy
  role: PlayerRole | null; // filtr porównania; null: wszystkie
  sorting: { metricId: string; isAscending: boolean } | null;
  isLegendOpen: boolean;
}

export const FIRST_VIEW: StatViewState = {
  view: 'player',
  sectionId: 'summary',
  mode: 'total',
  playerId: null,
  role: null,
  sorting: null,
  isLegendOpen: true,
};
