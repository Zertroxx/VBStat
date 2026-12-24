// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import type { ActionId } from '../src/data/mockData';
import { canStartRally, defaultPlace, planInsertion, rallyPlaces } from '../src/domain/insertion';
import { replaySet } from '../src/domain/replay';
import {
  addEvent,
  correctRotation,
  correctScore,
  finishSet,
  insertEvents,
  undoLast,
} from '../src/domain/setOperations';
import type { Place } from '../src/domain/timeline';
import { loadMatch, saveMatch } from '../src/storage/matchStorage';
import type { GameEvent, MatchSet, OpponentEventType } from '../src/types';
import { newId } from '../src/utils/ids';
import { describeInsertion } from '../src/utils/insertionText';
import { installFakeYouTube } from './fakeYouTube';
import { add, events, matchOf, newSet, opponent, P, receive, scoreOf, serve } from './helpers';

const event = (player: number, actionId: ActionId, resultId: string): GameEvent => ({
  kind: 'event',
  id: newId(),
  isFavorite: false,
  video: null,
  playerId: P(player),
  actionId,
  resultId,
  attackTypeId: null,
});
const simple = (type: OpponentEventType): GameEvent => ({
  kind: 'opponent',
  id: newId(),
  isFavorite: false,
  video: null,
  type,
});
const name = (entry: MatchSet['timeline'][number]) =>
  entry.kind === 'event'
    ? `${entry.actionId}:${entry.resultId}`
    : entry.kind === 'opponent'
      ? entry.type
      : entry.kind;
const rallies = (set: MatchSet) => replaySet(set).rallies.map((rally) => rally.entries.map(name));

// Akcja 1: przyjęcie, atak punkt. Akcja 2: zagrywka, punkt przeciwnika.
// Akcja 3: przyjęcie, atak punkt.
function match3(): MatchSet {
  let set = add(receive(newSet({ firstServe: 'opponent' }), 6), 4, 'attack', 'point');
  set = opponent(serve(set, 2), 'opponent_point');
  return add(receive(set, 6), 4, 'attack', 'point');
}
const rallyId = (set: MatchSet, number: number) =>
  replaySet(set).rallies.find((rally) => rally.number === number)!.id;
const indexOf = (set: MatchSet, number: number) =>
  replaySet(set).rallies.findIndex((rally) => rally.number === number);
const placeIn = (set: MatchSet, number: number) => defaultPlace(replaySet(set), indexOf(set, number));
const note = (set: MatchSet, place: Place, items: GameEvent[], number: number | null) =>
  describeInsertion(
    planInsertion(set, place, items, number === null ? null : rallyId(set, number))!,
    number
  );

describe('miejsca w akcji', () => {
  it('domyślnie tuż przed punktem, a bez punktu na końcu', () => {
    const set = match3();
    expect(placeIn(set, 1)).toBe(set.timeline[1].id);
    expect(placeIn(set, 2)).toBe(set.timeline[3].id);
    const open = serve(set, 1);
    expect(placeIn(open, 4)).toBeNull();
  });

  it('nie ma miejsca przed zagrywką, przed przyjęciem ani przed korektą zdarzenia', () => {
    const set = correctRotation(match3(), () => 4, match3().timeline[0].id);
    const corrected = correctRotation(set, () => 4, set.timeline[0].id);
    expect(corrected.timeline[1].kind).toBe('rotation');
    const replay = replaySet(corrected);
    expect(rallyPlaces(replay.rallies, 0)).toEqual([
      corrected.timeline[2].id,
      replay.rallies[1].id,
    ]);
  });

  it('przed uproszczonym zdarzeniem na początku akcji miejsce jest', () => {
    const set = opponent(match3(), 'opponent_point');
    expect(placeIn(set, 4)).toBe(set.timeline.at(-1)!.id);
  });
});

