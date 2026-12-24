// Zasady rotacji (KONCEPCJA, punkty 9.2 i 9.3).
import type { Rotation, TeamSide } from '../types';
import type { Id } from '../utils/ids';

export const ROTATIONS: Rotation[] = [1, 2, 3, 4, 5, 6];

export function isRotation(value: unknown): value is Rotation {
  return ROTATIONS.includes(value as Rotation);
}

// Kolejność: P1 → P6 → P5 → P4 → P3 → P2 → P1.
export function nextRotation(rotation: Rotation): Rotation {
  return (rotation === 1 ? 6 : rotation - 1) as Rotation;
}

export function previousRotation(rotation: Rotation): Rotation {
  return (rotation === 6 ? 1 : rotation + 1) as Rotation;
}

// Ile zmian rotacji dzieli dwie rotacje, licząc zgodnie z kolejnością (0–5).
export function rotationSteps(from: Rotation, to: Rotation): number {
  return (from - to + 6) % 6;
}

// Rotacja po własnej zagrywce. Decyduje wyłącznie to, kto zagrywa.
export function rotationAfterServe(
  rotation: Rotation,
  serverId: Id,
  lastServerId: Id | null,
  firstServe: TeamSide
): Rotation {
  // Pierwsza własna zagrywka: zmiana tylko wtedy, gdy set zaczęliśmy przyjęciem.
  const changes =
    lastServerId === null ? firstServe === 'opponent' : serverId !== lastServerId;

  return changes ? nextRotation(rotation) : rotation;
}
