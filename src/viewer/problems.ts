// Dlaczego nie ma czego pokazać. button: czy ponowna próba może pomóc.
import type { ReadProblem } from './sharedReader';

export const PROBLEMS: Record<ReadProblem, { title: string; text: string; button: string | null }> = {
  invalid: {
    title: 'Link jest nieaktualny',
    text: 'Poproś o nowy osobę, która prowadzi statystyki drużyny.',
    button: null,
  },
  offline: {
    title: 'Brak internetu',
    text: 'Sprawdź połączenie i spróbuj ponownie.',
    button: 'Spróbuj ponownie',
  },
  unavailable: {
    title: 'Chwilowo niedostępne',
    text: 'Nie udało się pobrać danych. Spróbuj ponownie za jakiś czas.',
    button: 'Spróbuj ponownie',
  },
  outdated: {
    title: 'Jest nowsza wersja strony',
    text: 'Odśwież stronę, żeby zobaczyć ten mecz.',
    button: null,
  },
};
