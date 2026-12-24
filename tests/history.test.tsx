// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { replaySet } from '../src/domain/replay';
import {
  correctRotation,
  correctScore,
  createMatch,
  finishSet,
  planRallyRemoval,
  removeRally,
  reopenSet,
  undoLast,
} from '../src/domain/setOperations';
import { loadMatch, saveMatch } from '../src/storage/matchStorage';
import type { MatchSet } from '../src/types';
import { newId } from '../src/utils/ids';
import { add, events, newSet, opponent, P, receive, rotations, scoreOf, serve } from './helpers';

const rallies = (set: MatchSet) => replaySet(set).rallies;
const scores = (set: MatchSet) =>
  rallies(set).map(({ scoreAfter }) => `${scoreAfter.us}:${scoreAfter.opponent}`);
const ids = (set: MatchSet) => events(set).map((event) => event.id);
const remove = (set: MatchSet, number: number) =>
  removeRally(set, rallies(set).find((rally) => rally.number === number)!.id);

// Trzy akcje: nasz punkt, punkt przeciwnika, nasz punkt.
function threeRallies(): MatchSet {
  let set = add(serve(newSet(), 1), 2, 'attack', 'point');
  set = opponent(serve(set, 1), 'opponent_point');
  return add(add(receive(set), 6, 'setting', 'positive'), 2, 'attack', 'point');
}

describe('wynik po akcji', () => {
  it('jest wynikiem po ostatnim wpisie akcji, a ostatnia ma wynik seta', () => {
    const set = threeRallies();
    expect(scores(set)).toEqual(['1:0', '1:1', '2:1']);
    expect(rallies(set).at(-1)!.scoreAfter).toEqual(scoreOf(set));
  });

  it('obejmuje korekty, akcje bez punktu i podwójne punkty', () => {
    const corrected = correctScore(newSet(), 'opponent', 1);
    expect(scores(corrected)).toEqual(['0:1']);
    const plain = serve(corrected, 1);
    expect(scores(plain)).toEqual(['0:1', '0:1']);
    const double = add(add(plain, 2, 'attack', 'point'), 5, 'defense', 'error');
    expect(scores(double)).toEqual(['0:1', '1:2']);
    expect(scores(correctScore(double, 'opponent', -1))).toEqual(['0:1', '1:1']);
  });
});

describe('usuwanie całej akcji', () => {
  it.each([
    [1, [2, 3, 4, 5, 6], ['0:1', '1:1']],
    [2, [0, 1, 4, 5, 6], ['1:0', '2:0']],
    [3, [0, 1, 2, 3], ['1:0', '1:1']],
  ])('akcja %i: zostają dokładnie wydarzenia pozostałych', (number, left, expected) => {
    const set = threeRallies();
    const after = remove(set, number);
    expect(ids(after)).toEqual(left.map((index) => ids(set)[index]));
    expect(scores(after)).toEqual(expected);
    expect(undoLast(after)).toEqual(set);
  });

  it('nie rusza sąsiedniej akcji, gdy łączy się ona z poprzednią', () => {
    // Akcja 1 bez punktu, akcja 2 z punktem, akcja 3 to sam punkt przeciwnika.
    let set = add(serve(serve(newSet(), 1), 1), 2, 'attack', 'point');
    set = opponent(set, 'opponent_point');
    expect(rallies(set)).toHaveLength(3);
    expect(planRallyRemoval(set, rallies(set)[1].id)).toMatchObject({
      rallyNumber: 2,
      merge: { next: 3, previous: 1 },
    });
    const after = remove(set, 2);
    expect(rallies(after)).toHaveLength(1);
    expect(ids(after)).toEqual([ids(set)[0], ids(set)[3]]);
    expect(scores(after)).toEqual(['0:1']);
    expect(undoLast(after)).toEqual(set);
  });

  it('nie zapowiada połączenia, gdy granica zostaje', () => {
    const set = threeRallies();
    for (const rally of rallies(set)) {
      expect(planRallyRemoval(set, rally.id)?.merge).toBeNull();
    }
    const simple = opponent(opponent(opponent(newSet(), 'opponent_point'), 'opponent_error'), 'opponent_point');
    expect(planRallyRemoval(simple, rallies(simple)[1].id)?.merge).toBeNull();
    expect(planRallyRemoval(simple, rallies(simple)[0].id)?.merge).toBeNull();
    expect(scores(remove(simple, 2))).toEqual(['0:1', '0:2']);
  });

  it('zostawia korekty, a rotacje dalej liczą się od punktu kontrolnego', () => {
    let set = serve(newSet(), 1);
    set = correctRotation(correctScore(set, 'us', 1), () => 4);
    set = add(set, 2, 'attack', 'point');
    set = serve(set, 3);
    expect(rotations(set)).toEqual([4, 4, 3]);
    const first = rallies(set)[0];
    expect(planRallyRemoval(set, first.id)).toMatchObject({ correctionCount: 2 });
    const after = removeRally(set, first.id);
    expect(after.timeline.map((entry) => entry.kind)).toEqual(['score', 'rotation', 'event']);
    expect(rotations(after)).toEqual([3]);
    expect(scoreOf(after)).toEqual({ us: 1, opponent: 0 });
    expect(rallies(after).map((rally) => rally.number)).toEqual([0, 1]);
    expect(undoLast(after)).toEqual(set);
  });

  it('przelicza rotacje, gdy znika zagrywka', () => {
    let set = serve(newSet(), 1, 'error');
    set = serve(set, 2, 'error');
    set = serve(set, 3, 'error');
    expect(rotations(set)).toEqual([1, 6, 5]);
    expect(rotations(remove(set, 2))).toEqual([1, 6]);
  });

  it('nic nie robi w zakończonym secie, dla samych korekt i nieznanej akcji', () => {
    const set = threeRallies();
    const finished = finishSet(set, { us: 25, opponent: 20 });
    expect(removeRally(finished, rallies(finished)[0].id)).toBe(finished);
    expect(rallies(remove(reopenSet(finished), 1))).toHaveLength(2);
    const corrected = correctScore(newSet(), 'us', 1);
    expect(removeRally(corrected, rallies(corrected)[0].id)).toBe(corrected);
    expect(removeRally(set, newId())).toBe(set);
  });
});

