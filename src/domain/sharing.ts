// Co widać przez link do drużyny (docs/BAZA.md, punkt 1). O dostępie decyduje baza,
// w funkcji linked_matches. Tu są te same zasady, ale tylko do podpowiedzi na ekranie.
import type { Id } from '../utils/ids';

export interface TeamLink {
  teamId: Id;
  isActive: boolean;
  createdAt: string; // kiedy powstał obecny kod
  from: string | null; // zakres dat meczów, razem z pierwszym i ostatnim dniem
  to: string | null;
  showsRecordings: boolean; // film i lista akcji
}

export interface SharedState {
  id: Id;
  teamId: Id;
  date: string | null;
  isShared: boolean;
}

export type HiddenReason = 'noLink' | 'noDate' | 'outOfRange';

// Dlaczego udostępnionego meczu nie widać przez link. null: widać.
export function hiddenReason(
  date: string | null,
  link: TeamLink | undefined
): HiddenReason | null {
  if (!link?.isActive) {
    return 'noLink';
  }
  if (link.from === null && link.to === null) {
    return null;
  }
  if (date === null) {
    return 'noDate';
  }
  const isInRange =
    (link.from === null || date >= link.from) && (link.to === null || date <= link.to);
  return isInRange ? null : 'outOfRange';
}

export function countVisible(matches: SharedState[], link: TeamLink): number {
  return matches.filter(
    ({ teamId, date, isShared }) =>
      teamId === link.teamId && isShared && hiddenReason(date, link) === null
  ).length;
}