describe('dodanie zdarzenia do akcji', () => {
  it('trafia dokładnie w wybrane miejsce i cofa się jednym krokiem', () => {
    const set = match3();
    const next = insertEvents(set, placeIn(set, 1), [event(1, 'setting', 'positive')], 'x');
    expect(rallies(next)[0]).toEqual([name(set.timeline[0]), 'setting:positive', 'attack:point']);
    expect(rallies(next).slice(1)).toEqual(rallies(set).slice(1));
    expect(next.undo).toHaveLength(set.undo.length + 1);
    expect(undoLast(next).timeline).toEqual(set.timeline);
  });

  it('czas w nagraniu nie zmienia kolejności', () => {
    const set = match3();
    const late = { ...event(1, 'setting', 'positive'), video: { recordingId: 'x', seconds: 9999 } };
    const next = insertEvents(set, placeIn(set, 1), [late], 'x');
    expect(next.timeline[1]).toBe(late);
  });

  it('zwykłe zdarzenie nie zmienia wyniku, rotacji ani podziału', () => {
    const set = match3();
    expect(note(set, placeIn(set, 1), [event(1, 'setting', 'positive')], 1)).toEqual({
      title: 'Po dodaniu',
      lines: ['Wynik, rotacje i podział na akcje bez zmian.'],
      isWarning: false,
    });
  });

  it('wystawa sytuacyjna zmienia automatyczny rodzaj następnego ataku', () => {
    const set = addEvent(receive(newSet()), {
      kind: 'event',
      video: null,
      playerId: P(4),
      actionId: 'attack',
      resultId: 'point',
      attackTypeId: null,
    });
    const next = insertEvents(set, placeIn(set, 1), [event(1, 'setting', 'situational')], 'x');
    expect(replaySet(next).contexts.get(events(next).at(-1)!.id)?.attackType).toBe('situational');
  });

  it('uprzedza, że „Punkt przeciwnika” przejdzie do nowej akcji', () => {
    const set = match3();
    const items = [event(3, 'defense', 'error')];
    const result = note(set, placeIn(set, 2), items, 2);
    expect(result.isWarning).toBe(true);
    expect(result.title).toBe('Uwaga: punkt policzy się dwa razy');
    expect(result.lines.join(' ')).toContain('„Punkt przeciwnika” przejdzie do nowej akcji');
    expect(result.lines).toContain('Wynik seta: 2:1 → 2:2.');
    expect(result.lines).toContain('Akcja 3 stanie się akcją 4.');
    // Zapowiedź zgadza się z tym, co powstanie.
    expect(scoreOf(insertEvents(set, placeIn(set, 2), items, 'x'))).toEqual({ us: 2, opponent: 2 });
  });

  it('uprzedza o dwóch punktach, podziale akcji i zdarzeniu poza akcją', () => {
    const set = match3();
    const title = (place: Place, item: GameEvent, number: number) =>
      note(set, place, [item], number).title;
    expect(title(placeIn(set, 1), event(3, 'block', 'point'), 1)).toBe(
      'Uwaga: w jednej akcji będą dwa punkty'
    );
    expect(title(placeIn(set, 1), event(2, 'serve', 'in_play'), 1)).toBe(
      'Uwaga: akcja 1 podzieli się na dwie'
    );
    const outside = note(set, rallyId(set, 2), [event(2, 'serve', 'in_play')], 1);
    expect(outside.title).toBe('Uwaga: zdarzenie nie trafi do akcji 1');
    expect(outside.lines).toContain('Powstanie z niego osobna akcja 2.');
  });

  it('w zakończonym secie i w nieistniejącym miejscu nic nie robi', () => {
    const set = match3();
    const finished = finishSet(set, { us: 25, opponent: 20 });
    expect(insertEvents(finished, null, [simple('opponent_point')], 'x')).toBe(finished);
    expect(insertEvents(set, newId(), [simple('opponent_point')], 'x')).toBe(set);
    expect(planInsertion(set, newId(), [simple('opponent_point')], null)).toBeNull();
  });
});

