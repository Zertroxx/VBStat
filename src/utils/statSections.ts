// Sekcje statystyk zaawansowanych: co pokazać w każdej z nich i jak to opisać.
// Same wzory są w domain/statFormulas.ts, a opisy w legendzie muszą się z nimi zgadzać.
import { actionTypes } from '../data/mockData';
import type { ActionId } from '../data/mockData';
import type { AdvancedLine, AdvancedStats, AttackCount, AttackPhase, Ratio } from '../domain/advancedStats';
import type { ActionFilter } from '../domain/filmFilter';
import { countAction } from '../domain/matchStats';
import {
  allAttacks,
  attackEfficiency,
  attackKill,
  inMode,
  percent,
  receptionErrors,
  receptionPerfect,
  receptionPositive,
  serveAces,
  serveEfficiency,
  serveErrors,
  servesWon,
  settingAccuracy,
} from '../domain/statFormulas';
import type { StatMode } from '../domain/statFormulas';
import type { ReceptionFilter } from '../domain/receptions';
import type { SettingFilter, SettingSituation } from '../domain/settingSpread';
import { receptionZoneNames } from './zoneNames';

type Tone = 'won' | 'lost';

// Akcje, z których składa się liczba (w procencie: licznik). Bez tego liczby nie da
// się wybrać do filmu, np. efektywności, która jest różnicą.
export interface FilmActions {
  action: NonNullable<ActionFilter>;
  resultIds: string[];
}

export interface NumberMetric {
  kind: 'number';
  id: string;
  label: string;
  value: (line: AdvancedLine) => number;
  tone?: Tone;
  isDifference?: boolean; // ze znakiem, a kolor zależy od wartości
  film?: FilmActions;
}

export interface PercentMetric {
  kind: 'percent';
  id: string;
  label: string;
  ratio: (line: AdvancedLine) => Ratio;
  detail?: (line: AdvancedLine) => string; // działanie zamiast "3/7"
  film?: FilmActions;
}

export type Metric = NumberMetric | PercentMetric;

export interface Rule {
  name: string;
  text: string;
}

export type SectionId = 'summary' | Exclude<ActionId, 'other'>;

export interface Section {
  id: SectionId;
  label: string;
  metrics: Metric[];
  rules: Rule[];
  teamRules?: Rule[]; // tylko w widoku drużyny
}

// Co pokazują kolory na boisku.
export type ReceptionMetric = 'positive' | 'perfect' | 'attempts' | 'errors';
export type ZoneMetric = 'points' | 'lost' | 'attempts' | 'kill' | 'efficiency';

// Gotowa wartość do pokazania.
export interface Shown {
  text: string;
  detail: string;
  tone?: Tone;
}

const NONE = '–';
const withMinus = (text: string) => text.replace('-', '−');

// Liczba w wybranym układzie. Średnie zawsze z jednym miejscem po przecinku, żeby
// kolumna była równa.
export function showNumber(value: number, mode: StatMode, line: AdvancedLine): string {
  const shown = inMode(value, mode, line);
  if (shown === null) {
    return NONE;
  }
  return withMinus(mode === 'total' ? String(shown) : shown.toFixed(1).replace('.', ','));
}

// Procent zawsze z liczbami, z których powstał.
export function showRatio(ratio: Ratio, detail = `${ratio.count}/${ratio.attempts}`): Shown {
  const value = percent(ratio);
  return value === null
    ? { text: NONE, detail: '' }
    : { text: withMinus(`${value}%`), detail };
}

const efficiencyDetail = (won: number, lost: number, attempts: number) =>
  `(${won} − ${lost}) / ${attempts}`;

export function showAttackEfficiency(count: AttackCount): Shown {
  return showRatio(
    attackEfficiency(count),
    efficiencyDetail(count.points, count.lost, count.attempts)
  );
}

