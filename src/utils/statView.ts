// Wybór w statystykach zaawansowanych: widok, sekcja, układ liczb i zawodnik.
import type { PlayerRole } from '../data/roles';
import type { StatMode } from '../domain/statFormulas';
import type { Rotation } from '../types';
import type { Id } from './ids';
import type { AttackPhase } from '../domain/advancedStats';
import type { SectionId, ZoneMetric } from './statSections';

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
  // Boisko ze strefami ataku. null: wszystkie ataki, każda rotacja.
  attackPhase: AttackPhase | null;
  attackRotation: Rotation | null;
  zoneMetric: ZoneMetric;
}

export const FIRST_VIEW: StatViewState = {
  view: 'player',
  sectionId: 'summary',
  mode: 'total',
  playerId: null,
  role: null,
  sorting: null,
  isLegendOpen: true,
  attackPhase: null,
  attackRotation: null,
  zoneMetric: 'points',
};
