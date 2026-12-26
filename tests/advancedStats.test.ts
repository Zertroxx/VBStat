// Statystyki zaawansowane: samo liczenie (KONCEPCJA, punkt 11.1).
import { describe, expect, it } from 'vitest';
import { actionTypes } from '../src/data/mockData';
import { computeAdvancedStats } from '../src/domain/advancedStats';
import type { AdvancedStats, AttackPhase } from '../src/domain/advancedStats';
import { computeStats, countAction } from '../src/domain/matchStats';
import { replaySet } from '../src/domain/replay';
import { addSubstitution, correctRotation, correctScore } from '../src/domain/setOperations';
import {
  actionPoints,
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
} from '../src/domain/statFormulas';
import type { MatchSet, SetConfig } from '../src/types';
import { add, LIBERO, newSet, opponent, P, receive, serve } from './helpers';

const compute = (...sets: MatchSet[]) => computeAdvancedStats([{ sets }]);
const player = (stats: AdvancedStats, place: number) => stats.players.get(P(place))!;
const attempts = (stats: AdvancedStats) =>
  Object.fromEntries(
    Object.entries(stats.team.attacks).map(([phase, count]) => [phase, count.attempts])
  ) as Record<AttackPhase, number>;

// Set policzony ręcznie. Zaczynamy zagrywką w P1.
function countedSet(): MatchSet {
  let set = newSet();
  set = serve(set, 1, 'ace'); // 1:0, nasza zagrywka wygrana
  set = add(serve(set, 1), 5, 'defense', 'after_attack');
  set = add(add(set, 1, 'setting', 'positive'), 4, 'attack', 'point'); // 2:0, kontratak
  set = serve(set, 1, 'error'); // 2:1, nasza zagrywka przegrana
  set = add(receive(set, 5, 'perfect'), 1, 'setting', 'positive');
  set = add(set, 4, 'attack', 'blocked'); // 2:2, po dobrym przyjęciu
  set = add(receive(set, 5, 'negative'), 1, 'setting', 'negative');
  set = add(add(set, 3, 'attack', 'defended'), 5, 'defense', 'cover');
  set = add(add(set, 1, 'setting', 'situational'), 4, 'attack', 'point'); // 3:2, po złym, potem kontra
  set = opponent(serve(set, 2), 'opponent_point'); // 3:3, P6
  set = receive(set, 5, 'error'); // 3:4
  return set;
}

describe('liczenie całych akcji', () => {
  const stats = compute(countedSet());

  it('side-out i własna zagrywka, razem i w rotacjach', () => {
    expect(stats.sideOut).toEqual({ count: 1, attempts: 3 });
    expect(stats.ownServe).toEqual({ count: 2, attempts: 4 });
    expect(stats.sideOutAfterGood).toEqual({ count: 0, attempts: 1 });
    expect(stats.sideOutAfterBad).toEqual({ count: 1, attempts: 1 });
    const inRotation = Object.fromEntries(stats.rotations.map((item) => [item.rotation, item]));
    expect(inRotation[1].sideOut).toEqual({ count: 1, attempts: 2 });
    expect(inRotation[1].ownServe).toEqual({ count: 2, attempts: 3 });
    expect(inRotation[6].sideOut).toEqual({ count: 0, attempts: 1 });
    expect(inRotation[6].ownServe).toEqual({ count: 0, attempts: 1 });
  });

  it('atak po dobrym i złym przyjęciu oraz kontratak', () => {
    expect(player(stats, 4).attacks).toEqual({
      good_reception: { attempts: 1, points: 0, lost: 1 },
      bad_reception: { attempts: 0, points: 0, lost: 0 },
      counter: { attempts: 2, points: 2, lost: 0 },
      unknown: { attempts: 0, points: 0, lost: 0 },
    });
    expect(player(stats, 3).attacks.bad_reception).toEqual({ attempts: 1, points: 0, lost: 0 });
  });

  it('breakpointy, wygrane zagrywki i asysty', () => {
    expect([player(stats, 1).breakPoints, player(stats, 4).breakPoints]).toEqual([1, 1]);
    expect(stats.team.breakPoints).toBe(2);
    expect(servesWon(player(stats, 1))).toEqual({ count: 2, attempts: 3 });
    expect(servesWon(player(stats, 2))).toEqual({ count: 0, attempts: 1 });
    // Trzecia wystawa była przed atakiem zablokowanym, a druga przed nieskończonym.
    expect(player(stats, 1).assists).toBe(2);
  });
});

