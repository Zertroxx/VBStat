// Wybór w statystykach zaawansowanych: widok, sekcja, układ liczb i zawodnik.
import type { PlayerRole } from '../data/roles';
import type { StatMode } from '../domain/statFormulas';
import type { Rotation } from '../types';
import type { Id } from './ids';
import type { AttackPhase } from '../domain/advancedStats';
import type { FilmFilter } from '../domain/filmFilter';
import type { ReceptionFilter } from '../domain/receptions';
import type { SettingFilter, SettingSituation } from '../domain/settingSpread';
import { findMetric } from './statSections';
import type { ReceptionMetric, SectionId, ZoneMetric } from './statSections';

export type StatView = 'player' | 'compare' | 'team';

// Liczba zaznaczona do obejrzenia na filmie. Sekcja jest w StatViewState.
export interface StatChoice {
  metricId: string;
  playerId: Id | null; // null: cała drużyna
  scopeId: Id | null; // mecz albo set; null: wszystkie wybrane mecze
  setting?: SettingFilter; // liczba z rozkładu wystaw; playerId to wtedy rozgrywający
  // Liczba z tabeli przyjęć w strefach. resultId null: każde przyjęcie.
  reception?: ReceptionFilter & { resultId: string | null };
}

// Przechowuje to ekran, który pokazuje statystyki.
export interface StatViewState {
  view: StatView;
  setId: Id | null; // tylko ten set; działa przy jednym wybranym meczu. null: całe mecze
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
  zone: Rotation | null; // kliknięta strefa: porównanie zawodników
  settingSituation: SettingSituation | null; // rozkład wystaw; null: wszystkie
  // Boisko ze strefami przyjęcia. zone null: całe boisko.
  receptionMetric: ReceptionMetric;
  receptionRotation: Rotation | null;
  receptionZone: Rotation | null;
  chosen: StatChoice | null;
}

export const FIRST_VIEW: StatViewState = {
  view: 'team',
  setId: null,
  sectionId: 'summary',
  mode: 'total',
  playerId: null,
  role: null,
  sorting: null,
  isLegendOpen: true,
  attackPhase: null,
  attackRotation: null,
  zoneMetric: 'points',
  zone: null,
  settingSituation: null,
  receptionMetric: 'positive',
  receptionRotation: null,
  receptionZone: null,
  chosen: null,
};

// Czego dotyczy zaznaczona liczba, zapisane jako filtr ekranu filmu.
export function choiceFilter(
  { metricId, playerId, scopeId, setting, reception }: StatChoice,
  sectionId: SectionId
): FilmFilter | null {
  const film = findMetric(sectionId, metricId)?.film;
  if (!film) {
    return null;
  }
  // Punkty drużyny w statystykach nie obejmują błędów i punktów przeciwnika.
  const isPoints = film.action === 'won' || film.action === 'lost';
  return {
    ...film,
    resultIds: reception?.resultId ? [reception.resultId] : film.resultIds,
    scopeId,
    person: playerId ?? (isPoints ? 'ours' : null),
    setting,
    reception: reception && { zone: reception.zone, rotation: reception.rotation },
  };
}
