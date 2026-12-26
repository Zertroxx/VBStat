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
        text: 'wystawy trudnych lub przypadkowych piłek. Nie liczą się do dokładności.',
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
      { name: 'Wybloki', text: 'piłka spowolniona lub podbita, gramy dalej' },
      {
        name: 'Bez procentów',
        text: '„Bez efektu” nie odróżnia bloku ominiętego od autu po bloku, więc skuteczności bloku nie da się policzyć',
      },
    ],
  },
];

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
