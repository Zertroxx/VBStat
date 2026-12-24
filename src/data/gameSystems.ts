// Systemy gry (KONCEPCJA, punkt 9.9). Zapisujemy samo ID, więc nazwę można zmienić.
export type GameSystem = 'full_5_1' | 'simplified_5_1';

export const DEFAULT_GAME_SYSTEM: GameSystem = 'full_5_1';

export const gameSystems: { id: GameSystem; label: string; description: string }[] = [
  {
    id: 'full_5_1',
    label: '5-1 Pełny',
    description:
      'Dwóch środkowych w szóstce. Libero spoza szóstki zmienia ich w drugiej linii i nie zagrywa.',
  },
  {
    id: 'simplified_5_1',
    label: '5-1 Uproszczony',
    description:
      'Jeden środkowy i libero w szóstce. Środkowy gra zawsze z przodu, libero zawsze z tyłu i to on zagrywa.',
  },
];
