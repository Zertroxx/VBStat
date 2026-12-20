
export interface Player {
  id: number;
  number: number;
  name: string;
}

export interface ActionType {
  id: string;
  label: string;
  results: string[];
}

export const roster: Player[] = [
  { id: 1, number: 16, name: 'Marek S.' },
  { id: 2, number: 7, name: 'Tomek K.' },
  { id: 3, number: 12, name: 'Paweł W.' },
  { id: 4, number: 4, name: 'Kuba M.' },
  { id: 5, number: 9, name: 'Michał P.' },
  { id: 6, number: 3, name: 'Bartek L.' },
  { id: 7, number: 11, name: 'Adam R.' },
  { id: 8, number: 5, name: 'Piotr Z.' },
  { id: 9, number: 2, name: 'Kamil D.' },
  { id: 10, number: 8, name: 'Łukasz C.' },
  { id: 11, number: 13, name: 'Daniel B.' },
  { id: 12, number: 6, name: 'Filip N.' },
  { id: 13, number: 10, name: 'Szymon G.' },
  { id: 14, number: 14, name: 'Oskar J.' },
];

export const actionTypes: ActionType[] = [
  {
    id: 'attack',
    label: 'Atak',
    results: ['Punkt', 'Wybroniony', 'Zablokowany', 'Błąd'],
  },
  {
    id: 'serve',
    label: 'Zagrywka',
    results: ['As', 'Udana', 'Błąd'],
  },
  {
    id: 'reception',
    label: 'Przyjęcie',
    results: ['Perfekcyjne', 'Pozytywne', 'Negatywne', 'Błąd'],
  },
  {
    id: 'block',
    label: 'Blok',
    results: ['Punkt', 'Wyblok', 'Bez efektu'],
  },
  {
    id: 'defense',
    label: 'Obrona',
    results: ['Obrona', 'Obrona do kontry', 'Błąd'],
  },
  {
    id: 'setting',
    label: 'Rozegranie',
    results: ['Pozytywne', 'Negatywne'],
  },
  {
    id: 'other',
    label: 'Inne',
    results: [
      'Błąd siatki',
      'Przekroczenie linii',
      'Przebicie w aut',
      'Inne',
    ],
  },
];