export function showMetric(metric: Metric, line: AdvancedLine, mode: StatMode): Shown {
  if (metric.kind === 'percent') {
    return showRatio(metric.ratio(line), metric.detail?.(line));
  }
  const value = metric.value(line);
  const text = showNumber(value, mode, line);
  if (metric.isDifference) {
    return {
      text: value > 0 && text !== NONE ? `+${text}` : text,
      detail: '',
      tone: value > 0 ? 'won' : value < 0 ? 'lost' : undefined,
    };
  }
  return { text, detail: '', tone: value === 0 ? undefined : metric.tone };
}

// Ile akcji można obejrzeć po wybraniu tej liczby. 0: nie da się jej wybrać.
export function filmCount(metric: Metric, line: AdvancedLine): number {
  if (!metric.film) {
    return 0;
  }
  return metric.kind === 'number' ? metric.value(line) : metric.ratio(line).count;
}

// Do sortowania tabeli. null: brak prób, zawsze na końcu.
export function metricOrder(metric: Metric, line: AdvancedLine, mode: StatMode): number | null {
  if (metric.kind === 'number') {
    return inMode(metric.value(line), mode, line);
  }
  const { count, attempts } = metric.ratio(line);
  return attempts === 0 ? null : count / attempts;
}

const all = (actionId: ActionId, label: string): NumberMetric => ({
  kind: 'number',
  id: 'all',
  label,
  value: (line) => countAction(line, actionId),
  film: { action: actionId, resultIds: [] },
});

const result = (actionId: ActionId, resultId: string, label: string, tone?: Tone): NumberMetric => ({
  kind: 'number',
  id: resultId,
  label,
  value: (line) => line.results[actionId][resultId],
  tone,
  film: { action: actionId, resultIds: [resultId] },
});

const labelOf = (id: ActionId) => actionTypes.find((action) => action.id === id)!.label;

