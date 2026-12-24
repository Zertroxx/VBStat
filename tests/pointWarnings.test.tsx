// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import type { ActionId } from '../src/data/mockData';
import { endsWithDoublePoint, findPointWarnings } from '../src/domain/pointWarnings';
import { replaySet } from '../src/domain/replay';
import {
  addEvent,
  correctRotation,
  correctScore,
  removeEntry,
  undoLast,
  updateEvent,
} from '../src/domain/setOperations';
import { loadMatch, saveMatch } from '../src/storage/matchStorage';
import type { MatchSet, OpponentEventType, VideoMark } from '../src/types';
import { installFakeYouTube, playerReady } from './fakeYouTube';
import { add, events, newSet, opponent, P, receive, scoreOf, serve } from './helpers';

const warnings = (set: MatchSet) => findPointWarnings(replaySet(set));
const kinds = (set: MatchSet) => warnings(set).map((item) => `${item.kind} ${item.rallyNumber}`);

describe('dwa punkty w jednej akcji', () => {
  it.each<[string, [ActionId, string], [ActionId, string]]>([
    ['oba nasze', ['attack', 'point'], ['block', 'point']],
    ['oba przeciwnika', ['attack', 'blocked'], ['defense', 'error']],
    ['nasz i przeciwnika', ['attack', 'point'], ['defense', 'error']],
    ['przeciwnika i nasz', ['attack', 'error'], ['block', 'point']],
  ])('%s: ostrzega, a oba liczą się do wyniku', (_name, first, second) => {
    const one = add(serve(newSet(), 1), 2, ...first);
    expect(kinds(one)).toEqual([]);
    const two = add(one, 5, ...second);
    expect(kinds(two)).toEqual(['double 1']);
    expect(scoreOf(two).us + scoreOf(two).opponent).toBe(2);
    expect(endsWithDoublePoint(replaySet(two))).toBe(true);
  });

  it('także gdy pierwszy był uproszczony i gdy punktów jest więcej', () => {
    const two = add(opponent(serve(newSet(), 1), 'opponent_point'), 5, 'defense', 'error');
    expect(kinds(two)).toEqual(['double 1']);
    const three = add(two, 5, 'other', 'out');
    expect(warnings(three)).toHaveLength(1);
    expect(warnings(three)[0].events).toHaveLength(3);
  });

  it('zdarzenie bez punktu po podwójnym punkcie nie jest kolejnym punktem', () => {
    const two = add(add(serve(newSet(), 1), 2, 'attack', 'point'), 5, 'defense', 'error');
    const more = add(two, 3, 'block', 'no_effect');
    expect(kinds(more)).toEqual(['double 1']);
    expect(endsWithDoublePoint(replaySet(more))).toBe(false);
  });

  it('nie ostrzega o akcjach bez punktu ani o punktach w osobnych akcjach', () => {
    let set = serve(serve(serve(newSet(), 1), 1), 1, 'ace');
    set = receive(serve(set, 1, 'error'), 5, 'error');
    expect(kinds(set)).toEqual([]);
    expect(replaySet(newSet()).rallies).toEqual([]);
    expect(endsWithDoublePoint(replaySet(newSet()))).toBe(false);
  });

  it('korekty ręczne nie są punktami i nie usuwają ostrzeżenia', () => {
    const one = add(serve(newSet(), 1), 2, 'attack', 'point');
    const corrected = correctRotation(correctScore(correctScore(one, 'us', 1), 'opponent', 1), () => 4);
    expect(kinds(corrected)).toEqual([]);
    const two = correctScore(add(one, 5, 'defense', 'error'), 'opponent', -1);
    expect(kinds(two)).toEqual(['double 1']);
    expect(endsWithDoublePoint(replaySet(two))).toBe(false);
  });

  it('pojawia się i znika po edycji, usunięciu i cofnięciu', () => {
    const plain = add(add(serve(newSet(), 1), 2, 'attack', 'defended'), 5, 'defense', 'error');
    const attack = events(plain)[1];
    const data = { playerId: P(2), actionId: 'attack', attackTypeId: 'after_set', defenseTypeId: null } as const;
    const edited = updateEvent(plain, attack.id, { ...data, resultId: 'point' });
    expect(kinds(edited)).toEqual(['double 1']);
    expect(kinds(updateEvent(edited, attack.id, { ...data, resultId: 'defended' }))).toEqual([]);
    expect(kinds(removeEntry(edited, attack.id))).toEqual([]);
    expect(kinds(undoLast(edited))).toEqual([]);
  });

  it('usunięcie zagrywki, które łączy akcje, też ostrzega', () => {
    let set = add(serve(newSet(), 1), 2, 'attack', 'point');
    set = add(serve(set, 1), 2, 'attack', 'point');
    expect(kinds(set)).toEqual([]);
    expect(kinds(removeEntry(set, events(set)[2].id))).toEqual(['double 1']);
  });
});

