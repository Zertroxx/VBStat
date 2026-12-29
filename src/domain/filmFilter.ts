// Które akcje pokazuje ekran filmu. Te same warunki mają liczby w statystykach
// podstawowych i zaawansowanych, więc lista ma tyle akcji, ile wynosi kliknięta liczba.
import type { ActionId, AttackTypeId } from '../data/mockData';
import type { GameEvent, Match, MatchSet, TeamSide } from '../types';
import type { Id } from '../utils/ids';
import { rallyParts } from './advancedStats';
import type { RallyPart } from './advancedStats';
import { replaySet } from './replay';
import type { SetReplay } from './replay';
import { matchesSetting } from './settingSpread';
import type { SettingFilter } from './settingSpread';
import { matchesReception } from './receptions';
import type { ReceptionFilter } from './receptions';
import { rolesInSet } from './roles';

// To, czego nie widać po samym rodzaju i wyniku.
export const specialFilters = [
  { id: 'won', label: 'Punkty zdobyte' },
  { id: 'lost', label: 'Punkty stracone' },
  { id: 'break', label: 'Breakpoint' },
  { id: 'serves_won', label: 'Zagrywki w wygranych akcjach' },
  { id: 'assists', label: 'Asysty' },
] as const;

// null: każdy rodzaj akcji.
export type ActionFilter = ActionId | (typeof specialFilters)[number]['id'] | null;

// 'team': zdarzenia przypisane drużynie, 'ours': wszystkie nasze, bez uproszczonych
// zdarzeń przeciwnika. null: wszystkie.
export type PersonFilter = Id | 'team' | 'ours' | null;

export interface FilmFilter {
  scopeId: Id | null; // mecz albo set; null: wszystkie podane mecze
  person: PersonFilter;
  action: ActionFilter;
  resultIds: string[]; // puste: każdy wynik
  attackType?: AttackTypeId | null; // tylko ataki tego rodzaju; null: bez tego ograniczenia
  setting?: SettingFilter | null; // tylko wystawy z rozkładu; null: bez tego ograniczenia
  reception?: ReceptionFilter | null; // tylko przyjęcia z tej strefy i rotacji
}

export function matchesFilter(
  event: GameEvent,
  { replay, parts }: Pick<FilmSet, 'replay' | 'parts'>,
  { person, action, resultIds, attackType, setting, reception }: Omit<FilmFilter, 'scopeId'>
): boolean {
  if (person !== null) {
    if (event.kind !== 'event' || (person !== 'ours' && event.playerId !== person)) {
      return false;
    }
  }
  if (attackType && replay.contexts.get(event.id)?.attackType !== attackType) {
    return false;
  }
  if (setting) {
    const target = parts.get(event.id)?.settingTarget;
    if (!target || !matchesSetting(target, setting)) {
      return false;
    }
  }
  if (reception) {
    const record = parts.get(event.id)?.reception;
    if (!record || !matchesReception(record, reception)) {
      return false;
    }
  }
  if (action === null) {
    return true;
  }
  if (action === 'won' || action === 'lost') {
    const winner: TeamSide = action === 'won' ? 'us' : 'opponent';
    return replay.contexts.get(event.id)?.point === winner;
  }
  if (action === 'break') {
    return parts.get(event.id)?.isBreak === true;
  }
  if (action === 'serves_won') {
    return parts.get(event.id)?.isServeWon === true;
  }
  if (action === 'assists') {
    return parts.get(event.id)?.isAssist === true;
  }
  return (
    event.kind === 'event' &&
    event.actionId === action &&
    (resultIds.length === 0 || resultIds.includes(event.resultId))
  );
}

export interface FilmSet {
  match: Match;
  set: MatchSet;
  replay: SetReplay;
  parts: Map<Id, RallyPart>;
}

export const filmSets = (matches: Match[]): FilmSet[] =>
  matches.flatMap((match) =>
    match.sets.map((set) => {
      const replay = replaySet(set);
      const roles = rolesInSet(set);
      const parts = new Map(
        replay.rallies.flatMap((rally) => [...rallyParts(rally, replay, set.config, roles)])
      );
      return { match, set, replay, parts };
    })
  );

export const inScope = ({ match, set }: FilmSet, scopeId: Id | null) =>
  scopeId === null || match.id === scopeId || set.id === scopeId;

// Zdarzenia pasujące do filtra, razem z setem, z którego pochodzą.
export function findEvents(sets: FilmSet[], filter: FilmFilter): { event: GameEvent; from: FilmSet }[] {
  return sets
    .filter((item) => inScope(item, filter.scopeId))
    .flatMap((from) =>
      from.set.timeline.flatMap((entry) =>
        (entry.kind === 'event' || entry.kind === 'opponent') &&
        matchesFilter(entry, from, filter)
          ? [{ event: entry, from }]
          : []
      )
    );
}
