// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { defenseTypes } from '../src/data/mockData';
import type { DefenseTypeId } from '../src/data/mockData';
import { replaySet } from '../src/domain/replay';
import { RULES_VERSION } from '../src/domain/scoring';
import { addEvent, removeEntry, undoLast } from '../src/domain/setOperations';
import {
  loadMatch,
  readMatch,
  saveMatch,
  serializeMatch,
  STORAGE_KEY,
  upgradeBackupKey,
} from '../src/storage/matchStorage';
import type { MatchSet } from '../src/types';
import { installFakeYouTube } from './fakeYouTube';
import { add, events, matchOf, newSet, P, receive, scoreOf } from './helpers';

const defend = (set: MatchSet, defenseTypeId: DefenseTypeId, resultId: string) =>
  addEvent(set, {
    kind: 'event',
    video: null,
    playerId: P(3),
    actionId: 'defense',
    resultId,
    attackTypeId: null,
    defenseTypeId,
  });

beforeEach(() => {
  localStorage.clear();
  installFakeYouTube();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('punkty i akcje', () => {
  it.each(defenseTypes.map(({ id }) => id))('%s: tylko błąd daje punkt, akcja trwa', (type) => {
    for (const result of ['defended', 'counterattack']) {
      const set = defend(receive(newSet()), type, result);
      expect(scoreOf(set)).toEqual({ us: 0, opponent: 0 });
      expect(replaySet(set).rallies).toHaveLength(1);
    }
    if (type !== 'cover') {
      expect(scoreOf(defend(newSet(), type, 'error'))).toEqual({ us: 0, opponent: 1 });
    }
  });

  it('atak nieskończony, asekuracja i błąd rozegrania to jeden punkt', () => {
    let set = add(receive(newSet()), 2, 'attack', 'defended');
    set = add(defend(set, 'cover', 'defended'), 1, 'setting', 'error');
    expect(scoreOf(set)).toEqual({ us: 0, opponent: 1 });
  });
});

describe('zapis', () => {
  it('odczytuje rodzaje bez zmian', () => {
    const match = matchOf([defend(defend(newSet(), 'cover', 'defended'), 'freeball', 'error')], [1]);
    saveMatch(match);
    expect(loadMatch().match).toEqual(match);
  });

  it('starym obronom, także w cofaniu, nie zgaduje rodzaju, a punkty zostają', () => {
    let set = add(add(newSet(), 3, 'defense', 'error'), 4, 'defense', 'counterattack');
    set = removeEntry(set, events(set)[1].id);
    const old = JSON.parse(
      serializeMatch(matchOf([set], [1, 3])).replaceAll(/,"defenseTypeId":("after_attack"|null)/g, '')
    );
    old.formatVersion = 6;
    old.match.rulesVersion = 2;
    const raw = JSON.stringify(old);
    expect(raw).not.toContain('defenseTypeId');

    localStorage.setItem(STORAGE_KEY, raw);
    const { match, notice } = loadMatch();
    expect(notice).toBeNull();
    expect(match!.rulesVersion).toBe(RULES_VERSION);
    expect(localStorage.getItem(upgradeBackupKey(6))).toBe(raw);
    const [migrated] = match!.sets;
    expect(scoreOf(migrated)).toEqual(scoreOf(set));
    expect(events(undoLast(migrated))).toMatchObject([
      { actionId: 'defense', resultId: 'error', defenseTypeId: null },
      { actionId: 'defense', resultId: 'counterattack', defenseTypeId: null },
    ]);
    expect(readMatch(raw)).toMatchObject({ kind: 'match', skipped: 0 });
  });
});

describe('panel i historia', () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
  const pressed = () =>
    defenseTypes
      .filter(({ label }) => button(label).getAttribute('aria-pressed') === 'true')
      .map(({ id }) => id);
  const rows = () =>
    [...document.querySelectorAll('.event-row')].map(
      (row) =>
        `${row.querySelector('.event-action')!.textContent}: ${row.querySelector('.event-result')!.textContent}`
    );
  const saved = () => events(loadMatch().match!.sets[0]);
  const open = (set: MatchSet) => {
    saveMatch(matchOf([set], [1, 2, 3, 4, 5, 6]));
    render(<App />);
  };

  it('zwykła obrona nie wymaga wyboru rodzaju, a pozostałe jednego kliknięcia', () => {
    open(receive(newSet()));
    for (const type of [null, 'Asekuracja', 'Freeball']) {
      click(/Paweł W\./);
      click('Obrona');
      expect(pressed()).toEqual(['after_attack']);
      if (type) {
        click(type);
      }
      click('Obrona do kontry');
      click('Zarejestruj akcję');
    }
    expect(rows().slice(0, 3)).toEqual([
      'Freeball: Obrona do kontry',
      'Asekuracja: Obrona do kontry',
      'Obrona: Obrona do kontry',
    ]);
    expect(saved().slice(1)).toMatchObject([
      { defenseTypeId: 'after_attack' },
      { defenseTypeId: 'cover' },
      { defenseTypeId: 'freeball' },
    ]);
  });

  it('asekuracja nie ma błędu, a wybór błędu znika po zmianie rodzaju', () => {
    open(receive(newSet()));
    click(/Paweł W\./);
    click('Obrona');
    click('Błąd');
    expect(button('Zarejestruj akcję').disabled).toBe(false);
    click('Asekuracja');
    expect(button('Błąd').disabled).toBe(true);
    expect(button('Błąd').title).toContain('Atak: Zablokowany');
    expect(button('Zarejestruj akcję').disabled).toBe(true);
    click('Freeball');
    expect(button('Błąd').disabled).toBe(false);
  });

  it('rodzaj można zmienić w edycji i cofnąć', () => {
    open(defend(newSet(), 'after_attack', 'defended'));
    click('Edytuj zdarzenie');
    click('Freeball');
    click('Zapisz zmiany');
    expect(rows()).toEqual(['Freeball: Obrona']);
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(rows()).toEqual(['Obrona: Obrona']);
  });

  it('edycja starej obrony nie nadaje rodzaju bez decyzji użytkownika', () => {
    const set = defend(newSet(), 'after_attack', 'defended');
    open({ ...set, timeline: set.timeline.map((entry) => ({ ...entry, defenseTypeId: null })) });
    click('Edytuj zdarzenie');
    expect(pressed()).toEqual([]);
    expect(screen.getByText(/nie podano \(starszy zapis\)/)).toBeTruthy();
    click('Obrona do kontry');
    click('Zapisz zmiany');
    expect(saved()).toMatchObject([{ resultId: 'counterattack', defenseTypeId: null }]);
    click('Edytuj zdarzenie');
    click('Obrona po ataku');
    click('Zapisz zmiany');
    expect(saved()).toMatchObject([{ defenseTypeId: 'after_attack' }]);
  });
});
