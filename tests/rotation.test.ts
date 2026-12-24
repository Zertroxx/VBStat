import { describe, expect, it } from 'vitest';
import { applyLibero, findConfigProblem, lineupInRotation } from '../src/domain/lineup';
import { nextRotation, previousRotation, ROTATIONS } from '../src/domain/rotation';
import { replaySet } from '../src/domain/replay';
import {
  configureSet,
  correctRotation,
  removeEntry,
  undoLast,
  updateEvent,
} from '../src/domain/setOperations';
import type { MatchSet, Rotation } from '../src/types';
import type { Id } from '../src/utils/ids';
import { config, contexts, events, LIBERO, LINEUP, newSet, P, receive, rotations, serve } from './helpers';

const setTo = (rotation: Rotation) => () => rotation;

function changeServer(set: MatchSet, index: number, player: number) {
  return updateEvent(set, events(set)[index].id, {
    playerId: P(player),
    actionId: 'serve',
    resultId: 'in_play',
    attackTypeId: null,
    defenseTypeId: null,
  });
}

describe('kolejność rotacji', () => {
  it('P1 → P6 → P5 → P4 → P3 → P2 → P1', () => {
    expect(ROTATIONS.map(nextRotation)).toEqual([6, 1, 2, 3, 4, 5]);
  });

  it('poprzednia rotacja odwraca następną', () => {
    for (const rotation of ROTATIONS) {
      expect(previousRotation(nextRotation(rotation))).toBe(rotation);
    }
  });
});

describe('automatyczne wykrywanie', () => {
  it.each(ROTATIONS)('start zagrywką w P%i: pierwsza zagrywka nie zmienia rotacji', (start) => {
    const set = serve(newSet({ startRotation: start }), 1);
    expect(rotations(set)).toEqual([start]);
  });

  it.each(ROTATIONS)('start przyjęciem w P%i: pierwsza zagrywka zmienia rotację', (start) => {
    const set = serve(receive(newSet({ startRotation: start, firstServe: 'opponent' })), 2);
    expect(rotations(set)).toEqual([start, nextRotation(start)]);
  });

  it('ten sam zagrywający nie zmienia rotacji, inny przesuwa o jedną', () => {
    const set = [1, 1, 2, 2].reduce((s, player) => serve(s, player), newSet());
    expect(rotations(set)).toEqual([1, 1, 6, 6]);
  });

  it('przechodzi pełny obrót i wraca do P1', () => {
    const set = [1, 2, 3, 4, 5, 6, 1].reduce((s, player) => serve(s, player), newSet());
    expect(rotations(set)).toEqual([1, 6, 5, 4, 3, 2, 1]);
  });

  it('inne zdarzenia nie zmieniają rotacji', () => {
    const set = receive(receive(serve(newSet(), 1)));
    expect(rotations(set)).toEqual([1, 1, 1]);
  });

  it('zapisuje historię zmian', () => {
    const set = correctRotation(serve(serve(newSet(), 1), 2), setTo(4));
    expect(replaySet(set).rotationChanges.map(({ from, to, cause }) => [from, to, cause])).toEqual([
      [1, 6, 'serve'],
      [6, 4, 'manual'],
    ]);
  });
});

