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

// Gdzie zawodnik przyjmował. Z przodu to skróty, wybierane tylko ręcznie.
export const receptionZoneNames: Record<Rotation, string> = {
  4: '4 przód, lewa',
  3: '3 przód, środek',
  2: '2 przód, prawa',
  5: '5 lewa',
  6: '6 środek',
  1: '1 prawa',
};