export const sections: Section[] = [
  {
    id: 'summary',
    label: 'Podsumowanie',
    metrics: [
      { kind: 'number', id: 'won', label: 'Zdobyte', value: ({ points }) => points.us, tone: 'won', film: { action: 'won', resultIds: [] } },
      { kind: 'number', id: 'break', label: 'Breakpoint', value: (line) => line.breakPoints, tone: 'won', film: { action: 'break', resultIds: [] } },
      { kind: 'number', id: 'lost', label: 'Stracone', value: ({ points }) => points.opponent, tone: 'lost', film: { action: 'lost', resultIds: [] } },
      {
        kind: 'number',
        id: 'ratio',
        label: 'Ratio',
        value: ({ points }) => points.us - points.opponent,
        isDifference: true,
      },
    ],
    rules: [
      { name: 'Zdobyte', text: 'punkty z ataku + asy + punkty blokiem' },
      { name: 'Breakpoint', text: 'punkty zdobyte w akcjach, w których zagrywała nasza drużyna' },
      { name: 'Stracone', text: 'błędy we wszystkich elementach + zablokowane ataki' },
      { name: 'Ratio', text: 'zdobyte − stracone' },
      {
        name: 'Karty elementów',
        text: '+ i − to punkty zdobyte i stracone w tym elemencie. Wzory pozostałych liczb są w legendzie jego zakładki.',
      },
    ],
    teamRules: [
      {
        name: 'Side-out',
        text: 'akcje wygrane przy zagrywce przeciwnika / wszystkie takie akcje',
      },
      { name: 'Własna zagrywka', text: 'akcje wygrane przy naszej zagrywce / wszystkie takie akcje' },
    ],
  },
  {
    id: 'serve',
    label: labelOf('serve'),
    metrics: [
      all('serve', 'Zagrywki'),
      { kind: 'percent', id: 'aces', label: 'Asy', ratio: serveAces, film: { action: 'serve', resultIds: ['ace'] } },
      { kind: 'percent', id: 'errors', label: 'Błędy', ratio: serveErrors, film: { action: 'serve', resultIds: ['error'] } },
      {
        kind: 'percent',
        id: 'efficiency',
        label: 'Efektywność',
        ratio: serveEfficiency,
        detail: (line) =>
          efficiencyDetail(line.results.serve.ace, line.results.serve.error, countAction(line, 'serve')),
      },
      { kind: 'percent', id: 'won', label: 'Akcje wygrane', ratio: servesWon, film: { action: 'serves_won', resultIds: [] } },
    ],
    rules: [
      { name: 'Asy', text: 'asy / zagrywki' },
      { name: 'Błędy', text: 'błędy / zagrywki' },
      { name: 'Efektywność', text: '(asy − błędy) / zagrywki. Może być ujemna.' },
      {
        name: 'Akcje wygrane',
        text: 'akcje wygrane przy zagrywce zawodnika / jego zagrywki',
      },
    ],
  },
  {
    id: 'reception',
    label: labelOf('reception'),
    metrics: [
      all('reception', 'Przyjęcia'),
      { kind: 'percent', id: 'positive', label: 'Pozytywne', ratio: receptionPositive, film: { action: 'reception', resultIds: ['perfect', 'positive'] } },
      { kind: 'percent', id: 'perfect', label: 'Perfekcyjne', ratio: receptionPerfect, film: { action: 'reception', resultIds: ['perfect'] } },
      { kind: 'percent', id: 'errors', label: 'Błędy', ratio: receptionErrors, film: { action: 'reception', resultIds: ['error'] } },
    ],
    rules: [
      { name: 'Pozytywne', text: '(perfekcyjne + pozytywne) / przyjęcia' },
      { name: 'Perfekcyjne', text: 'perfekcyjne / przyjęcia' },
      { name: 'Błędy', text: 'błędy / przyjęcia' },
      {
        name: 'Strefa: kto przyjmuje',
        text: 'dwaj przyjmujący i libero dzielą boisko na strefy 5, 6 i 1. Strefy 4, 3 i 2 to tylko przyjęcia ze strefą wybraną ręcznie, np. skróty.',
      },
      {
        name: 'Strefa: przyjmujący z przodu',
        text: 'z lewej (5). W P1, gdy atakujący zostaje na lewej, z prawej (1).',
      },
      {
        name: 'Strefa: przyjmujący z tyłu i libero',
        text: 'dwie pozostałe strefy, od lewej w kolejności 5, 6, 1 z ustawienia',
      },
      {
        name: 'Czego mapa nie pokazuje',
        text: 'dokładnego miejsca, w które spadła piłka',
      },
    ],
    teamRules: [
      {
        name: 'Side-out po dobrym',
        text: 'akcje wygrane po przyjęciu perfekcyjnym lub pozytywnym / wszystkie takie akcje',
      },
      {
        name: 'Side-out po złym',
        text: 'akcje wygrane po przyjęciu negatywnym / wszystkie takie akcje',
      },
    ],
  },
  {
    id: 'setting',
    label: labelOf('setting'),
    metrics: [
      all('setting', 'Wystawy'),
      { kind: 'number', id: 'assists', label: 'Asysty', value: (line) => line.assists, tone: 'won', film: { action: 'assists', resultIds: [] } },
      { kind: 'percent', id: 'accuracy', label: 'Dokładność', ratio: settingAccuracy, film: { action: 'setting', resultIds: ['positive'] } },
      result('setting', 'error', 'Błędy', 'lost'),
      result('setting', 'situational', 'Sytuacyjne'),
    ],
    rules: [
      { name: 'Asysty', text: 'wystawy, po których następny atak dał punkt' },
      { name: 'Dokładność', text: 'pozytywne / (pozytywne + negatywne + błędy)' },
      {
        name: 'Sytuacyjne',
        text: 'wystawy trudnych lub przypadkowych piłek. Nie liczą się do dokładności. W rozkładzie są też w swojej sytuacji, np. po złym przyjęciu, dlatego liczby na przyciskach nie sumują się do „Wszystkie”.',
      },
      { name: 'Do kogo poszła wystawa', text: 'do osoby, która zaatakowała zaraz po niej' },
      { name: 'Udział', text: 'wystawy do zawodnika / wszystkie wystawy, po których był atak' },
      {
        name: 'Skut. ataku',
        text: 'punkty / ataki, ten sam wzór co w „Ataku”. Tutaj liczą się ataki po wystawie, a w „Ataku” także te bez zapisanej wystawy.',
      },
      {
        name: 'Po dobrym i złym przyjęciu, kontratak',
        text: 'ten sam podział co w „Ataku”: pierwszy atak po przyjęciu albo każdy późniejszy i ataki przy naszej zagrywce',
      },
    ],
  },
  {
    id: 'attack',
    label: labelOf('attack'),
    metrics: [
      all('attack', 'Ataki'),
      result('attack', 'point', 'Punkty', 'won'),
      {
        kind: 'percent',
        id: 'kill',
        label: 'Skuteczność',
        ratio: (line) => attackKill(allAttacks(line)),
        film: { action: 'attack', resultIds: ['point'] },
      },
      {
        kind: 'percent',
        id: 'efficiency',
        label: 'Efektywność',
        ratio: (line) => attackEfficiency(allAttacks(line)),
        detail: (line) => {
          const { points, lost, attempts } = allAttacks(line);
          return efficiencyDetail(points, lost, attempts);
        },
      },
      result('attack', 'error', 'Błędy', 'lost'),
      result('attack', 'blocked', 'Zablokowane', 'lost'),
    ],
    rules: [
      { name: 'Skuteczność', text: 'punkty / ataki' },
      {
        name: 'Efektywność',
        text: '(punkty − błędy − zablokowane) / ataki. Może być ujemna.',
      },
      {
        name: 'Po dobrym przyjęciu',
        text: 'pierwszy atak po przyjęciu perfekcyjnym lub pozytywnym',
      },
      { name: 'Po złym przyjęciu', text: 'pierwszy atak po przyjęciu negatywnym' },
      { name: 'Kontratak', text: 'każdy późniejszy atak oraz ataki przy naszej zagrywce' },
      {
        name: 'Strefa',
        text: 'wynika z roli i z tego, czy zawodnik jest z przodu, czy z tyłu. Można ją zmienić ręcznie przy zapisie ataku.',
      },
    ],
  },
  {
    id: 'defense',
    label: labelOf('defense'),
    metrics: [
      result('defense', 'after_attack', 'Po ataku'),
      result('defense', 'cover', 'Asekuracje'),
      result('defense', 'freeball', 'Freeballe'),
      result('defense', 'error', 'Błędy', 'lost'),
    ],
    rules: [
      { name: 'Po ataku', text: 'podbite piłki po ataku przeciwnika' },
      { name: 'Asekuracje', text: 'podbite piłki po bloku na naszym ataku, tylko udane' },
      { name: 'Freeballe', text: 'odebrane łatwe piłki' },
      {
        name: 'Bez procentów',
        text: 'nie zapisujemy piłek, do których nikt nie miał szans dojść, więc skuteczności obrony nie da się policzyć',
      },
    ],
  },
  {
    id: 'block',
    label: labelOf('block'),
    metrics: [
      result('block', 'point', 'Punkty', 'won'),
      result('block', 'touch', 'Wybloki'),
      result('block', 'no_effect', 'Bez efektu'),
    ],
    rules: [
      { name: 'Punkty', text: 'bloki, które od razu dały punkt' },
      { name: 'Wybloki', text: 'blok dotknął piłki i gra trwa po naszej stronie' },
      { name: 'Bez efektu', text: 'blok dotknął piłki, ale gra trwa po stronie przeciwnika' },
      {
        name: 'Bez procentów',
        text: 'nie zapisujemy bloków ominiętych ani autów po bloku, więc skuteczności bloku nie da się policzyć',
      },
    ],
  },
];