describe('korekta ręczna', () => {
  it('po korekcie na P4 zagrywka innego zawodnika daje P3', () => {
    const set = serve(correctRotation(serve(newSet(), 1), setTo(4)), 2);
    expect(rotations(set)).toEqual([4, 3]);
  });

  it('po korekcie zagrywka tego samego zawodnika nie zmienia rotacji', () => {
    const set = serve(correctRotation(serve(newSet(), 1), setTo(4)), 1);
    expect(rotations(set)).toEqual([4, 4]);
  });

  it('jest osobnym wpisem, a wcześniejszych zdarzeń nie zmienia', () => {
    const before = serve(serve(newSet(), 1), 2);
    const after = correctRotation(before, nextRotation);
    expect(after.timeline).toHaveLength(3);
    expect(after.timeline.slice(0, 2)).toEqual(before.timeline);
    expect(rotations(after)).toEqual([1, 5]);
  });

  it('działa przed pierwszym zdarzeniem, w obu wariantach startu', () => {
    expect(rotations(serve(correctRotation(newSet(), setTo(3)), 1))).toEqual([3]);
    const reception = correctRotation(newSet({ firstServe: 'opponent' }), setTo(3));
    expect(rotations(serve(receive(reception), 1))).toEqual([3, 2]);
  });

  it('przy edytowanym zdarzeniu zmienia je i późniejsze, ale nie wcześniejsze', () => {
    const set = [1, 2, 3, 4].reduce((s, player) => serve(s, player), newSet());
    const corrected = correctRotation(set, setTo(2), events(set)[1].id);
    expect(rotations(corrected)).toEqual([1, 2, 1, 6]);
  });

  it('kolejne korekty tego samego zdarzenia sumują się', () => {
    const set = serve(serve(newSet(), 1), 2);
    const id = events(set)[0].id;
    const corrected = correctRotation(correctRotation(set, nextRotation, id), nextRotation, id);
    expect(rotations(corrected)).toEqual([5, 4]);
  });

  it('zmiana zagrywającego przelicza rotacje tylko do korekty', () => {
    let set = [1, 1, 1].reduce((s, player) => serve(s, player), newSet());
    set = serve(correctRotation(set, setTo(4)), 2);
    expect(rotations(set)).toEqual([1, 1, 4, 3]);
    expect(rotations(changeServer(set, 1, 9))).toEqual([1, 6, 4, 3]);
  });

  it('zmiana ostatniego zagrywającego przed korektą nic nie zmienia za nią', () => {
    const set = serve(correctRotation(serve(newSet(), 1), setTo(4)), 2);
    expect(rotations(changeServer(set, 0, 2))).toEqual([4, 3]);
  });

  it('zostaje po usunięciu zdarzenia, przy którym ją wykonano', () => {
    const set = serve(correctRotation(serve(serve(newSet(), 1), 2), setTo(4)), 3);
    const removed = removeEntry(set, events(set)[1].id);
    expect(rotations(removed)).toEqual([1, 3]);
  });

  it('nowa korekta po usuniętym zdarzeniu nie rusza wcześniejszych', () => {
    let set = correctRotation(serve(serve(newSet(), 1), 2), setTo(4));
    set = correctRotation(removeEntry(set, events(set)[1].id), nextRotation);
    expect(rotations(set)).toEqual([1]);
    expect(replaySet(set).rotation).toBe(3);
  });

  it('usunięcie korekty przywraca automatyczne rotacje', () => {
    const set = serve(correctRotation(serve(newSet(), 1), setTo(4)), 2);
    const correction = set.timeline.find((entry) => entry.kind === 'rotation')!;
    expect(rotations(removeEntry(set, correction.id))).toEqual([1, 6]);
  });
});

describe('przeliczanie historii', () => {
  it('po edycji, usunięciu i cofnięciu', () => {
    const set = [1, 2, 3].reduce((s, player) => serve(s, player), newSet());
    const edited = changeServer(set, 1, 1);
    expect(rotations(edited)).toEqual([1, 1, 6]);
    expect(rotations(undoLast(edited))).toEqual([1, 6, 5]);
    expect(rotations(removeEntry(set, events(set)[1].id))).toEqual([1, 6]);
  });

  it('po zmianie konfiguracji początkowej', () => {
    const set = serve(serve(newSet(), 1), 2);
    const changed = configureSet(set, config({ startRotation: 5, firstServe: 'opponent' }));
    expect(rotations(changed)).toEqual([4, 3]);
  });
});

