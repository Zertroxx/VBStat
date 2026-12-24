
import type { Id } from '../utils/ids';
import { legacyPlayerIds } from './legacyPlayerIds';

export interface Player {
  id: Id;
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
}

export type AttackTypeId = 'after_set' | 'situational';

export interface AttackType {
  id: AttackTypeId;
  label: string;
}

export const roster: Player[] = [
  { id: legacyPlayerIds[1], number: 16, name: 'Marek S.' },
  { id: legacyPlayerIds[2], number: 7, name: 'Tomek K.' },
  { id: legacyPlayerIds[3], number: 12, name: 'Paweł W.' },
  { id: legacyPlayerIds[4], number: 4, name: 'Kuba M.' },
  { id: legacyPlayerIds[5], number: 9, name: 'Michał P.' },
  { id: legacyPlayerIds[6], number: 3, name: 'Bartek L.' },
  { id: legacyPlayerIds[7], number: 11, name: 'Adam R.' },
  { id: legacyPlayerIds[8], number: 5, name: 'Piotr Z.' },
  { id: legacyPlayerIds[9], number: 2, name: 'Kamil D.' },
  { id: legacyPlayerIds[10], number: 8, name: 'Łukasz C.' },
  { id: legacyPlayerIds[11], number: 13, name: 'Daniel B.' },
  { id: legacyPlayerIds[12], number: 6, name: 'Filip N.' },
  { id: legacyPlayerIds[13], number: 10, name: 'Szymon G.' },
  { id: legacyPlayerIds[14], number: 14, name: 'Oskar J.' },
];

// ID trafiają do zapisanych zdarzeń, więc nie należy ich zmieniać. Etykiety można.
// Definicje akcji i wyników: docs/KONCEPCJA.md, punkt 3.
// Pole assignee ustala, czy zdarzenie dotyczy zawodnika, czy drużyny. Można je
// podać dla całego rodzaju akcji i nadpisać przy pojedynczym wyniku.
export const actionTypes: ActionType[] = [
  {
    id: 'attack',
    label: 'Atak',
    assignee: 'player',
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
    assignee: 'player',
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
    assignee: 'player',
    results: [
      { id: 'point', label: 'Punkt' },
      { id: 'touch', label: 'Wyblok' },
      { id: 'no_effect', label: 'Bez efektu' },
    ],
  },
  {
    id: 'defense',
    label: 'Obrona',
    assignee: 'player',
    results: [
      { id: 'defended', label: 'Obrona' },
      { id: 'counterattack', label: 'Obrona do kontry' },
      { id: 'error', label: 'Błąd' },
    ],
  },
  {
    id: 'setting',
    label: 'Rozegranie',
    assignee: 'player',
    results: [
      { id: 'positive', label: 'Pozytywne' },
      { id: 'negative', label: 'Negatywne' },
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

export const defaultAttackType: AttackTypeId = 'after_set';