describe('grupa ataku', () => {
  it('atak bez rozegrania zaraz po przyjęciu jest pierwszym atakiem', () => {
    expect(attempts(compute(add(receive(newSet()), 5, 'attack', 'point')))).toMatchObject({
      good_reception: 1,
      counter: 0,
    });
  });

  it.each([
    ['obrona', 'defense', 'after_attack'],
    ['freeball', 'defense', 'freeball'],
    ['blok', 'block', 'touch'],
    ['wcześniejszy atak', 'attack', 'defended'],
  ] as const)('%s po przyjęciu oznacza kontratak', (_name, action, result) => {
    const set = add(add(receive(newSet()), 3, action, result), 4, 'attack', 'point');
    expect(attempts(compute(set)).counter).toBe(1);
  });

  it('przy zagrywce przeciwnika bez zapisanego przyjęcia atak jest osobno', () => {
    const set = add(serve(newSet(), 1, 'error'), 4, 'attack', 'point');
    expect(attempts(compute(set))).toMatchObject({ unknown: 1, counter: 0 });
  });

  it('po naszym punkcie bez zapisanej zagrywki to kontratak i breakpoint', () => {
    const stats = compute(add(add(receive(newSet()), 4, 'attack', 'point'), 3, 'attack', 'point'));
    expect(attempts(stats)).toMatchObject({ good_reception: 1, counter: 1 });
    expect([stats.team.breakPoints, stats.extraPoints]).toEqual([1, 1]);
  });

  it('przyjęcie z poprzedniej akcji się nie liczy', () => {
    const set = add(serve(add(receive(newSet()), 4, 'attack', 'point'), 2), 4, 'attack', 'point');
    expect(attempts(compute(set))).toMatchObject({ good_reception: 1, counter: 1 });
  });
});

describe('niepełny zapis', () => {
  it('akcja bez punktu i korekta wyniku nie zmieniają side-outu', () => {
    let set = add(receive(newSet()), 4, 'attack', 'defended');
    set = opponent(receive(set), 'opponent_error');
    set = correctScore(set, 'us', 1);
    const stats = compute(set);
    expect(stats.sideOut).toEqual({ count: 1, attempts: 1 });
    expect(stats.ralliesWithoutPoint).toBe(1);
    expect(stats.corrections).toEqual({ us: 1, opponent: 0 });
  });

  it('przy podwójnym punkcie o akcji decyduje pierwszy', () => {
    const set = add(add(receive(newSet()), 4, 'attack', 'point'), 3, 'attack', 'error');
    expect(compute(set).sideOut).toEqual({ count: 1, attempts: 1 });
  });

  it('bez konfiguracji seta rotacja jest nieznana', () => {
    const withoutConfig = (set: MatchSet): MatchSet => ({ ...set, config: null });
    const stats = compute(withoutConfig(serve(newSet(), 1, 'ace')));
    expect(stats.rotations.at(-1)).toEqual({
      rotation: null,
      sideOut: { count: 0, attempts: 0 },
      ownServe: { count: 1, attempts: 1 },
    });
    // Nie wiadomo, kto zagrywał.
    const unknown = compute(withoutConfig(add(newSet(), 4, 'attack', 'point')));
    expect([unknown.ralliesWithoutServer, unknown.team.attacks.unknown.attempts]).toEqual([1, 1]);
  });

  it('korekta rotacji przenosi akcję do poprawionej rotacji', () => {
    const stats = compute(correctRotation(serve(newSet(), 1, 'ace'), () => 4));
    const used = stats.rotations.filter(({ ownServe }) => ownServe.attempts > 0);
    expect(used.map(({ rotation }) => rotation)).toEqual([4]);
  });
});