describe('ustawienie w strefach', () => {
  it('po jednej zmianie rotacji zagrywa zawodnik ze strefy 2', () => {
    expect(lineupInRotation(LINEUP, 1, 6)).toEqual({
      1: P(2),
      2: P(3),
      3: P(4),
      4: P(5),
      5: P(6),
      6: P(1),
    });
  });

  it.each(ROTATIONS)('w każdej rotacji od startu w P%i zawodnicy idą 1 → 6 → 5 → …', (start) => {
    let rotation = start;
    for (let step = 0; step < 6; step += 1) {
      const lineup = lineupInRotation(LINEUP, start, rotation);
      // Zawodnik zaczynający w strefie z tak jak rozgrywający idzie z rotacją.
      expect(lineup[rotation]).toBe(LINEUP[start]);
      expect(new Set(Object.values(lineup)).size).toBe(6);
      const following = lineupInRotation(LINEUP, start, nextRotation(rotation));
      for (const zone of ROTATIONS) {
        expect(following[nextRotation(zone)]).toBe(lineup[zone]);
      }
      rotation = nextRotation(rotation);
    }
  });

  it('zdarzenie dostaje ustawienie ze swojej rotacji, także po korekcie', () => {
    const set = serve(serve(newSet(), 1), 2);
    expect(contexts(set)[1].lineup?.[1]).toBe(P(2));
    expect(contexts(correctRotation(set, nextRotation))[1].lineup?.[1]).toBe(P(3));
  });

  it('bez ustawienia rotacje nadal działają', () => {
    const set = serve(serve(newSet({ lineup: null }), 1), 2);
    expect(rotations(set)).toEqual([1, 6]);
    expect(contexts(set)[1].court).toBeNull();
  });
});

describe('libero', () => {
  // Środkowi zaczynają w strefach 3 i 6.
  const libero = { playerId: LIBERO, replaces: [P(3), P(6)] as [Id, Id] };

  it.each(ROTATIONS)('w rotacji P%i przy przyjęciu zawsze jest w drugiej linii', (rotation) => {
    const court = applyLibero(lineupInRotation(LINEUP, 1, rotation), libero, 'opponent');
    const zone = ROTATIONS.find((item) => court[item] === LIBERO);
    expect([1, 5, 6]).toContain(zone);
    expect(new Set(Object.values(court)).size).toBe(6);
  });

  it('przy naszej zagrywce schodzi tylko wtedy, gdy zagrywa środkowy', () => {
    const without = ROTATIONS.filter((rotation) => {
      const lineup = lineupInRotation(LINEUP, 1, rotation);
      return !Object.values(applyLibero(lineup, libero, 'us')).includes(LIBERO);
    });
    expect(without.map((rotation) => lineupInRotation(LINEUP, 1, rotation)[1])).toEqual([P(6), P(3)]);
  });

  it('wraca za środkowego, gdy ten straci zagrywkę', () => {
    // Set zaczyna środkowy (6) w strefie 1.
    const lineup = { 1: P(6), 2: P(1), 3: P(2), 4: P(3), 5: P(4), 6: P(5) };
    const set = receive(serve(newSet({ lineup, libero }), 6, 'error'), 7);
    const [serving, receiving] = contexts(set);
    expect(serving.court?.[1]).toBe(P(6));
    expect(receiving.court?.[1]).toBe(LIBERO);
    expect(receiving.lineup?.[1]).toBe(P(6));
    expect(receiving.issue).toBeNull();
  });

  it('ostrzega o zawodniku spoza boiska, ale zapisuje zdarzenie', () => {
    const set = receive(newSet({ firstServe: 'opponent', libero }), 6);
    expect(contexts(set)[0].issue).toBe('player_off_court');
    expect(contexts(receive(newSet({ libero }), 7))[0].issue).toBeNull();
  });

  it('ostrzega, gdy zagrywa zawodnik spoza strefy 1', () => {
    expect(contexts(serve(newSet(), 1))[0].issue).toBeNull();
    expect(contexts(serve(newSet(), 4))[0].issue).toBe('server_not_in_zone_1');
  });
});

describe('sprawdzanie konfiguracji', () => {
  it('odrzuca błędne ustawienia', () => {
    const twice = { ...LINEUP, 2: P(1) };
    expect(findConfigProblem(config({ lineup: twice }))).not.toBeNull();
    expect(
      findConfigProblem(config({ libero: { playerId: P(1), replaces: [P(3), P(6)] } }))
    ).not.toBeNull();
    expect(
      findConfigProblem(config({ libero: { playerId: P(7), replaces: [P(3), P(4)] } }))
    ).not.toBeNull();
    expect(
      findConfigProblem(config({ lineup: null, libero: { playerId: P(7), replaces: [P(3), P(6)] } }))
    ).not.toBeNull();
    expect(findConfigProblem(config({ libero: { playerId: P(7), replaces: [P(6), P(3)] } }))).toBeNull();
  });
});
