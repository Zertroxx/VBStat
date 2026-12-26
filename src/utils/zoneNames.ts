import type { Rotation } from '../types';

// Skąd poszedł atak, patrząc na siatkę.
export const zoneNames: Record<Rotation, string> = {
  4: '4 lewe skrzydło',
  3: '3 środek',
  2: '2 prawe skrzydło',
  5: '5 tył, lewa',
  6: '6 pipe',
  1: '1 tył, prawa',
};