describe('rozegrane mecze i sety', () => {
  const full: Partial<SetConfig> = { libero: { playerId: LIBERO, replaces: [P(3), P(6)] } };

  it('liczą się szóstka, libero, zmiany i osoby ze zdarzeniem', () => {
    let set = serve(newSet(full), 1, 'ace');
    set = addSubstitution(set, null, { inId: P(8), outId: P(2), role: null });
    set = add(set, 9, 'defense', 'after_attack');
    const stats = compute(set);
    const places = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(stats.players.size).toBe(9);
    expect(places.map((place) => player(stats, place).sets)).toEqual(places.map(() => 1));
    expect(player(stats, 7).roles).toEqual(['libero']);
  });

  it('zmiana, która nie zadziałała, się nie liczy', () => {
    let set = serve(newSet(full), 1, 'ace');
    set = addSubstitution(set, null, { inId: P(8), outId: P(2), role: null });
    const change = set.timeline.at(-1)!;
    // Schodzi osoba, której nie ma w szóstce.
    set = {
      ...set,
      timeline: set.timeline.map((entry) =>
        entry === change && entry.kind === 'substitution' ? { ...entry, outId: P(10) } : entry
      ),
    };
    expect(compute(set).players.has(P(8))).toBe(false);
  });

  it('set bez akcji nie jest rozegrany, a mecze liczą się osobno od setów', () => {
    const played = serve(newSet(), 1, 'ace');
    const stats = computeAdvancedStats([
      { sets: [played, played, newSet()] },
      { sets: [played] },
      { sets: [newSet()] },
    ]);
    expect([stats.team.matches, stats.team.sets]).toEqual([2, 3]);
    expect([player(stats, 4).matches, player(stats, 4).sets]).toEqual([2, 3]);
    const aces = stats.team.results.serve.ace;
    expect(inMode(aces, 'total', stats.team)).toBe(3);
    expect(inMode(aces, 'per_match', stats.team)).toBe(1.5);
    expect(inMode(aces, 'per_set', stats.team)).toBe(1);
  });

  it('brak meczów daje zera i brak średnich', () => {
    const { team, players, sideOut } = computeAdvancedStats([]);
    expect([team.matches, players.size, percent(sideOut)]).toEqual([0, 0, null]);
    expect(inMode(0, 'per_match', team)).toBeNull();
  });
});

describe('wzory', () => {
  const repeat = (set: MatchSet, count: number, step: (set: MatchSet) => MatchSet) =>
    Array.from({ length: count }).reduce<MatchSet>(step, set);

  it('zagrywka', () => {
    let set = repeat(newSet(), 1, (item) => serve(item, 1, 'ace'));
    set = repeat(set, 2, (item) => serve(item, 1, 'error'));
    set = repeat(set, 5, (item) => serve(item, 1));
    const { team } = compute(set);
    expect(serveAces(team)).toEqual({ count: 1, attempts: 8 });
    expect(serveErrors(team)).toEqual({ count: 2, attempts: 8 });
    expect(serveEfficiency(team)).toEqual({ count: -1, attempts: 8 });
    expect(percent(serveEfficiency(team))).toBe(-13);
  });

  it('przyjęcie: pozytywne obejmuje perfekcyjne', () => {
    const set = ['perfect', 'positive', 'negative', 'error'].reduce(
      (item, result) => receive(item, 5, result),
      newSet()
    );
    const { team } = compute(set);
    expect(receptionPositive(team)).toEqual({ count: 2, attempts: 4 });
    expect(receptionPerfect(team)).toEqual({ count: 1, attempts: 4 });
    expect(receptionErrors(team)).toEqual({ count: 1, attempts: 4 });
  });

  it('atak: skuteczność i efektywność', () => {
    const set = ['point', 'point', 'point', 'error', 'blocked', 'defended', 'defended'].reduce(
      (item, result) => add(receive(item), 4, 'attack', result),
      newSet()
    );
    const attacks = allAttacks(compute(set).team);
    expect(attackKill(attacks)).toEqual({ count: 3, attempts: 7 });
    expect(attackEfficiency(attacks)).toEqual({ count: 1, attempts: 7 });
    expect([percent(attackKill(attacks)), percent(attackEfficiency(attacks))]).toEqual([43, 14]);
  });

  it('dokładność rozegrania pomija wystawy sytuacyjne', () => {
    const set = ['positive', 'positive', 'negative', 'situational', 'error'].reduce(
      (item, result) => add(item, 1, 'setting', result),
      receive(newSet())
    );
    expect(settingAccuracy(compute(set).team)).toEqual({ count: 2, attempts: 4 });
  });

  it('procent od pierwszej próby, bez prób i bez minus zera', () => {
    expect(percent({ count: 1, attempts: 1 })).toBe(100);
    expect(percent({ count: 0, attempts: 0 })).toBeNull();
    expect(Object.is(percent({ count: -1, attempts: 300 }), 0)).toBe(true);
  });

  it('punkty w elementach', () => {
    const { team } = compute(countedSet());
    expect(actionPoints(team, 'attack')).toEqual({ us: 2, opponent: 1 });
    expect(actionPoints(team, 'serve')).toEqual({ us: 1, opponent: 1 });
    expect(actionPoints(team, 'reception')).toEqual({ us: 0, opponent: 1 });
  });
});

