// Rozkład wystaw: do kogo idą piłki, w jakiej sytuacji i w której rotacji
// (KONCEPCJA, punkt 11.1). Skuteczność liczą te same wzory co w ataku.
import type { Rotation } from '../types';
import type { Id } from '../utils/ids';
import type { AdvancedLine, AttackPhase, SettingTarget } from './advancedStats';

// Wystawa sytuacyjna należy też do swojej grupy, np. po złym przyjęciu.
export type SettingSituation = AttackPhase | 'situational';

// Które wystawy: ten sam warunek mają liczby w tabelach i lista na filmie.
export interface SettingFilter {
  playerId: Id | 'team' | null; // do kogo; null: do każdego
  situation: SettingSituation | null; // null: każda
  rotation: Rotation | null | 'any'; // null: nieznana
}

export function matchesSetting(
  target: SettingTarget,
  { playerId, situation, rotation }: SettingFilter
): boolean {
  return (
    (playerId === null || target.playerId === playerId) &&
    (situation === null ||
      (situation === 'situational' ? target.isSituational : target.phase === situation)) &&
    (rotation === 'any' || target.rotation === rotation)
  );
}

export const settingTargets = (
  { settingList }: Pick<AdvancedLine, 'settingList'>,
  filter: SettingFilter
): SettingTarget[] =>
  settingList.flatMap(({ target }) => (target && matchesSetting(target, filter) ? [target] : []));
