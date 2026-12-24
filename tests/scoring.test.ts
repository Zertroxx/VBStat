import { describe, expect, it } from 'vitest';
import { actionTypes } from '../src/data/mockData';
import type { ActionId } from '../src/data/mockData';
import { replaySet } from '../src/domain/replay';
import { scoreDifference, scoringRules } from '../src/domain/scoring';
import {
  addEvent,
  addSet,
  canRemoveSet,
  configureSet,
  correctRotation,
  correctScore,
  createSet,
  finishSet,
  removeEntry,
  removeSet,
  reopenSet,
  toggleFavorite,
  undoLast,
  updateEvent,
  updateOpponentEvent,
  updateSet,
} from '../src/domain/setOperations';
import type { MatchSet, Score } from '../src/types';
import { add, config, contexts, events, newMatch, newSet, opponent, P, receive, scoreOf, serve } from './helpers';

const US: Score = { us: 1, opponent: 0 };
const OPPONENT: Score = { us: 0, opponent: 1 };
const NONE: Score = { us: 0, opponent: 0 };

// Tabela przepisana ze specyfikacji, niezależnie od kodu.
const TABLE: [ActionId, string, Score][] = [
  ['attack', 'point', US],
  ['serve', 'ace', US],
  ['block', 'point', US],
  ['attack', 'blocked', OPPONENT],
  ['attack', 'error', OPPONENT],
  ['serve', 'error', OPPONENT],
  ['reception', 'error', OPPONENT],
  ['defense', 'error', OPPONENT],
  ['other', 'net_fault', OPPONENT],
  ['other', 'line_fault', OPPONENT],
  ['other', 'out', OPPONENT],
  ['other', 'rotation_fault', OPPONENT],
  ['other', 'other', OPPONENT],
  ['attack', 'defended', NONE],
  ['serve', 'in_play', NONE],
  ['reception', 'perfect', NONE],
  ['reception', 'positive', NONE],
  ['reception', 'negative', NONE],
  ['block', 'touch', NONE],
  ['block', 'no_effect', NONE],
  ['defense', 'after_attack', NONE],
  ['defense', 'cover', NONE],
  ['defense', 'freeball', NONE],
  ['setting', 'positive', NONE],
  ['setting', 'negative', NONE],
  ['setting', 'error', OPPONENT],
  ['setting', 'situational', NONE],
];

describe('tabela punktów', () => {
  it.each(TABLE)('%s / %s', (actionId, resultId, expected) => {
    expect(scoreOf(add(newSet(), 1, actionId, resultId))).toEqual(expected);
  });

  it('obejmuje dokładnie cały katalog akcji', () => {
    const catalog = actionTypes.flatMap((a) => a.results.map((r) => `${a.id}/${r.id}`)).sort();
    const rules = Object.entries(scoringRules)
      .flatMap(([action, results]) => Object.keys(results).map((result) => `${action}/${result}`))
      .sort();
    expect(rules).toEqual(catalog);
    expect(TABLE.map(([action, result]) => `${action}/${result}`).sort()).toEqual(catalog);
  });

  it('nieznany wynik nie zmienia punktów', () => {
    expect(scoreOf(add(newSet(), 1, 'attack', 'nieznany'))).toEqual(NONE);
  });
});

describe('uproszczone zdarzenia przeciwnika', () => {
  it('punkt i błąd przeciwnika', () => {
    expect(scoreOf(opponent(newSet(), 'opponent_point'))).toEqual(OPPONENT);
    expect(scoreOf(opponent(newSet(), 'opponent_error'))).toEqual(US);
  });

  it('kończy trwającą akcję, a po zdobytym punkcie zaczyna nową', () => {
    const open = opponent(serve(newSet(), 1), 'opponent_error');
    expect(contexts(open).map((c) => c.rallyNumber)).toEqual([1, 1]);
    const closed = opponent(serve(newSet(), 1, 'ace'), 'opponent_point');
    expect(contexts(closed).map((c) => c.rallyNumber)).toEqual([1, 2]);
  });

  it('nie są dodawane automatycznie', () => {
    const set = add(serve(newSet(), 1), 2, 'attack', 'point');
    expect(events(set)).toHaveLength(2);
    expect(scoreOf(set)).toEqual(US);
  });

  it('można zmienić ich rodzaj', () => {
    const set = opponent(newSet(), 'opponent_point');
    expect(scoreOf(updateOpponentEvent(set, events(set)[0].id, 'opponent_error'))).toEqual(US);
  });
});