describe('zgodność ze statystykami podstawowymi', () => {
  it('sumy zgadzają się w losowych setach', () => {
    let seed = 7;
    const random = (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    for (let round = 0; round < 60; round += 1) {
      const sets = [0, 1].map((index) => {
        let set = newSet();
        for (let i = 0; i < 50; i += 1) {
          const kind = random(8);
          if (kind === 0) {
            set = opponent(set, random(2) ? 'opponent_point' : 'opponent_error');
          } else if (kind < 3) {
            set = random(2) ? serve(set, random(6) + 1) : receive(set, random(7) + 1, 'negative');
          } else {
            const action = actionTypes[random(actionTypes.length)];
            set = add(set, random(8) + 1, action.id, action.results[random(action.results.length)].id);
          }
        }
        return index && round % 3 === 0 ? { ...set, config: null } : set;
      });
      const basic = computeStats(sets);
      const stats = computeAdvancedStats([{ sets: [sets[0]] }, { sets: [sets[1]] }]);
      const lines = [...stats.players.values()];
      const attacks = allAttacks(stats.team);
      const { attack } = basic.total.results;

      expect(stats.team.results).toEqual(basic.total.results);
      expect(attacks).toEqual({
        attempts: countAction(basic.total, 'attack'),
        points: attack.point,
        lost: attack.blocked + attack.error,
      });
      expect(sum(lines.map((line) => allAttacks(line).attempts))).toBe(attacks.attempts);
      expect(sum(lines.map((line) => line.breakPoints))).toBe(stats.team.breakPoints);
      expect(stats.team.breakPoints).toBeLessThanOrEqual(basic.total.points.us);
      expect(sum(lines.map((line) => line.servesWon))).toBe(stats.team.servesWon);
      expect(sum(lines.map((line) => line.assists))).toBe(stats.team.assists);
      // Każdy punkt ze zdarzeń jest policzony dokładnie raz.
      const scores = sets.map((set) => replaySet(set).automaticScore);
      expect(
        stats.sideOut.attempts +
          stats.ownServe.attempts +
          stats.ralliesWithoutServer +
          stats.extraPoints
      ).toBe(sum(scores.map(({ us, opponent: lost }) => us + lost)));
      for (const kind of ['sideOut', 'ownServe'] as const) {
        expect(sum(stats.rotations.map((item) => item[kind].attempts))).toBe(stats[kind].attempts);
        expect(sum(stats.rotations.map((item) => item[kind].count))).toBe(stats[kind].count);
      }
      for (const side of ['us', 'opponent'] as const) {
        const points = actionTypes.map(({ id }) => actionPoints(stats.team, id)[side]);
        expect(sum(points)).toBe(basic.total.points[side]);
      }
    }
  });
});
