import type { ActionResult, ActionType, Assignee } from '../data/mockData';

// Komu można przypisać zdarzenie. Ustawienie wyniku ma pierwszeństwo przed
// ustawieniem rodzaju akcji. Zanim wybierzemy akcję, dozwolone jest wszystko.
export function getAssignee(
  action: ActionType | undefined,
  result?: ActionResult
): Assignee {
  return result?.assignee ?? action?.assignee ?? 'either';
}