describe('punkty nie są naliczane podwójnie', () => {
  it('ponowne przeliczanie daje ten sam wynik', () => {
    const set = add(serve(newSet(), 1), 2, 'attack', 'point');
    replaySet(set);
    expect(replaySet(set)).toEqual(replaySet(set));
    expect(scoreOf(set)).toEqual(US);
  });

  it('zmiana wyróżnienia i korekta rotacji nie dają punktu', () => {
    const set = serve(newSet(), 1, 'ace');
    const changed = correctRotation(toggleFavorite(set, events(set)[0].id), () => 3);
    expect(scoreOf(changed)).toEqual(US);
  });

  it('szybkie operacje dostają różne ID', () => {
    let set = newSet();
    for (let i = 0; i < 50; i += 1) {
      set = serve(set, 1);
    }
    expect(new Set(set.timeline.map((entry) => entry.id)).size).toBe(50);
  });
});

describe('kontekst zdarzeń', () => {
  it('zna wynik, numer akcji i drużynę zagrywającą', () => {
    let set = add(serve(newSet(), 1), 2, 'attack', 'error');
    set = opponent(receive(set), 'opponent_error');
    const result = contexts(set).map((c) => [
      c.rallyNumber,
      c.servingTeam,
      `${c.scoreBefore.us}:${c.scoreBefore.opponent}`,
      `${c.scoreAfter.us}:${c.scoreAfter.opponent}`,
    ]);
    expect(result).toEqual([
      [1, 'us', '0:0', '0:0'],
      [1, 'us', '0:0', '0:1'],
      [2, 'opponent', '0:1', '0:1'],
      [2, 'opponent', '0:1', '1:1'],
    ]);
  });

  it('bez zagrywki i przyjęcia zagrywa zdobywca ostatniego punktu', () => {
    let set = opponent(newSet({ firstServe: 'opponent' }), 'opponent_error');
    set = opponent(set, 'opponent_error');
    expect(contexts(set).map((c) => c.servingTeam)).toEqual(['opponent', 'us']);
  });
});

describe('korekty wyniku', () => {
  it('są niezależne od zdarzeń', () => {
    const set = correctScore(serve(newSet(), 1, 'ace'), 'opponent', 1);
    const replay = replaySet(set);
    expect(replay.automaticScore).toEqual(US);
    expect(replay.corrections).toEqual(OPPONENT);
    expect(replay.score).toEqual({ us: 1, opponent: 1 });

    const removed = replaySet(removeEntry(set, events(set)[0].id));
    expect(removed.automaticScore).toEqual(NONE);
    expect(removed.corrections).toEqual(OPPONENT);
  });

  it('edycja zdarzenia przelicza tylko wynik automatyczny', () => {
    const set = correctScore(serve(newSet(), 1, 'ace'), 'us', 1);
    const edited = updateEvent(set, events(set)[0].id, {
      playerId: P(1),
      actionId: 'serve',
      resultId: 'error',
      attackTypeId: null,
    });
    expect(replaySet(edited).automaticScore).toEqual(OPPONENT);
    expect(replaySet(edited).corrections).toEqual(US);
  });

  it('każdą można cofnąć osobno', () => {
    const set = correctScore(correctScore(newSet(), 'us', 1), 'us', 1);
    expect(scoreOf(undoLast(set))).toEqual(US);
    expect(scoreOf(undoLast(undoLast(set)))).toEqual(NONE);
  });

  it('nie schodzą poniżej zera', () => {
    const set = newSet();
    expect(correctScore(set, 'us', -1)).toBe(set);
    expect(scoreOf(correctScore(serve(set, 1, 'ace'), 'us', -1))).toEqual(NONE);
  });
});

