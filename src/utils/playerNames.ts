// Nazwy zawodników bieżącego meczu. Pochodzą ze składu zapisanego w meczu,
// więc są poprawne także w meczu wczytanym z innego komputera.
import { createContext } from 'react';
import type { MatchPlayer } from '../types';
import type { Id } from './ids';

export type PlayerNames = (playerId: Id | 'team') => string;

export function playerNames(players: Pick<MatchPlayer, 'id' | 'name'>[]): PlayerNames {
  const names = new Map(players.map(({ id, name }) => [id, name]));
  return (playerId) =>
    playerId === 'team' ? 'Drużyna' : (names.get(playerId) ?? 'Nieznany zawodnik');
}

export const PlayerNamesContext = createContext<PlayerNames>(playerNames([]));
