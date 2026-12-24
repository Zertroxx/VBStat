// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { replaySet } from '../src/domain/replay';
import { RULES_VERSION } from '../src/domain/scoring';
import { removeEntry, undoLast } from '../src/domain/setOperations';
import { serializeMatch } from '../src/storage/matchFormat';
import { loadMatch, saveMatch, STORAGE_KEY, upgradeBackupKey } from '../src/storage/matchStorage';
import type { MatchSet } from '../src/types';
import { installFakeYouTube } from './fakeYouTube';
import { renderMatch, add, events, matchOf, newSet, receive, scoreOf } from './helpers';

beforeEach(() => {
  localStorage.clear();
  installFakeYouTube();
});
afterEach(cleanup);

const results = (set: MatchSet) =>
  events(set).map((event) => event.kind === 'event' && event.resultId);

describe('wyniki obrony', () => {
  it('udana asekuracja nie daje punktu, a następny błąd daje jeden', () => {
    let set = add(receive(newSet()), 2, 'attack', 'defended');
    set = add(set, 3, 'defense', 'cover');
    expect(scoreOf(set)).toEqual({ us: 0, opponent: 0 });
    set = add(set, 1, 'setting', 'error');
    expect(scoreOf(set)).toEqual({ us: 0, opponent: 1 });
    expect(replaySet(set).rallies).toHaveLength(1);
  });

  it('w panelu każdy to jedno kliknięcie, bez dodatkowego rodzaju', () => {
    saveMatch(matchOf([receive(newSet())], [1, 2, 3, 4, 5, 6]));
    renderMatch();
    const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
    const labels = ['Obrona po ataku', 'Asekuracja', 'Freeball', 'Błąd'];
    for (const label of labels) {
      click(/Paweł W\./);
      click('Obrona');
      expect(
        [...document.querySelectorAll('.result-grid button')].map((item) => item.textContent)
      ).toEqual(labels);
      expect(document.querySelector('.attack-detail')).toBeNull();
      click(label);
      click('Zarejestruj akcję');
    }
    expect(
      [...document.querySelectorAll('.event-result')].map((item) => item.textContent).slice(0, 4)
    ).toEqual(labels.toReversed());
    expect(screen.getByTestId('score-opponent').textContent).toBe('1');
  });
});

describe('aktualizacja starszych meczów', () => {
  // Zapis z podanymi obronami; ostatnia jest usunięta i czeka w cofaniu.
  function open(version: number, defenses: Record<string, string>[]) {
    let set = newSet();
    for (const _ of defenses) {
      set = add(set, 3, 'defense', 'old');
    }
    set = removeEntry(set, events(set).at(-1)!.id);
    const saved = JSON.parse(serializeMatch(matchOf([set], [3])));
    const [raw] = saved.match.sets;
    [...raw.timeline, raw.undo.at(-1).timeline.removed[0]].forEach((entry, index) =>
      Object.assign(entry, defenses[index])
    );
    saved.formatVersion = version;
    saved.match.rulesVersion = version === 6 ? 2 : 3;
    const text = JSON.stringify(saved);
    localStorage.setItem(STORAGE_KEY, text);
    const { match, notice } = loadMatch();
    expect(notice).toBeNull();
    expect(match!.rulesVersion).toBe(RULES_VERSION);
    expect(localStorage.getItem(upgradeBackupKey(version))).toBe(text);
    return match!.sets[0];
  }

  it('wersja 6: obrona i obrona do kontry to obrona po ataku, także w cofaniu', () => {
    const set = open(6, [
      { resultId: 'defended' },
      { resultId: 'error' },
      { resultId: 'counterattack' },
    ]);
    expect(results(set)).toEqual(['after_attack', 'error']);
    expect(results(undoLast(set))).toEqual(['after_attack', 'error', 'after_attack']);
    expect(scoreOf(set)).toEqual({ us: 0, opponent: 1 });
  });

  it('wersja robocza 7: rodzaj staje się wynikiem, a błąd zostaje błędem', () => {
    const set = open(7, [
      { resultId: 'counterattack', defenseTypeId: 'cover' },
      { resultId: 'error', defenseTypeId: 'freeball' },
      { resultId: 'defended', defenseTypeId: null as unknown as string },
      { resultId: 'defended', defenseTypeId: 'freeball' },
    ]);
    expect(results(undoLast(set))).toEqual(['cover', 'error', 'after_attack', 'freeball']);
    expect(JSON.stringify(set)).not.toContain('defenseTypeId');
  });

  it('wynik ataku „Nieskończony” się nie zmienia', () => {
    const saved = JSON.parse(
      serializeMatch(matchOf([add(newSet(), 2, 'attack', 'defended')], [2]))
    );
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, formatVersion: 6 }));
    expect(results(loadMatch().match!.sets[0])).toEqual(['defended']);
  });
});