describe('wstawienie całej akcji', () => {
  const missing = () => [event(2, 'serve', 'in_play'), event(3, 'defense', 'error')];

  it('przelicza wynik, numery i rotacje, a cofa się jednym krokiem', () => {
    // Po akcji 1 (nasz punkt) powinna być nasza zagrywka, której nie zapisano.
    let set = add(receive(newSet({ firstServe: 'opponent' }), 6), 4, 'attack', 'point');
    set = add(receive(set, 6), 4, 'attack', 'point');
    const place = rallyId(set, 2);
    const result = note(set, place, missing(), null);
    expect(result).toEqual({
      title: 'Po wstawieniu',
      lines: [
        'Wynik seta: 2:0 → 2:1.',
        'Akcja 2 stanie się akcją 3.',
        'Rotacja późniejszych akcji: P1 → P6, aż do najbliższej ręcznej korekty.',
      ],
      isWarning: false,
    });
    const next = insertEvents(set, place, missing(), 'wstawienie akcji');
    expect(rallies(next)[1]).toEqual(['serve:in_play', 'defense:error']);
    expect(replaySet(next).rotation).toBe(6);
    expect(scoreOf(next)).toEqual({ us: 2, opponent: 1 });
    expect(undoLast(next).timeline).toEqual(set.timeline);
  });

  it('ręczne korekty zostają, a rotacja po punkcie kontrolnym się nie zmienia', () => {
    const base = match3();
    let set = correctRotation(base, () => 3, base.timeline[4].id);
    set = correctScore(set, 'us', 1);
    const next = insertEvents(set, rallyId(set, 2), missing(), 'x');
    const corrections = (item: MatchSet) =>
      item.timeline.filter(({ kind }) => kind === 'rotation' || kind === 'score');
    expect(corrections(next)).toEqual(corrections(set));
    expect(replaySet(next).rotation).toBe(replaySet(set).rotation);
    expect(scoreOf(next)).toEqual({ us: 3, opponent: 2 });
  });

  it('może zacząć się tylko od zagrywki, przyjęcia albo zdarzenia po punkcie', () => {
    const set = match3();
    const place = rallyId(set, 2);
    expect(canStartRally(set, place, { kind: 'event', actionId: 'serve' })).toBe(true);
    expect(canStartRally(set, place, { kind: 'event', actionId: 'reception' })).toBe(true);
    expect(canStartRally(set, place, { kind: 'event', actionId: 'attack' })).toBe(false);
    expect(canStartRally(set, place, { kind: 'opponent' })).toBe(true);
    expect(canStartRally(set, rallyId(set, 1), { kind: 'opponent' })).toBe(true);
    // W poprzedniej akcji nie padł punkt, więc zdarzenie by ją zakończyło.
    const open = receive(serve(newSet(), 1), 6);
    expect(canStartRally(open, rallyId(open, 2), { kind: 'opponent' })).toBe(false);
  });

  it('uprzedza, gdy późniejsze zdarzenie dołączy do szkicu albo szkic to dwie akcje', () => {
    const set = opponent(match3(), 'opponent_error');
    const joined = note(set, rallyId(set, 4), [event(2, 'serve', 'in_play')], null);
    expect(joined.title).toBe('Uwaga: „Błąd przeciwnika” dołączy do nowej akcji');
    const two = [event(2, 'serve', 'ace'), event(6, 'reception', 'positive')];
    expect(note(set, rallyId(set, 2), two, null).title).toBe('Uwaga: szkic utworzy akcje: 2');
  });
});

// Dowolne wstawienia: zapowiedź zawsze równa się wynikowi, reszta historii
// zostaje w tej samej kolejności, a cofnięcie przywraca stan sprzed operacji.
it('losowe wstawienia są zgodne z zapowiedzią i odwracalne', () => {
  let seed = 7;
  const random = (max: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % max;
  };
  const kinds: [ActionId, string][] = [
    ['serve', 'in_play'],
    ['serve', 'ace'],
    ['reception', 'positive'],
    ['reception', 'error'],
    ['attack', 'point'],
    ['setting', 'situational'],
    ['defense', 'cover'],
    ['block', 'no_effect'],
  ];
  const any = () =>
    random(5) === 0
      ? simple(random(2) ? 'opponent_point' : 'opponent_error')
      : event(1 + random(6), ...kinds[random(kinds.length)]);

  let set = match3();
  for (let step = 0; step < 300; step += 1) {
    const replay = replaySet(set);
    const index = random(replay.rallies.length);
    const places = rallyPlaces(replay.rallies, index);
    const place = places[random(places.length)];
    const items = Array.from({ length: 1 + random(3) }, any);
    const plan = planInsertion(set, place, items, random(2) ? replay.rallies[index].id : null)!;
    const next = insertEvents(set, place, items, 'x');

    expect(replaySet(next)).toEqual(plan.replay);
    expect(next.timeline.filter((entry) => !items.includes(entry as GameEvent))).toEqual(set.timeline);
    expect(undoLast(next).timeline).toEqual(set.timeline);
    set = step % 40 === 39 ? match3() : random(6) === 0 ? correctRotation(next, () => 2) : next;
  }
});

