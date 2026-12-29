// Liczba zaznaczona w statystykach podstawowych i film otwarty z niej. Trzyma to
// ekran, który pokazuje statystyki, bo przy filmie chowa swoje przełączniki.
import { useState } from 'react';
import type { FilmFilter } from '../domain/filmFilter';
import { useStatFilm } from './useStatFilm';

export interface NumberChoice {
  rowId: string; // zawodnik, 'team' albo 'total'
  columnId: string;
  title: string;
  who: string;
  filter: FilmFilter;
}

export function useStatPick(canWatch: boolean) {
  const [choice, setChoice] = useState<NumberChoice | null>(null);
  const chosen = canWatch ? choice : null;
  const film = useStatFilm(chosen !== null);
  return { canPick: canWatch, chosen, choose: setChoice, film };
}

export type StatPick = ReturnType<typeof useStatPick>;
