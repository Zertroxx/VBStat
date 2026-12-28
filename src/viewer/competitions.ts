// Rozgrywki, które widać w udostępnionych meczach.
import type { MatchCompetition } from '../types';
import type { Id } from '../utils/ids';
import { datedFirst } from '../utils/matchListText';
import type { SharedListItem } from './sharedReader';

export const isInProgress = ({ sets }: SharedListItem) => sets.some(({ status }) => status !== 'finished');

// Po nazwie, każde raz.
export function sharedCompetitions(items: SharedListItem[]): MatchCompetition[] {
  const known = new Map(
    items.flatMap(({ competition }) => (competition ? [[competition.id, competition]] : []))
  );
  return [...known.values()].toSorted((a, b) => a.name.localeCompare(b.name, 'pl'));
}

export const competitionMatches = (items: SharedListItem[], id: Id) =>
  datedFirst(items).filter(({ competition }) => competition?.id === id);

// Na początek te, w których grano ostatnio.
export const latestCompetition = (items: SharedListItem[]) =>
  datedFirst(items).find(({ competition }) => competition)?.competition?.id ?? null;