describe('kontrola 5 sekund', () => {
  const at = (seconds: number, recordingId = 'a'): VideoMark => ({ recordingId, seconds });
  const simple = (set: MatchSet, video: VideoMark | null, type: OpponentEventType = 'opponent_point') =>
    addEvent(set, { kind: 'opponent', video, type });
  const detailed = (set: MatchSet, actionId: ActionId, resultId: string, video: VideoMark | null) =>
    addEvent(set, { kind: 'event', video, playerId: P(5), actionId, resultId, attackTypeId: null, defenseTypeId: null });
  const lost = (video: VideoMark | null) => detailed(newSet(), 'reception', 'error', video);

  it.each([
    ['0 s', 10, 10, true],
    ['dokładnie 5 s', 10.3, 15.3, true],
    ['5,1 s', 10.3, 15.4, false],
    ['wcześniej na filmie', 15, 12, true],
    ['dużo wcześniej', 15, 2, false],
  ])('%s', (_name, first, second, expected) => {
    const set = simple(lost(at(first)), at(second));
    expect(kinds(set)).toEqual(expected ? ['possible 2'] : []);
    expect(endsWithDoublePoint(replaySet(set))).toBe(false);
  });

  it('obejmuje oba rodzaje zdarzeń uproszczonych, także jedno po drugim', () => {
    expect(kinds(simple(lost(at(10)), at(12), 'opponent_error'))).toEqual(['possible 2']);
    expect(kinds(simple(simple(newSet(), at(10)), at(11)))).toEqual(['possible 2']);
  });

  it('nie działa bez czasu ani przy różnych nagraniach', () => {
    expect(kinds(simple(lost(null), at(10)))).toEqual([]);
    expect(kinds(simple(lost(at(10)), null))).toEqual([]);
    expect(kinds(simple(lost(at(10, 'a')), at(10, 'b')))).toEqual([]);
  });

  it('porównuje z poprzednim zdarzeniem punktowym, a nie z dowolnym', () => {
    // Między punktami jest zdarzenie bez punktu, bliżej na filmie.
    const later = detailed(lost(at(10)), 'defense', 'defended', at(30));
    expect(kinds(simple(later, at(31)))).toEqual([]);
    expect(kinds(simple(later, at(13)))).toEqual(['possible 2']);
    // Punkt bez czasu nie jest pomijany na rzecz wcześniejszego.
    expect(kinds(simple(simple(lost(at(10)), null), at(11)))).toEqual([]);
  });

  it('nie dotyczy zagrywki i przyjęcia, a w tej samej akcji ostrzeżenie jest pewne', () => {
    expect(kinds(detailed(simple(newSet(), at(10)), 'serve', 'ace', at(11)))).toEqual([]);
    expect(kinds(detailed(simple(newSet(), at(10)), 'defense', 'error', at(11)))).toEqual(['double 1']);
  });
});

