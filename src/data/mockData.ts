
export type ActionId =
  | 'attack'
  | 'serve'
  | 'reception'
  | 'block'
  | 'defense'
  | 'setting'
  | 'other';

// Komu można przypisać zdarzenie: zawodnikowi, drużynie albo jednemu z nich do wyboru.
export type Assignee = 'player' | 'team' | 'either';

export interface ActionResult {
  id: string;
  label: string;
  assignee?: Assignee; // tylko gdy wynik ma inną zasadę niż jego rodzaj akcji
}

export interface ActionType {
  id: ActionId;
  label: string;
  assignee: Assignee; // zasada domyślna dla wszystkich wyników tej akcji
  results: ActionResult[];
  defaultResult?: string; // zaznaczony od razu po wybraniu akcji
}

export type AttackTypeId = 'after_set' | 'situational';

export interface AttackType {
  id: AttackTypeId;
  label: string;
}

// ID trafiają do zapisanych zdarzeń, więc nie należy ich zmieniać. Etykiety można.
// Definicje akcji i wyników: docs/KONCEPCJA.md, punkt 3.
// Kolejność rodzajów, zgodna z przebiegiem akcji, obowiązuje w panelu i w statystykach.
// Pole assignee ustala, czy zdarzenie dotyczy zawodnika, czy drużyny. Można je
// podać dla całego rodzaju akcji i nadpisać przy pojedynczym wyniku.
export const actionTypes: ActionType[] = [
  {
    id: 'serve',
    label: 'Zagrywka',
    assignee: 'player',
    defaultResult: 'in_play',
    results: [
      { id: 'ace', label: 'As' },
      { id: 'in_play', label: 'Udana' },
      { id: 'error', label: 'Błąd' },
    ],
  },
  {
    id: 'reception',
    label: 'Przyjęcie',
    assignee: 'player',
    defaultResult: 'positive',
    results: [
      { id: 'perfect', label: 'Perfekcyjne' },
      { id: 'positive', label: 'Pozytywne' },
      { id: 'negative', label: 'Negatywne' },
      { id: 'error', label: 'Błąd' },
    ],
  },
  {
    id: 'setting',
    label: 'Rozegranie',
    assignee: 'player',
    defaultResult: 'positive',
    results: [
      { id: 'positive', label: 'Pozytywne' },
      { id: 'negative', label: 'Negatywne' },
      { id: 'error', label: 'Błąd' },
      { id: 'situational', label: 'Wystawa sytuacyjna' },
    ],
  },
  {
    id: 'attack',
    label: 'Atak',
    assignee: 'player',
    defaultResult: 'defended',
    results: [
      { id: 'point', label: 'Punkt' },
      { id: 'defended', label: 'Nieskończony' },
      { id: 'blocked', label: 'Zablokowany' },
      { id: 'error', label: 'Błąd' },
    ],
  },
  {
    id: 'defense',
    label: 'Obrona',
    assignee: 'player',
    defaultResult: 'after_attack',
    results: [
      { id: 'after_attack', label: 'Obrona po ataku' },
      { id: 'cover', label: 'Asekuracja' },
      { id: 'freeball', label: 'Freeball' },
      { id: 'error', label: 'Błąd' },
    ],
  },
  {
    id: 'block',
    label: 'Blok',
    assignee: 'player',
    defaultResult: 'point',
    results: [
      { id: 'point', label: 'Punkt' },
      { id: 'touch', label: 'Wyblok' },
      { id: 'no_effect', label: 'Bez efektu' },
    ],
  },
  {
    id: 'other',
    label: 'Inne',
    assignee: 'either',
    results: [
      { id: 'net_fault', label: 'Błąd siatki' },
      { id: 'line_fault', label: 'Przekroczenie linii' },
      { id: 'out', label: 'Przebicie w aut' },
      { id: 'rotation_fault', label: 'Błąd rotacji', assignee: 'team' },
      { id: 'other', label: 'Inne' },
    ],
  },
];

export const attackTypes: AttackType[] = [
  { id: 'after_set', label: 'Atak po wystawie' },
  { id: 'situational', label: 'Atak sytuacyjny' },
];