// Ten sam wskaźnik poza swoją sekcją, więc z niepowtarzalnym ID i pełniejszą nazwą.
function borrow(sectionId: SectionId, metricId: string, label?: string): Metric {
  const metric = sections
    .find(({ id }) => id === sectionId)!
    .metrics.find(({ id }) => id === metricId)!;
  return { ...metric, id: `${sectionId}.${metricId}`, label: label ?? metric.label };
}

const countOf = (actionId: ActionId, resultId: string, label: string, tone?: Tone): Metric => ({
  ...result(actionId, resultId, label, tone),
  id: `${actionId}.${resultId}.count`,
});

// Karta jednego elementu w podsumowaniu: główna liczba, poboczne i to, w czym
// wskazujemy najlepszą osobę. Najlepszą wybiera liczba, a nie procent z kilku prób.
export interface SummaryCard {
  id: Exclude<SectionId, 'summary'>;
  label: string;
  none: string; // gdy nie było żadnej takiej akcji
  main: Metric;
  note?: Metric; // pod główną liczbą zamiast działania
  rest: Metric[];
  leader: { label: string; metric: Metric };
}

const positiveReceptions: NumberMetric = {
  kind: 'number',
  id: 'reception.positive.count',
  label: 'Pozytywne',
  value: ({ results: { reception } }) => reception.perfect + reception.positive,
};
const lostAttacks: NumberMetric = {
  kind: 'number',
  id: 'attack.lost',
  label: 'Stracone',
  value: (line) => allAttacks(line).lost,
  film: { action: 'attack', resultIds: ['error', 'blocked'] },
};