describe('cofanie', () => {
  it('odtwarza każdy poprzedni stan po mieszanych operacjach', () => {
    const base = createSet(1);
    const steps: ((set: MatchSet) => MatchSet)[] = [
      (s) => configureSet(s, config()),
      (s) => serve(s, 1),
      (s) => add(s, 2, 'attack', 'point'),
      (s) => correctRotation(s, () => 4),
      (s) => correctScore(s, 'opponent', 1),
      (s) => serve(s, 2),
      (s) => removeEntry(s, events(s)[1].id),
      (s) => correctRotation(s, () => 2, events(s)[0].id),
      (s) => toggleFavorite(s, events(s)[0].id),
      (s) => configureSet(s, config({ startRotation: 3 })),
      (s) => finishSet(s, { us: 25, opponent: 20 }),
      (s) => reopenSet(s),
      (s) => removeEntry(s, s.timeline[0].id),
    ];
    const history = [base];
    for (const step of steps) {
      const previous = history[history.length - 1];
      const next = step(previous);
      expect(next).not.toBe(previous);
      history.push(next);
    }

    let current = history[history.length - 1];
    for (const expected of history.slice(0, -1).reverse()) {
      current = undoLast(current);
      expect(current).toEqual(expected);
    }
    expect(undoLast(current)).toBe(current);
  });

  it('pamięta ograniczoną liczbę kroków', () => {
    let set = newSet();
    for (let i = 0; i < 150; i += 1) {
      set = serve(set, 1);
    }
    expect(set.undo).toHaveLength(100);
    for (let i = 0; i < 100; i += 1) {
      set = undoLast(set);
    }
    expect(events(set)).toHaveLength(50);
  });
});

describe('zakończenie i ponowne otwarcie', () => {
  const played = correctScore(serve(newSet(), 1, 'ace'), 'opponent', 1);

  it('wynik rzeczywisty jest osobny i nie tworzy zdarzeń', () => {
    const finished = finishSet(played, { us: 25, opponent: 20 });
    expect(finished.officialScore).toEqual({ us: 25, opponent: 20 });
    expect(finished.timeline).toBe(played.timeline);
    expect(scoreDifference(finished.officialScore!, scoreOf(finished))).toEqual({
      us: 24,
      opponent: 19,
    });
    expect(scoreDifference({ us: 1, opponent: 1 }, scoreOf(finished))).toBeNull();
  });

  it('wymaga poprawnego wyniku', () => {
    for (const us of [-1, 1.5, Number.NaN]) {
      expect(finishSet(played, { us, opponent: 20 })).toBe(played);
    }
  });

  it('zakończonego seta nie da się zmienić bez otwarcia', () => {
    const finished = finishSet(played, { us: 25, opponent: 20 });
    expect(serve(finished, 1)).toBe(finished);
    expect(removeEntry(finished, events(finished)[0].id)).toBe(finished);
    expect(correctScore(finished, 'us', 1)).toBe(finished);
    expect(correctRotation(finished, () => 2)).toBe(finished);
    expect(configureSet(finished, config())).toBe(finished);
  });

  it('po otwarciu można edytować i wpisać inny wynik', () => {
    const reopened = reopenSet(finishSet(played, { us: 25, opponent: 20 }));
    expect(reopened.officialScore).toEqual({ us: 25, opponent: 20 });
    const finished = finishSet(serve(reopened, 1, 'ace'), { us: 25, opponent: 21 });
    expect(finished.officialScore).toEqual({ us: 25, opponent: 21 });
    expect(scoreOf(finished)).toEqual({ us: 2, opponent: 1 });
  });
});

describe('sety', () => {
  it('bez konfiguracji nie można rejestrować zdarzeń', () => {
    const set = createSet(1);
    expect(addEvent(set, { kind: 'opponent', video: null, type: 'opponent_point' })).toBe(set);
  });

  it('kolejny set dopiero po zakończeniu poprzedniego, zmiany się nie mieszają', () => {
    let match = newMatch([1, 2]);
    expect(addSet(match)).toBe(match);
    const firstId = match.currentSetId;
    match = updateSet(match, firstId, (s) =>
      finishSet(serve(configureSet(s, config()), 1, 'ace'), { us: 25, opponent: 0 })
    );
    match = addSet(match);
    const secondId = match.sets[1].id;
    expect(match.currentSetId).toBe(secondId);
    expect(match.sets.map((set) => set.number)).toEqual([1, 2]);
    expect(canRemoveSet(match, secondId)).toBe(true);
    expect(removeSet(match, secondId).currentSetId).toBe(firstId);

    const firstSet = match.sets[0];
    match = updateSet(match, secondId, (s) => serve(configureSet(s, config({ startRotation: 4 })), 1));
    expect(match.sets[0]).toBe(firstSet);
    expect(canRemoveSet(match, secondId)).toBe(false);
  });
});
