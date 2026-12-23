
export interface Player {
  id: number;
  number: number;
  name: string;
}

export type ActionId =
  | 'attack'
  | 'serve'
  | 'reception'
  | 'block'
  | 'defense'
  | 'setting'
  | 'other';

export interface ActionResult {
  id: string;
  label: string;
}

export interface ActionType {
  id: ActionId;
  label: string;
  allowsTeam: boolean; // czy zdarzenie można przypisać do całej drużyny
  results: ActionResult[];
}

export type AttackTypeId = 'after_set' | 'situational';

export interface AttackType {
  id: AttackTypeId;
  label: string;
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

// ID trafiają do zapisanych zdarzeń, więc nie należy ich zmieniać. Etykiety można.
// "Drużynę" można wybrać tylko dla akcji z allowsTeam: true.
export const actionTypes: ActionType[] = [
  {
    id: 'attack',
    label: 'Atak',
    allowsTeam: false,
    results: [
      { id: 'point', label: 'Punkt' },
      { id: 'defended', label: 'Wybroniony' },
      { id: 'blocked', label: 'Zablokowany' },
      { id: 'error', label: 'Błąd' },
    ],
  },
  {
    id: 'serve',
    label: 'Zagrywka',
    allowsTeam: false,
    results: [
      { id: 'ace', label: 'As' },
      { id: 'in_play', label: 'Udana' },
      { id: 'error', label: 'Błąd' },
    ],
  },
  {
    id: 'reception',
    label: 'Przyjęcie',
    allowsTeam: false,
    results: [
      { id: 'perfect', label: 'Perfekcyjne' },
      { id: 'positive', label: 'Pozytywne' },
      { id: 'negative', label: 'Negatywne' },
      { id: 'error', label: 'Błąd' },
    ],
  },
  {
    id: 'block',
    label: 'Blok',
    allowsTeam: false,
    results: [
      { id: 'point', label: 'Punkt' },
      { id: 'touch', label: 'Wyblok' },
      { id: 'no_effect', label: 'Bez efektu' },
    ],
  },
  {
    id: 'defense',
    label: 'Obrona',
    allowsTeam: false,
    results: [
      { id: 'defended', label: 'Obrona' },
      { id: 'counterattack', label: 'Obrona do kontry' },
      { id: 'error', label: 'Błąd' },
    ],
  },
  {
    id: 'setting',
    label: 'Rozegranie',
    allowsTeam: false,
    results: [
      { id: 'positive', label: 'Pozytywne' },
      { id: 'negative', label: 'Negatywne' },
    ],
  },
  {
    id: 'other',
    label: 'Inne',
    allowsTeam: true,
    results: [
      { id: 'net_fault', label: 'Błąd siatki' },
      { id: 'line_fault', label: 'Przekroczenie linii' },
      { id: 'out', label: 'Przebicie w aut' },
      { id: 'other', label: 'Inne' },
    ],
  },
];

export const attackTypes: AttackType[] = [
  { id: 'after_set', label: 'Atak po wystawie' },
  { id: 'situational', label: 'Atak sytuacyjny' },
];

export const defaultAttackType: AttackTypeId = 'after_set';