describe('aplikacja', () => {
  beforeEach(() => {
    localStorage.clear();
    installFakeYouTube();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const open = (set = match3()) => {
    saveMatch(matchOf([set], [1, 2, 3, 4, 5, 6]));
    render(<App />);
  };
  const button = (label: string | RegExp) =>
    screen.getByRole<HTMLButtonElement>('button', { name: label });
  const click = (label: string | RegExp) => fireEvent.click(button(label));
  const player = (place: number) =>
    fireEvent.click(document.querySelectorAll('.player-card')[place - 1]);
  const saved = () => loadMatch().match!.sets[0];
  const undoKey = () => fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
  const score = () =>
    `${screen.getByTestId('score-us').textContent}:${screen.getByTestId('score-opponent').textContent}`;

  it('dodaje zdarzenie do wcześniejszej akcji i wraca do zwykłej rejestracji', () => {
    open();
    click('Dodaj zdarzenie do akcji 1');
    expect(screen.getByText('Dodajesz do akcji 1')).toBeTruthy();
    expect(button(/▸ Tu trafi nowe zdarzenie · Między: Przyjęcie i Atak/)).toBeTruthy();
    expect(score()).toBe('0:0'); // stan w wybranym miejscu
    player(1);
    click('Rozegranie');
    click('Pozytywne');
    expect(screen.getByText(/podział na akcje bez zmian/)).toBeTruthy();
    click('Dodaj do akcji 1');
    expect(rallies(saved())[0][1]).toBe('setting:positive');
    expect(screen.queryByText('Dodajesz do akcji 1')).toBeNull();
    expect(button('Zarejestruj akcję')).toBeTruthy();
    expect(score()).toBe('2:1');
    undoKey();
    expect(rallies(saved())).toEqual(rallies(match3()));
  });

  it('pozwala wybrać inne miejsce i ostrzega przed podwójnym punktem, ale nie blokuje', () => {
    open();
    click('Dodaj zdarzenie do akcji 2');
    player(3);
    click('Obrona');
    click('Błąd');
    expect(screen.getByText('Uwaga: punkt policzy się dwa razy')).toBeTruthy();
    click('＋ Na końcu akcji');
    expect(screen.getByText('Uwaga: w jednej akcji będą dwa punkty')).toBeTruthy();
    click('Dodaj mimo to');
    expect(rallies(saved())[1]).toEqual(['serve:in_play', 'opponent_point', 'defense:error']);
  });

  it('zdarzenie bez szczegółów pyta tylko wtedy, gdy zmieni podział', () => {
    open(receive(serve(newSet(), 1), 6));
    click('Dodaj zdarzenie do akcji 1');
    click('Błąd przeciwnika');
    expect(window.confirm).not.toHaveBeenCalled();
    expect(rallies(saved())[0]).toEqual(['serve:in_play', 'opponent_error']);

    vi.mocked(window.confirm).mockReturnValue(false);
    click('Dodaj zdarzenie do akcji 1');
    click('Punkt przeciwnika');
    expect(vi.mocked(window.confirm).mock.lastCall![0]).toContain('punkt policzy się dwa razy');
    expect(events(saved())).toHaveLength(3);
  });

  it('wstawia całą akcję ze szkicu jednym krokiem cofania', () => {
    open();
    click('＋ Wstaw akcję między 1 a 2');
    player(2);
    click('Atak');
    click('Punkt');
    expect(button('Dodaj do szkicu').disabled).toBe(true);
    expect(screen.getByText(/musi zaczynać się od zagrywki lub przyjęcia/)).toBeTruthy();

    click('Zagrywka');
    click('Udana');
    click('Dodaj do szkicu');
    player(3);
    click('Obrona');
    click('Błąd');
    click('Dodaj do szkicu');
    expect(events(saved())).toHaveLength(6); // szkic nie jest zapisany
    expect(within(document.querySelector<HTMLElement>('.draft')!).getAllByText('Błąd')).toHaveLength(1);
    expect(score()).toBe('1:1');
    expect(button('Usuń akcję 1').disabled).toBe(true);

    click('Wstaw akcję (zdarzenia: 2)');
    expect(rallies(saved())[1]).toEqual(['serve:in_play', 'defense:error']);
    expect(score()).toBe('2:2');
    undoKey();
    expect(rallies(saved())).toEqual(rallies(match3()));
  });

  it('Ctrl+Z w szkicu usuwa ostatnie zdarzenie szkicu, a nie zapisane', () => {
    open();
    click('＋ Wstaw akcję przed akcją 1');
    click('Punkt przeciwnika');
    expect(button('Cofnij ostatnie')).toBeTruthy();
    undoKey();
    expect(screen.getByText('Szkic: dodaj pierwsze zdarzenie w panelu')).toBeTruthy();
    expect(events(saved())).toHaveLength(6);
  });

  it('przed porzuceniem szkicu pyta o zgodę', () => {
    open();
    click('＋ Wstaw akcję między 2 a 3');
    click('Anuluj'); // pusty szkic znika bez pytania
    expect(window.confirm).not.toHaveBeenCalled();

    click('＋ Wstaw akcję między 2 a 3');
    click('Błąd przeciwnika');
    vi.mocked(window.confirm).mockReturnValue(false);
    click('Anuluj');
    expect(document.querySelector('.draft')).toBeTruthy();
    vi.mocked(window.confirm).mockReturnValue(true);
    click('Anuluj');
    expect(document.querySelector('.draft')).toBeNull();
    expect(events(saved())).toHaveLength(6);
  });

  it('w zakończonym secie działa po ponownym otwarciu', () => {
    open(finishSet(match3(), { us: 25, opponent: 20 }));
    expect(button('Dodaj zdarzenie do akcji 1').disabled).toBe(true);
    expect(screen.queryByText(/Wstaw akcję/)).toBeNull();
    click(/Otwórz.*ponownie/);
    expect(button('Dodaj zdarzenie do akcji 1').disabled).toBe(false);
    expect(screen.getAllByText(/Wstaw akcję/)).toHaveLength(3);
  });
});