describe('historia w aplikacji', () => {
  const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
  const click = (name: string | RegExp) => fireEvent.click(button(name));
  const saved = () => loadMatch().match!.sets[0];
  const headers = () =>
    [...document.querySelectorAll('.action-group-toggle')].map((item) => item.textContent);
  const confirm = vi.spyOn(window, 'confirm');

  function show(set: MatchSet) {
    const match = createMatch([1, 2, 3, 4, 5, 6, 7, 8].map(P));
    saveMatch({ ...match, sets: [{ ...set, id: match.sets[0].id }] });
    return render(<App />);
  }

  beforeEach(() => {
    localStorage.clear();
    confirm.mockReset().mockReturnValue(true);
  });
  afterEach(cleanup);

  it('pokazuje wynik tylko na belce, także po zwinięciu, razem z ostrzeżeniem', () => {
    const { container } = show(add(threeRallies(), 5, 'defense', 'error'));
    expect(headers().map((text) => text?.match(/\d+:\d+/)?.[0])).toEqual(['2:2', '1:1', '1:0']);
    expect(headers()[0]).toContain('2 punkty');
    for (const row of container.querySelectorAll('.event-row')) {
      expect(row.querySelector('.event-score')).toBeNull();
      expect(row.textContent).not.toMatch(/\d:\d$/);
    }
    click(/^Akcja 3/);
    expect(button(/^Akcja 3/).getAttribute('aria-expanded')).toBe('false');
    expect(headers()[0]).toMatch(/Akcja 3 2:2 .*2 punkty/);
    expect(container.querySelectorAll('.event-row')).toHaveLength(4);
  });

  it('wynik niezmieniony w akcji jest szary', () => {
    const { container } = show(serve(threeRallies(), 1));
    expect(
      [...container.querySelectorAll('.rally-score')].map((item) =>
        item.classList.contains('unchanged')
      )
    ).toEqual([true, false, false, false]);
  });

  it('usuwa akcję po potwierdzeniu, bez zwijania jej, a Ctrl+Z ją przywraca', () => {
    const set = threeRallies();
    show(set);
    confirm.mockReturnValue(false);
    click('Usuń akcję 3');
    expect(confirm).toHaveBeenCalledWith(
      'Czy na pewno usunąć akcję 3 wraz ze wszystkimi 3 wydarzeniami?'
    );
    expect(saved().timeline).toEqual(set.timeline);
    expect(button(/^Akcja 3/).getAttribute('aria-expanded')).toBe('true');

    confirm.mockReturnValue(true);
    click('Usuń akcję 3');
    expect(headers()).toHaveLength(2);
    expect(screen.getByTestId('score-us').textContent).toBe('1');
    expect(button('Cofnij: usunięcie akcji')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(saved().timeline).toEqual(set.timeline);
  });

  it('uprzedza o korektach i łączeniu akcji', () => {
    let set = add(serve(serve(newSet(), 1), 1), 2, 'attack', 'point');
    set = opponent(correctScore(set, 'us', 1), 'opponent_point');
    show(set);
    click('Usuń akcję 2');
    expect(confirm.mock.calls[0][0]).toContain('korekty z tej akcji zostaną w historii: 1');
    expect(confirm.mock.calls[0][0]).toContain('Akcja 3 połączy się z akcją 1');
    click('Usuń akcję 1');
    expect(saved().timeline.map((entry) => entry.kind)).toEqual(['score']);
    // Same korekty nie mają kosza dla całej akcji.
    expect(screen.queryByRole('button', { name: /^Usuń akcję/ })).toBeNull();
    expect(headers()[0]).toContain('1:0');
  });

  it('kończy edycję tylko wtedy, gdy dotyczy usuniętej akcji', () => {
    show(threeRallies());
    fireEvent.click(screen.getAllByRole('button', { name: 'Edytuj zdarzenie' }).at(-1)!);
    click('Usuń akcję 3');
    expect(screen.getByText('Edycja zdarzenia')).toBeTruthy();
    click('Usuń akcję 1');
    expect(screen.queryByText('Edycja zdarzenia')).toBeNull();
    expect(confirm.mock.calls[1][0]).toContain('wszystkimi 2 wydarzeniami');
  });

  it('akcja z jednym wydarzeniem i zakończony set', () => {
    const { unmount } = show(serve(newSet(), 1, 'ace'));
    confirm.mockReturnValue(false);
    click('Usuń akcję 1');
    expect(confirm).toHaveBeenCalledWith('Czy na pewno usunąć akcję 1 z 1 wydarzeniem?');
    unmount();
    show(finishSet(threeRallies(), { us: 25, opponent: 20 }));
    expect(button('Usuń akcję 1').disabled).toBe(true);
    click('Otwórz ponownie');
    expect(button('Usuń akcję 1').disabled).toBe(false);
  });
});
