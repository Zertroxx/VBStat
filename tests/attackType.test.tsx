// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import type { AttackTypeId } from '../src/data/mockData';
import { RULES_VERSION } from '../src/domain/scoring';
import {
  addEvent,
  correctRotation,
  correctScore,
  previewAttackType,
  removeEntry,
  undoLast,
  updateEvent,
} from '../src/domain/setOperations';
import {
  FORMAT_VERSION,
  loadMatch,
  readMatch,
  saveMatch,
  serializeMatch,
  STORAGE_KEY,
} from '../src/storage/matchStorage';
import type { MatchSet } from '../src/types';
import { installFakeYouTube } from './fakeYouTube';
import { add, contexts, events, matchOf, newSet, opponent, P, receive, scoreOf, serve } from './helpers';

const attack = (set: MatchSet, attackTypeId: AttackTypeId | null = null, resultId = 'point') =>
  addEvent(set, {
    kind: 'event',
    video: null,
    playerId: P(2),
    actionId: 'attack',
    resultId,
    attackTypeId,
    defenseTypeId: null,
  });
const setBall = (set: MatchSet, resultId: string) => add(set, 1, 'setting', resultId);
const changeSetting = (set: MatchSet, index: number, resultId: string) =>
  updateEvent(set, events(set)[index].id, {
    playerId: P(1),
    actionId: 'setting',
    resultId,
    attackTypeId: null,
    defenseTypeId: null,
  });
// Rodzaje wszystkich ataków w secie.
const types = (set: MatchSet) =>
  contexts(set).flatMap((context) => (context.attackType ? [context.attackType] : []));

const situational = () => setBall(receive(newSet()), 'situational');

describe('automatyczny rodzaj ataku', () => {
  it.each([
    ['situational', 'situational'],
    ['positive', 'after_set'],
    ['negative', 'after_set'],
  ])('po wystawie %s: %s', (result, expected) => {
    const set = attack(setBall(receive(newSet()), result));
    expect(types(set)).toEqual([expected]);
    expect(events(set).at(-1)).toMatchObject({ attackTypeId: null });
  });

  it('bez wystawy to atak po wystawie', () => {
    expect(types(attack(receive(newSet())))).toEqual(['after_set']);
    expect(types(attack(newSet()))).toEqual(['after_set']);
  });

  it('działa tylko na zdarzenie bezpośrednio po wystawie', () => {
    const twice = attack(attack(situational(), null, 'defended'));
    expect(types(twice)).toEqual(['situational', 'after_set']);
    expect(types(attack(add(situational(), 3, 'defense', 'defended')))).toEqual(['after_set']);
  });

  it('ręczne korekty wyniku i rotacji nie przerywają powiązania', () => {
    const set = correctRotation(correctScore(situational(), 'us', 1), () => 4);
    expect(types(attack(set))).toEqual(['situational']);
  });

  it('nie przechodzi do następnej akcji', () => {
    expect(types(attack(serve(situational(), 1)))).toEqual(['after_set']);
    expect(types(attack(receive(situational())))).toEqual(['after_set']);
    const afterPoint = opponent(situational(), 'opponent_point');
    expect(types(attack(afterPoint))).toEqual(['after_set']);
  });

  it('zmienia się po edycji, usunięciu i cofnięciu wystawy', () => {
    const set = attack(situational());
    const edited = changeSetting(set, 1, 'positive');
    expect(types(edited)).toEqual(['after_set']);
    expect(types(changeSetting(edited, 1, 'situational'))).toEqual(['situational']);
    expect(types(undoLast(edited))).toEqual(['situational']);
    const removed = removeEntry(set, events(set)[1].id);
    expect(types(removed)).toEqual(['after_set']);
    expect(types(undoLast(removed))).toEqual(['situational']);
  });

  it.each(['after_set', 'situational'] as const)('ręczny wybór %s nigdy się nie zmienia', (type) => {
    const set = attack(situational(), type);
    for (const changed of [
      set,
      changeSetting(set, 1, 'positive'),
      removeEntry(set, events(set)[1].id),
    ]) {
      expect(types(changed)).toEqual([type]);
      expect(events(changed).at(-1)).toMatchObject({ attackTypeId: type });
    }
  });

  it('nie wpływa na wynik ani na inne zdarzenia', () => {
    expect(scoreOf(attack(situational()))).toEqual({ us: 1, opponent: 0 });
    const set = add(situational(), 3, 'block', 'point');
    expect(types(set)).toEqual([]);
  });

  it('podgląd zgadza się z tym, co powstanie, i niczego nie zmienia', () => {
    const set = situational();
    expect(previewAttackType(set, null)).toBe('situational');
    expect(previewAttackType(attack(set, 'after_set'), events(attack(set)).at(-1)!.id)).toBeNull();
    const saved = attack(set, 'after_set');
    expect(previewAttackType(saved, events(saved).at(-1)!.id)).toBe('situational');
    expect(events(set)).toHaveLength(2);
  });
});