describe('ostrzeżenia w aplikacji', () => {
  const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
  const click = (name: string | RegExp) => fireEvent.click(button(name));
  const saved = () => loadMatch().match!;
  const header = (number: number) => button(new RegExp(`^Akcja ${number}`)).textContent;
  const bar = () => document.querySelector('.point-warnings')?.textContent ?? null;
  const edit = (index: number) =>
    fireEvent.click(screen.getAllByRole('button', { name: 'Edytuj zdarzenie' }).toReversed()[index]);

  function register(player: RegExp, action: string, result: string) {
    click(player);
    click(action);
    click(result);
    click('Zarejestruj akcję');
  }

  function configure() {
    click('P1');
    click('Nasza zagrywka');
    click('Zapisz konfigurację');
  }

  async function start() {
    render(<App />, { wrapper: StrictMode });
    configure();
    fireEvent.change(screen.getByLabelText('Link do nagrania z YouTube'), {
      target: { value: 'https://youtu.be/WH3BUlqTc-4' },
    });
    click('Dodaj');
    const player = await playerReady();
    click('Odtwórz');
    player.time = 100;
    return player;
  }

  beforeEach(() => {
    localStorage.clear();
    installFakeYouTube();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('drugi punkt zatrzymuje film, zachowuje czas i oba zdarzenia, a praca trwa dalej', async () => {
    const player = await start();
    register(/Marek S\./, 'Atak', 'Punkt');
    expect(player.playerState).toBe(1);
    expect(bar()).toBeNull();

    player.time = 102;
    register(/Tomek K\./, 'Obrona', 'Błąd');
    expect(player.playerState).toBe(2);
    expect(bar()).toContain('2 punkty w akcji 1: Atak: Punkt (my), Obrona: Błąd (przeciwnik). Oba');
    expect(header(1)).toContain('2 punkty');
    expect(events(saved().sets[0]).map((event) => event.video?.seconds)).toEqual([100, 102]);
    expect(screen.getByTestId('score-us').textContent).toBe('1');
    expect(screen.getByTestId('score-opponent').textContent).toBe('1');

    click('Odtwórz');
    register(/Marek S\./, 'Zagrywka', 'Udana');
    expect(player.playerState).toBe(1);
    expect(events(saved().sets[0])).toHaveLength(3);
  });

  it('zamknięcie paska ukrywa tylko komunikat; belka traci oznaczenie po poprawieniu', async () => {
    await start();
    register(/Marek S\./, 'Atak', 'Punkt');
    register(/Tomek K\./, 'Obrona', 'Błąd');
    const before = saved();
    click('Ukryj komunikat');
    expect(bar()).toBeNull();
    expect(header(1)).toContain('2 punkty');
    expect(saved()).toEqual(before);

    // Zwinięta akcja nadal ma oznaczenie, a kolejne wpisy nie otwierają paska.
    click(/^Akcja 1/);
    expect(header(1)).toContain('2 punkty');
    click(/^Akcja 1/);
    register(/Marek S\./, 'Zagrywka', 'Udana');
    expect(bar()).toBeNull();

    edit(1);
    click('Obrona do kontry');
    click('Zapisz zmiany');
    expect(header(1)).not.toContain('punkty');
  });

  it('możliwy podwójny punkt ostrzega, ale nie zatrzymuje filmu', async () => {
    const player = await start();
    register(/Marek S\./, 'Przyjęcie', 'Błąd');
    player.time = 102.5;
    click('Punkt przeciwnika');
    expect(player.playerState).toBe(1);
    expect(bar()).toContain('Możliwy podwójny punkt: Przyjęcie: Błąd (przeciwnik) w akcji 1');
    expect(bar()).toContain('dzieli 2,5 s');
    expect(header(2)).toContain('Możliwy podwójny punkt');
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(bar()).toBeNull();
    expect(events(saved().sets[0])).toHaveLength(1);
  });

  it('edycja ostrzega bez zatrzymywania filmu, a jej cofnięcie usuwa ostrzeżenie', async () => {
    const player = await start();
    register(/Marek S\./, 'Atak', 'Nieskończony');
    register(/Tomek K\./, 'Obrona', 'Błąd');
    edit(0);
    click('Punkt');
    click('Zapisz zmiany');
    expect(player.playerState).toBe(1);
    expect(bar()).toContain('2 punkty w akcji 1');
    const steps = saved().sets[0].undo.length;
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(bar()).toBeNull();
    expect(player.playerState).toBe(1);
    expect(saved().sets[0].undo).toHaveLength(steps - 1);
  });

  it('Ctrl+Z po drugim punkcie usuwa go z ostrzeżeniem i nie wznawia filmu', async () => {
    const player = await start();
    register(/Marek S\./, 'Atak', 'Punkt');
    register(/Tomek K\./, 'Obrona', 'Błąd');
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(bar()).toBeNull();
    expect(header(1)).not.toContain('punkty');
    expect(player.playerState).toBe(2);
  });

  it('„Edytuj ostatnie” otwiera drugie zdarzenie', async () => {
    await start();
    register(/Marek S\./, 'Atak', 'Punkt');
    register(/Tomek K\./, 'Obrona', 'Błąd');
    click('Edytuj ostatnie');
    expect(screen.getByText('Edycja zdarzenia')).toBeTruthy();
    expect(button(/Tomek K\./).className).toContain('selected');
    expect(screen.queryByRole('button', { name: 'Edytuj ostatnie' })).toBeNull();
  });

  it('bez nagrania działa samo ostrzeżenie', () => {
    render(<App />);
    configure();
    register(/Marek S\./, 'Atak', 'Punkt');
    register(/Tomek K\./, 'Obrona', 'Błąd');
    expect(bar()).toContain('2 punkty w akcji 1');
  });

  it('po odświeżeniu film nie staje, a oznaczenie jest tylko w historii', async () => {
    await start();
    register(/Marek S\./, 'Atak', 'Punkt');
    register(/Tomek K\./, 'Obrona', 'Błąd');
    cleanup();
    render(<App />);
    const player = await playerReady();
    click('Odtwórz');
    await act(async () => {});
    expect(player.playerState).toBe(1);
    expect(bar()).toBeNull();
    expect(header(1)).toContain('2 punkty');
  });

  it('zakończenie seta pokazuje podsumowanie i niczego nie blokuje', () => {
    const match = (() => {
      render(<App />);
      configure();
      return saved();
    })();
    cleanup();
    let set = add(serve(match.sets[0], 1), 2, 'attack', 'point');
    set = add(set, 5, 'defense', 'error');
    set = addEvent(serve(set, 1, 'error'), {
      kind: 'opponent',
      video: { recordingId: 'a', seconds: 1 },
      type: 'opponent_point',
    });
    set = addEvent(set, {
      kind: 'opponent',
      video: { recordingId: 'a', seconds: 2 },
      type: 'opponent_point',
    });
    saveMatch({ ...match, sets: [set] });
    render(<App />);
    click('Zakończ set');
    expect(screen.getByText(/Akcje z więcej niż jednym punktem: 1\./).textContent).toContain(
      'Możliwy podwójny punkt w akcjach: 4.'
    );
    fireEvent.change(screen.getByLabelText('My'), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText('Przeciwnik'), { target: { value: '20' } });
    click('Zapisz wynik i zakończ');
    expect(saved().sets[0].status).toBe('finished');
    expect(header(1)).toContain('2 punkty');

    // Po ponownym otwarciu można poprawić historię.
    click('Otwórz ponownie');
    fireEvent.click(screen.getAllByRole('button', { name: 'Usuń zdarzenie' }).toReversed()[2]);
    expect(header(1)).not.toContain('punkty');
  });

  it('zakończenie seta bez podwójnych punktów nie pokazuje podsumowania', () => {
    render(<App />);
    configure();
    register(/Marek S\./, 'Zagrywka', 'Udana');
    click('Zakończ set');
    expect(document.querySelector('.finish-warning')).toBeNull();
  });
});