export const summaryCards: SummaryCard[] = [
  {
    id: 'serve',
    label: labelOf('serve'),
    none: 'bez zagrywek',
    main: borrow('serve', 'won'),
    rest: [countOf('serve', 'ace', 'Asy'), countOf('serve', 'error', 'Błędy')],
    leader: { label: 'Najwięcej asów', metric: countOf('serve', 'ace', 'Asy') },
  },
  {
    id: 'reception',
    label: labelOf('reception'),
    none: 'bez przyjęć',
    main: borrow('reception', 'positive'),
    rest: [borrow('reception', 'perfect'), countOf('reception', 'error', 'Błędy')],
    leader: { label: 'Najwięcej pozytywnych', metric: positiveReceptions },
  },
  {
    id: 'setting',
    label: labelOf('setting'),
    none: 'bez wystaw',
    main: { ...borrow('setting', 'assists'), tone: undefined } as Metric,
    note: borrow('setting', 'all'),
    rest: [borrow('setting', 'accuracy'), countOf('setting', 'error', 'Błędy')],
    leader: { label: 'Najwięcej asyst', metric: borrow('setting', 'assists') },
  },
  {
    id: 'attack',
    label: labelOf('attack'),
    none: 'bez ataków',
    main: borrow('attack', 'kill'),
    rest: [borrow('attack', 'efficiency'), lostAttacks],
    leader: { label: 'Najwięcej punktów', metric: borrow('attack', 'point') },
  },
  {
    id: 'defense',
    label: labelOf('defense'),
    none: 'bez obron',
    main: borrow('defense', 'after_attack', 'Obrony po ataku'),
    rest: [borrow('defense', 'cover'), countOf('defense', 'error', 'Błędy')],
    leader: { label: 'Najwięcej obron', metric: borrow('defense', 'after_attack') },
  },
  {
    id: 'block',
    label: labelOf('block'),
    none: 'bez bloków',
    main: borrow('block', 'point', 'Punkty blokiem'),
    rest: [borrow('block', 'touch')],
    leader: { label: 'Najwięcej punktów', metric: borrow('block', 'point') },
  },
];

// Kolumny porównania zawodników. W podsumowaniu po jednej lub dwie z każdego elementu.
const summaryColumns: Metric[] = [
  ...sections[0].metrics,
  countOf('serve', 'ace', 'Asy'),
  borrow('reception', 'positive', 'Przyj. pozyt.'),
  { ...borrow('setting', 'assists'), tone: undefined } as Metric,
  borrow('attack', 'kill', 'Skut. ataku'),
  borrow('defense', 'after_attack', 'Obrony'),
  { ...borrow('block', 'point', 'Bloki'), tone: undefined } as Metric,
];

export const compareColumns = ({ id, metrics }: Section): Metric[] =>
  id === 'summary' ? summaryColumns : metrics;

// Wskaźnik pokazywany w sekcji, także pożyczony z innej. Pełne nazwy są na kartach.
export function findMetric(sectionId: SectionId, metricId: string): Metric | undefined {
  const own = sections.find(({ id }) => id === sectionId)?.metrics ?? [];
  const borrowed =
    sectionId === 'summary' ? summaryCards.flatMap(({ main, rest }) => [main, ...rest]) : [];
  return [...own, ...borrowed].find(({ id }) => id === metricId);
}

