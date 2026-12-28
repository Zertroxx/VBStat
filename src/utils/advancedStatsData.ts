import type { AdvancedStats } from '../domain/advancedStats';
import type { Match, MatchSet } from '../types';
import type { StatView } from './statView';
import type { Id } from './ids';

// Stałe i pomocnicze dane statystyk zaawansowanych.
export const VIEWS: { id: StatView; label: string }[] = [
  { id: 'team', label: 'Drużyna' },
  { id: 'player', label: 'Zawodnik' },
  { id: 'compare', label: 'Porównanie' },
];

const NO_NUMBER = 100;

export interface PlayerInfo {
  id: Id;
  number: number;
  name: string;
}

// Nazwa i numer z najnowszego meczu, w którym zawodnik był w składzie. Ukryci dla
// oglądających nie mają numeru i są na końcu.
export function findPlayers(matches: Match[], stats: AdvancedStats, hidden: Id[]): PlayerInfo[] {
  const known = new Map<Id, PlayerInfo>();
  for (const { players } of matches) {
    for (const { id, number, name } of players) {
      if (!known.has(id)) {
        known.set(id, { id, number: hidden.includes(id) ? NO_NUMBER : number, name });
      }
    }
  }
  return [...stats.players.keys()]
    .map((id) => known.get(id) ?? { id, number: NO_NUMBER, name: 'Nieznany zawodnik' })
    .toSorted((a, b) => a.number - b.number || a.name.localeCompare(b.name, 'pl'));
}

export const playerTitle = ({ number, name }: PlayerInfo) => (number === NO_NUMBER ? name : `#${number} ${name}`);

// Sety, w których coś zapisano. Sam skonfigurowany set nie ma czego pokazać.
export const playedSets = (match: Match): MatchSet[] =>
  match.sets.filter(({ timeline }) =>
    timeline.some(({ kind }) => kind === 'event' || kind === 'opponent')
  );

// Wiersz tabeli „Mecz po meczu” albo „Set po secie”.
export interface PartRow {
  id: Id; // mecz albo set
  title: string;
  detail: string;
  stats: AdvancedStats;
}
