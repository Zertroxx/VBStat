// Role zawodników w secie (KONCEPCJA, punkt 9.10). W danych zapisujemy samo ID.
export type PlayerRole = 'setter' | 'opposite' | 'receiver' | 'middle' | 'libero';

export const playerRoles: { id: PlayerRole; label: string }[] = [
  { id: 'setter', label: 'Rozgrywający' },
  { id: 'opposite', label: 'Atakujący' },
  { id: 'receiver', label: 'Przyjmujący' },
  { id: 'middle', label: 'Środkowy' },
  { id: 'libero', label: 'Libero' },
];

export function roleLabel(role: PlayerRole): string {
  return playerRoles.find(({ id }) => id === role)?.label ?? role;
}