describe('zapis', () => {
  beforeEach(() => localStorage.clear());

  it('odróżnia rodzaj automatyczny od ręcznego', () => {
    const match = matchOf([attack(attack(situational()), 'situational')], [1, 2]);
    saveMatch(match);
    expect(loadMatch().match).toEqual(match);
  });

  it('mecz z wersji 5 zachowuje rodzaje ataków, nawet po wystawie sytuacyjnej', () => {
    const set = attack(attack(setBall(newSet(), 'positive'), 'after_set'), 'situational');
    const old = JSON.parse(serializeMatch(matchOf([set], [1, 2])));
    old.formatVersion = 5;
    old.match.rulesVersion = 1;
    const result = readMatch(JSON.stringify(old));
    expect(result).toMatchObject({ kind: 'match', skipped: 0, match: { rulesVersion: RULES_VERSION } });
    const migrated = result.kind === 'match' ? result.match.sets[0] : set;
    expect(migrated).toEqual(set);
    expect(types(changeSetting(migrated, 0, 'situational'))).toEqual(['after_set', 'situational']);
  });

  it('nowa wersja formatu chroni przed odczytem w starszej aplikacji', () => {
    saveMatch(matchOf([setBall(newSet(), 'error')], [1]));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).formatVersion).toBe(FORMAT_VERSION);
    expect(FORMAT_VERSION).toBeGreaterThan(5);
  });
});

describe('panel i historia', () => {
  beforeEach(() => {
    localStorage.clear();
    installFakeYouTube();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    saveMatch(matchOf([receive(newSet())], [1, 2, 3, 4, 5, 6]));
    render(<App />);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const choose = (player: RegExp, action: string, result: string) => {
    click(player);
    click(action);
    click(result);
  };
  const pressed = (name: string) =>
    screen.getByRole('button', { name }).getAttribute('aria-pressed') === 'true';
  const results = () =>
    [...document.querySelectorAll<HTMLElement>('.event-result')].map((item) => item.textContent);

  it('po wystawie sytuacyjnej atak jest sytuacyjny bez dodatkowego kliknięcia', () => {
    choose(/Marek S\./, 'Rozegranie', 'Wystawa sytuacyjna');
    click('Zarejestruj akcję');
    choose(/Tomek K\./, 'Atak', 'Nieskończony');
    expect(screen.getByText(/Rodzaj ataku: automatyczny/)).toBeTruthy();
    expect([pressed('Atak sytuacyjny'), pressed('Atak po wystawie')]).toEqual([true, false]);
    click('Zarejestruj akcję');
    expect(results()[0]).toBe('Nieskończony · Atak sytuacyjny');

    // Następny atak nie jest już bezpośrednio po wystawie.
    choose(/Tomek K\./, 'Atak', 'Punkt');
    expect(pressed('Atak po wystawie')).toBe(true);
  });

  it('ręczny wybór można ustalić i wrócić do automatycznego', () => {
    choose(/Marek S\./, 'Rozegranie', 'Wystawa sytuacyjna');
    click('Zarejestruj akcję');
    choose(/Tomek K\./, 'Atak', 'Punkt');
    click('Atak po wystawie');
    expect(screen.getByText(/Rodzaj ataku: ustalony/)).toBeTruthy();
    click('Zarejestruj akcję');
    expect(results()[0]).toBe('Punkt · Atak po wystawie');

    fireEvent.click(screen.getAllByRole('button', { name: 'Edytuj zdarzenie' })[0]);
    expect(screen.getByText(/Rodzaj ataku: ustalony/)).toBeTruthy();
    click('Ustaw automatycznie');
    expect(pressed('Atak sytuacyjny')).toBe(true);
    click('Zapisz zmiany');
    expect(results()[0]).toBe('Punkt · Atak sytuacyjny');
  });

  it('błąd rozegrania daje punkt przeciwnikowi', () => {
    choose(/Marek S\./, 'Rozegranie', 'Błąd');
    click('Zarejestruj akcję');
    expect(screen.getByTestId('score-opponent').textContent).toBe('1');
  });
});