// Nazwa liczby na pasku i dla czytnika ekranu. Pożyczona potrzebuje nazwy elementu.
export function metricTitle(sectionId: SectionId, metricId: string): string {
  const source = metricId.includes('.') ? metricId.split('.')[0] : sectionId;
  const section = sections.find(({ id }) => id === source)!;
  return `${section.label}, ${findMetric(sectionId, metricId)?.label}`;
}

// Wskaźniki całej drużyny, których nie ma żaden zawodnik.
export function teamRatios(sectionId: SectionId, stats: AdvancedStats): { label: string; ratio: Ratio }[] {
  if (sectionId === 'summary') {
    return [
      { label: 'Side-out', ratio: stats.sideOut },
      { label: 'Własna zagrywka', ratio: stats.ownServe },
    ];
  }
  return sectionId === 'reception'
    ? [
        { label: 'Side-out po dobrym', ratio: stats.sideOutAfterGood },
        { label: 'Side-out po złym', ratio: stats.sideOutAfterBad },
      ]
    : [];
}

export const attackPhases: { id: AttackPhase; label: string }[] = [
  { id: 'good_reception', label: 'Po dobrym przyjęciu' },
  { id: 'bad_reception', label: 'Po złym przyjęciu' },
  { id: 'counter', label: 'Kontratak' },
  { id: 'unknown', label: 'Bez zapisanego przyjęcia' }, // tylko gdy są takie ataki
];

export const settingSituations: { id: SettingSituation; label: string }[] = [
  ...attackPhases,
  { id: 'situational', label: 'Sytuacyjne' },
];

// Np. "do #4 Bartek, P4, po złym przyjęciu".
export function settingTitle(
  { situation, rotation }: SettingFilter,
  target: string // do kogo
): string {
  return [
    `do ${target}`,
    rotation !== 'any' && (rotation === null ? 'nieznana rotacja' : `P${rotation}`),
    settingSituations.find(({ id }) => id === situation)?.label.toLowerCase(),
  ]
    .filter(Boolean)
    .join(', ');
}

// Np. "strefa 5 lewa, P4". Pusta: całe boisko i każda rotacja.
export function receptionTitle({ zone, rotation }: ReceptionFilter): string {
  return [
    zone !== 'any' && (zone === null ? 'nieznana strefa' : `strefa ${receptionZoneNames[zone]}`),
    rotation !== 'any' && (rotation === null ? 'nieznana rotacja' : `P${rotation}`),
  ]
    .filter(Boolean)
    .join(', ');
}

export const statModes: { id: StatMode; label: string; rule: string }[] = [
  { id: 'total', label: 'Suma', rule: 'Pozostałe liczby to suma z wybranych meczów.' },
  {
    id: 'per_match',
    label: 'Średnia na mecz',
    rule: 'Pozostałe liczby to suma podzielona przez rozegrane mecze.',
  },
  {
    id: 'per_set',
    label: 'Średnia na set',
    rule: 'Pozostałe liczby to suma podzielona przez rozegrane sety.',
  },
];

// Osoby z największą liczbą, np. „#4 Bartek (3)”. null: nikt nie ma ani jednej.
export function leaders(metric: Metric, people: { title: string; line: AdvancedLine }[], mode: StatMode): string | null {
  const ranked = people.map(({ title, line }) => ({
    title,
    line,
    value: metricOrder(metric, line, mode) ?? 0,
  }));
  const highest = Math.max(0, ...ranked.map(({ value }) => value));
  if (highest === 0) {
    return null;
  }
  const best = ranked.filter(({ value }) => value === highest);
  const { text } = showMetric(metric, best[0].line, mode);
  if (best.length > 3) {
    return `kilka osób (po ${text})`;
  }
  const names = best.map(({ title }) => title);
  return names.length === 1
    ? `${names[0]} (${text})`
    : `${names.slice(0, -1).join(', ')} i ${names.at(-1)} (po ${text})`;
}
