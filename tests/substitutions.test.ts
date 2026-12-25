// Zmiany zawodników w secie: samo liczenie (KONCEPCJA, punkt 9.11).
import { describe, expect, it } from 'vitest';
import { rallyPlaces } from '../src/domain/insertion';
import { computeStats } from '../src/domain/matchStats';
import { playersInUse } from '../src/domain/matchRoster';
import { replaySet } from '../src/domain/replay';
import { peopleInSet, rolesInSet, setRoles } from '../src/domain/roles';
import { findServeHints } from '../src/domain/serveHints';
import {
  addSubstitution,
  configureSet,
  correctRotation,
  correctScore,
  finishSet,
  planRallyRemoval,
  removeEntry,
  removeRally,
  undoLast,
} from '../src/domain/setOperations';
import { suggestedPlayer } from '../src/domain/suggestions';
import type { Place } from '../src/domain/timeline';
import type { PlayerRole } from '../src/data/roles';
import { readMatch, serializeMatch } from '../src/storage/matchFormat';
import type { MatchSet, Rotation, SetConfig } from '../src/types';
import type { Id } from '../src/utils/ids';
import textV10 from './fixtures/match-v10.json?raw';
import currentText from './fixtures/match-v11.json?raw';
import { add, config, LIBERO, matchOf, newSet, opponent, P, receive, serve } from './helpers';

// Szóstka 1–6 stoi w strefach 1–6: rozgrywa 1, atakuje 4. Na ławce 8, 9 i 10.
const FULL: Partial<SetConfig> = { libero: { playerId: LIBERO, replaces: [P(3), P(6)] } };
const SIMPLIFIED: Partial<SetConfig> = {
  gameSystem: 'simplified_5_1',
  libero: { playerId: P(6), replaces: [P(3)] },
};
const ZONES: Rotation[] = [1, 2, 3, 4, 5, 6];

const sub = (
  set: MatchSet,
  inPlace: number,
  outPlace: number,
  role: PlayerRole | null = null,
  place: Place = null
) => addSubstitution(set, place, { inId: P(inPlace), outId: P(outPlace), role });

const court = (set: MatchSet) => ZONES.map((zone) => replaySet(set).court![zone]);
const rotation = (set: MatchSet) => replaySet(set).rotation;
const server = (set: MatchSet) => suggestedPlayer('serve', set, replaySet(set));
const setter = (set: MatchSet) => suggestedPlayer('setting', set, replaySet(set));
const issues = (set: MatchSet) =>
  [...replaySet(set).contexts.values()].map(({ issue }) => issue).filter(Boolean);
const hints = (set: MatchSet) => {
  const libero = set.config?.gameSystem === 'simplified_5_1' ? set.config.libero!.playerId : null;
  return findServeHints(replaySet(set), set.config!.firstServe, libero);
};
const regain = (set: MatchSet, setterPlace = 1, attackerPlace = 5) =>
  add(add(receive(set, 5), setterPlace, 'setting', 'positive'), attackerPlace, 'attack', 'point');
const lastId = (set: MatchSet) => set.timeline.at(-1)!.id;

describe('zmiana a rotacja', () => {
  it('sama nie obraca zespołu, także w środku serii zagrywek', () => {
    let set = serve(newSet(FULL), 1, 'ace');
    set = sub(set, 8, 1, 'setter');
    expect(rotation(set)).toBe(1);
    expect(court(set)[0]).toBe(P(8));
    expect(server(set)).toBe(P(8));
    set = serve(set, 8, 'ace');
    set = serve(set, 8, 'error');
    expect(rotation(set)).toBe(1);
    expect(issues(set)).toEqual([]);
    expect(hints(set)).toEqual([]);
    // Dalej kolej idzie zwyczajnie.
    set = regain(set, 8);
    expect(server(set)).toBe(P(2));
    set = serve(set, 2);
    expect(rotation(set)).toBe(6);
  });

  it('nowy rozgrywający jest podpowiadany i zagrywa w swojej kolei bez ostrzeżeń', () => {
    let set = sub(newSet(FULL), 8, 1, 'setter');
    expect(setter(set)).toBe(P(8));
    const servers = [8, 2, 3, 4, 5, 6];
    for (const place of [...servers, ...servers]) {
      expect(server(set)).toBe(P(place));
      set = regain(serve(set, place, 'error'), 8);
    }
    expect(rotation(set)).toBe(2); // ostatnio zagrywała rotacja P2, następna będzie P1
    expect(issues(set)).toEqual([]);
    expect(hints(set)).toEqual([]);
  });

  it('podwójna zmiana to dwie zwykłe, bez akcji pomiędzy, a numer rotacji zostaje', () => {
    let set = newSet({ ...FULL, startRotation: 1 });
    for (const place of [1, 2, 3]) {
      set = regain(serve(set, place, 'error'));
    }
    set = serve(set, 4, 'error'); // P4: rozgrywający w strefie 4, atakujący w 1
    expect(rotation(set)).toBe(4);
    set = sub(sub(set, 8, 4, 'setter'), 9, 1, 'opposite');
    expect(set.timeline.slice(-2).map(({ kind }) => kind)).toEqual(['substitution', 'substitution']);
    expect(rotation(set)).toBe(4);
    expect([court(set)[0], court(set)[3]]).toEqual([P(8), P(9)]);
    expect(setter(set)).toBe(P(8));
    set = regain(set, 8);
    expect(server(set)).toBe(P(5));
    expect(issues(set)).toEqual([]);
  });

  it('powrót oddaje miejsce i kolej zagrywki, także na innym miejscu niż wcześniej', () => {
    const start = sub(newSet(FULL), 8, 1, 'setter');
    const back = sub(serve(start, 8, 'ace'), 1, 8, 'setter');
    expect(court(back)[0]).toBe(P(1));
    expect(server(back)).toBe(P(1));
    expect(rotation(serve(back, 1))).toBe(1);
    expect(setter(back)).toBe(P(1));
    // Zawodnik 1 wraca za zawodnika 2 i od tej pory ma jego kolej.
    let elsewhere = sub(serve(start, 8, 'error'), 1, 2);
    expect(court(elsewhere).slice(0, 2)).toEqual([P(8), P(1)]);
    elsewhere = regain(elsewhere, 8);
    expect(server(elsewhere)).toBe(P(1));
    expect(rotation(serve(elsewhere, 1))).toBe(6);
    expect(issues(serve(elsewhere, 1))).toEqual([]);
  });

  it('nie można wprowadzić osoby z boiska ani zdjąć kogoś spoza niego', () => {
    const set = newSet(FULL);
    expect(sub(set, 2, 1)).toBe(set);
    expect(sub(set, 7, 1)).toBe(set); // libero
    expect(sub(set, 9, 8)).toBe(set);
    expect(sub(newSet({ lineup: null }), 8, 1).timeline).toEqual([]);
    const finished = finishSet(set, { us: 25, opponent: 20 });
    expect(sub(finished, 8, 1)).toBe(finished);
    expect(addSubstitution(set, P(99), { inId: P(8), outId: P(1), role: null })).toBe(set);
  });

  it('bez ustawienia nadal można rejestrować', () => {
    const set = serve(newSet({ lineup: null }), 1, 'ace');
    expect(replaySet(set)).toMatchObject({ rotation: 1, score: { us: 1, opponent: 0 }, court: null });
  });
});

// Kto stoi w strefach 1–6 w rotacjach P1, P6, P5, P4, P3, P2, rozpisane ręcznie.
// N to nowy zawodnik (8).
const N = 8;
const ORDER: Rotation[] = [1, 6, 5, 4, 3, 2];
const EXPECTED: [string, Partial<SetConfig>, number, number[], number[][]][] = [
  ['5-1 Pełny, nowe libero', FULL, 7, [1, 2, 3, 4, 5, 6], [
    [1, 2, 3, 4, 5, N], [2, 3, 4, 5, N, 1], [3, 4, 5, 6, 1, 2],
    [4, 5, 6, 1, 2, N], [5, 6, 1, 2, N, 4], [6, 1, 2, 3, 4, 5],
  ]],
  ['5-1 Pełny, nowy środkowy z przodu', FULL, 3, [1, 2, N, 4, 5, 6], [
    [1, 2, N, 4, 5, 7], [2, N, 4, 5, 7, 1], [N, 4, 5, 6, 1, 2],
    [4, 5, 6, 1, 2, 7], [5, 6, 1, 2, 7, 4], [6, 1, 2, N, 4, 5],
  ]],
  ['5-1 Pełny, nowy środkowy, którego zastępuje libero', FULL, 6, [1, 2, 3, 4, 5, N], [
    [1, 2, 3, 4, 5, 7], [2, 3, 4, 5, 7, 1], [3, 4, 5, N, 1, 2],
    [4, 5, N, 1, 2, 7], [5, N, 1, 2, 7, 4], [N, 1, 2, 3, 4, 5],
  ]],
  ['5-1 Uproszczony, nowe libero', SIMPLIFIED, 6, [1, 2, N, 4, 5, N], [
    [1, 2, 3, 4, 5, N], [2, 3, 4, 5, N, 1], [N, 4, 5, 3, 1, 2],
    [4, 5, 3, 1, 2, N], [5, 3, 1, 2, N, 4], [N, 1, 2, 3, 4, 5],
  ]],
  ['5-1 Uproszczony, nowy środkowy', SIMPLIFIED, 3, [1, 2, 6, 4, 5, 6], [
    [1, 2, N, 4, 5, 6], [2, N, 4, 5, 6, 1], [6, 4, 5, N, 1, 2],
    [4, 5, N, 1, 2, 6], [5, N, 1, 2, 6, 4], [6, 1, 2, N, 4, 5],
  ]],
];

describe('libero i środkowy w sześciu rotacjach', () => {
  it.each(EXPECTED)('%s', (_, changes, out, servers, courts) => {
    // Zmiana na początku seta, a potem dwa pełne obroty.
    let set = sub(newSet(changes), N, out);
    for (let turn = 0; turn < 12; turn += 1) {
      expect(server(set)).toBe(P(servers[turn % 6]));
      set = serve(set, servers[turn % 6]);
      expect(rotation(set)).toBe(ORDER[turn % 6]);
      expect(court(set)).toEqual(courts[turn % 6].map(P));
      set = regain(opponent(set, 'opponent_point'));
    }
    expect(issues(set)).toEqual([]);
    expect(hints(set)).toEqual([]);
  });

  it.each(EXPECTED)('%s, zmiana w dowolnej rotacji', (_, changes, out, servers, courts) => {
    ORDER.forEach((expected, index) => {
      const base = correctRotation(newSet(changes), () => expected);
      const set = serve(sub(base, N, out), servers[index]);
      // Punkt kontrolny ustawia rotację zagrywającego, więc zagrywka jej nie zmienia.
      expect(rotation(set)).toBe(expected);
      expect(court(set)).toEqual(courts[index].map(P));
    });
  });
});

describe('dodanie wstecz, usunięcie i cofnięcie', () => {
  // Set zapisany bez zmiany: 8 zagrywa w serii po 1, więc rotacja idzie za daleko.
  function recorded() {
    let set = serve(newSet(FULL), 1, 'ace');
    set = serve(set, 8, 'ace');
    set = serve(set, 8, 'error');
    return regain(set, 8);
  }

  it('zmiana dodana wstecz naprawia rotację i podpowiedzi, a wyniku i zdarzeń nie rusza', () => {
    const before = recorded();
    expect(rotation(before)).toBe(6);
    expect(setter(before)).toBe(P(1));
    const second = replaySet(before).rallies[1].id;
    const after = sub(before, 8, 1, 'setter', second);
    expect(rotation(after)).toBe(1);
    expect(setter(after)).toBe(P(8));
    expect(server(after)).toBe(P(2));
    expect(issues(after)).toEqual([]);
    expect(replaySet(after).score).toEqual(replaySet(before).score);
    expect(replaySet(after).rallies.map(({ number }) => number)).toEqual(
      replaySet(before).rallies.map(({ number }) => number)
    );
    expect(after.timeline.filter(({ kind }) => kind === 'event')).toEqual(before.timeline);
    // Cofnięcie i usunięcie wracają do stanu sprzed zmiany.
    expect(undoLast(after)).toEqual(before);
    const removed = removeEntry(after, after.timeline[1].id);
    expect(removed.undo.at(-1)?.label).toBe('usunięcie zmiany');
    expect(replaySet(removed)).toEqual(replaySet(before));
    expect(undoLast(removed)).toEqual(after);
  });

  it('ręczna korekta rotacji zostaje ważna po zmianie dodanej wstecz i po jej usunięciu', () => {
    let set = regain(serve(newSet(FULL), 1, 'ace'));
    set = correctRotation(set, () => 3); // zapamiętuje zagrywającego 1
    const [first] = replaySet(set).rallies;
    const changed = sub(set, 8, 1, 'setter', replaySet(set).rallies[1].id);
    expect(first.number).toBe(1);
    expect(rotation(changed)).toBe(3);
    expect(rotation(serve(changed, 8))).toBe(3); // to samo miejsce, więc bez rotacji
    expect(rotation(serve(changed, 2))).toBe(2);
    // Korekta zrobiona już po zmianie, a potem zmiana usunięta.
    let late = sub(serve(newSet(FULL), 1, 'ace'), 8, 1);
    late = correctRotation(late, () => 3);
    const removed = removeEntry(late, late.timeline[1].id);
    expect(rotation(serve(removed, 1))).toBe(3);
    // Korekta pamięta zagrywającego, którego zagrywkę potem usunięto.
    const forgotten = removeEntry(set, set.timeline[0].id);
    const mapped = sub(forgotten, 8, 1, null, replaySet(forgotten).rallies[0].id);
    expect(rotation(serve(mapped, 8))).toBe(3);
  });

  it('korekta rotacji zrobiona po zmianie poprawia też ostatnie zdarzenie, w jego składzie', () => {
    const set = correctRotation(sub(serve(newSet(FULL), 1, 'ace'), 8, 1), () => 1);
    const context = replaySet(set).contexts.get(set.timeline[0].id)!;
    expect(context).toMatchObject({ rotation: 1, isRotationManual: true, issue: null });
    expect(context.court![1]).toBe(P(1));
    expect(court(set)[0]).toBe(P(8));
  });

  it('następna zmiana traci podstawę: zostaje w historii, ale nie działa', () => {
    const chain = sub(sub(newSet(FULL), 8, 1), 9, 8);
    const [first, second] = chain.timeline;
    const broken = removeEntry(chain, first.id);
    const replay = replaySet(broken);
    expect(broken.timeline).toEqual([second]);
    expect([...replay.substitutionProblems]).toEqual([[second.id, 'out_not_in_lineup']]);
    expect(court(broken)[0]).toBe(P(1));
    expect(undoLast(broken)).toEqual(chain);
    // To samo po zmianie konfiguracji i przy dwukrotnym wejściu tej samej osoby.
    const bench = config({ ...FULL, lineup: { ...config().lineup!, 1: P(8) } });
    expect(replaySet(configureSet(sub(newSet(FULL), 8, 1), bench)).substitutionProblems.size).toBe(1);
    const twice = sub(newSet(FULL), 8, 1);
    const earlier = sub(twice, 8, 2, null, twice.timeline[0].id);
    expect([...replaySet(earlier).substitutionProblems.values()]).toEqual(['in_already_in_lineup']);
  });

  it('usunięcie akcji zostawia zmianę po niej', () => {
    const set = sub(serve(newSet(FULL), 1, 'ace'), 8, 1);
    const [rally] = replaySet(set).rallies;
    expect(planRallyRemoval(set, rally.id)).toMatchObject({ correctionCount: 0 });
    expect(removeRally(set, rally.id).timeline.map(({ kind }) => kind)).toEqual(['substitution']);
  });

  it('zdarzenie dodawane na końcu akcji trafia przed zmianę', () => {
    const set = serve(sub(serve(newSet(FULL), 1, 'ace'), 8, 1), 8);
    const { rallies } = replaySet(set);
    expect(rallyPlaces(rallies, 0)).toEqual([set.timeline[1].id]);
    expect(rallyPlaces(rallies, 1)).toEqual([null]);
  });
});

describe('role, skład i zapis', () => {
  it('zmiennik ma rolę od razu, a ręczny wybór jest ważniejszy', () => {
    const set = receive(sub(newSet(FULL), 8, 1, 'setter'), 8);
    expect(rolesInSet(set)).toMatchObject({ [P(1)]: 'setter', [P(8)]: 'setter' });
    expect(setRoles(set, { [P(8)]: 'setter' }).roles).toEqual({});
    expect(rolesInSet(setRoles(set, { [P(8)]: 'middle' }))[P(8)]).toBe('middle');
    expect(computeStats([set]).roles.get('setter')!.people.has(P(8))).toBe(true);
    // Zmiennik bez zdarzeń też jest na liście przy zakończeniu seta.
    expect(peopleInSet(sub(newSet(FULL), 9, 2)).others).toEqual([{ id: P(9), eventCount: 0 }]);
  });

  it('zawodników ze zmian nie można usunąć ze składu', () => {
    const match = matchOf([sub(newSet(FULL), 9, 2)], [1, 2, 3, 4, 5, 6, 7, 9]);
    expect(playersInUse(match).has(P(9))).toBe(true);
  });

  it('zmiana przechodzi przez zapis, a mecz z wersji 10 się nie zmienia', () => {
    const match = matchOf([sub(serve(newSet(FULL), 1), 8, 1, 'setter')], [1, 2, 3, 4, 5, 6, 7, 8]);
    const text = serializeMatch(match);
    expect(readMatch(text)).toMatchObject({ skipped: 0, match });
    expect(readMatch(text.replace(/"role":"setter"/, '"role":"inna"'))).toMatchObject({ skipped: 1 });
    const old = readMatch(textV10);
    expect(old).toMatchObject({ kind: 'match', skipped: 0, version: 10 });
    expect(old.kind === 'match' && serializeMatch(old.match)).toBe(currentText.trim());
  });
});

describe('losowe sety', () => {
  // Niezależny wzór: set ze zmianami musi liczyć się tak samo jak set bez zmian,
  // w którym każdy zmiennik nazywa się tak, jak osoba, której miejsce zajmuje.
  it.each([
    ['5-1 Pełny', FULL],
    ['5-1 Uproszczony', SIMPLIFIED],
  ])('%s: miejsca, rotacje, wynik i podpowiedzi zgadzają się ze wzorem', (_, changes) => {
    let seed = 11;
    const random = (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    let applied = 0;

    for (let round = 0; round < 150; round += 1) {
      const base = newSet({ ...changes, firstServe: random(2) ? 'us' : 'opponent' });
      let real = base;
      let model = base;
      const places = changes === FULL ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6];
      const now = new Map(places.map((place) => [place, place])); // miejsce → kto gra
      const steps: MatchSet[] = [];

      for (let i = 0; i < 40; i += 1) {
        const kind = random(12);
        const place = places[random(places.length)];
        const who = now.get(place)!;
        if (kind < 2) {
          const bench = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter(
            (item) => ![...now.values()].includes(item) && (item !== 7 || changes === FULL)
          );
          real = sub(real, bench[random(bench.length)], who);
          const entry = real.timeline.at(-1)!;
          now.set(place, Number([...Array(11).keys()].find((n) => n && entry.kind === 'substitution' && P(n) === entry.inId)));
          applied += 1;
        } else if (kind === 2) {
          const to = ORDER[random(6)];
          real = correctRotation(real, () => to);
          model = correctRotation(model, () => to);
        } else if (kind === 3) {
          real = correctScore(real, 'us', 1);
          model = correctScore(model, 'us', 1);
        } else if (kind === 4) {
          real = opponent(real, 'opponent_point');
          model = opponent(model, 'opponent_point');
        } else {
          const [action, result] = [
            ['serve', 'ace'], ['serve', 'error'], ['reception', 'positive'],
            ['attack', 'point'], ['attack', 'defended'], ['setting', 'positive'],
          ][random(6)] as ['serve', string];
          // Zwykle zagrywa osoba podpowiedziana, żeby powstawały prawdziwe serie.
          const suggested = action === 'serve' && random(4) ? server(real) : null;
          const chosen = suggested
            ? places.find((item) => P(now.get(item)!) === suggested)!
            : place;
          real = add(real, now.get(chosen)!, action, result);
          model = add(model, chosen, action, result);
        }
        steps.push(real);

        const [a, b] = [replaySet(real), replaySet(model)];
        const rename = (id: Id | null) =>
          id && P(now.get(places.find((item) => P(item) === id)!)!);
        expect(a.substitutionProblems.size).toBe(0);
        expect([a.rotation, a.score]).toEqual([b.rotation, b.score]);
        expect(a.lastServerNow).toBe(rename(b.lastServerId));
        expect(ZONES.map((zone) => a.court![zone])).toEqual(
          ZONES.map((zone) => rename(b.court![zone]))
        );
        expect(server(real)).toBe(rename(server(model)));
      }

      const [a, b] = [replaySet(real), replaySet(model)];
      const facts = (replay: typeof a) =>
        [...replay.contexts.values()].map(
          ({ rallyNumber, rotation: at, isRotationManual, servingTeam, point, attackType, scoreAfter, issue }) =>
            [rallyNumber, at, isRotationManual, servingTeam, point, attackType, scoreAfter, issue]
        );
      expect(facts(a)).toEqual(facts(b));
      expect(hints(real).map(({ kind }) => kind)).toEqual(hints(model).map(({ kind }) => kind));

      // Cofanie krok po kroku wraca przez te same stany.
      for (const step of steps.toReversed().slice(1, 12)) {
        real = undoLast(real);
        expect(replaySet(real)).toEqual(replaySet(step));
      }
    }
    expect(applied).toBeGreaterThan(500);
  });

  it('dodanie i usunięcie zmiany w dowolnym miejscu nie rusza wyniku ani zdarzeń', () => {
    let seed = 5;
    const random = (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    for (let round = 0; round < 80; round += 1) {
      let set = newSet(round % 2 ? FULL : SIMPLIFIED);
      for (let i = 0; i < 20; i += 1) {
        set = random(2)
          ? serve(set, random(8) + 1, random(2) ? 'ace' : 'error')
          : regain(set, random(8) + 1);
      }
      const before = replaySet(set);
      const place = before.rallies[random(before.rallies.length)].id;
      const changed = sub(set, 9, random(6) + 1, 'receiver', place);
      expect(changed).not.toBe(set);
      const after = replaySet(changed);
      expect(after.score).toEqual(before.score);
      expect(changed.timeline.filter(({ kind }) => kind === 'event')).toEqual(set.timeline);
      // Wcześniejsze akcje się nie zmieniają.
      const index = set.timeline.findIndex(({ id }) => id === place);
      for (const { id } of set.timeline.slice(0, index)) {
        expect(after.contexts.get(id)).toEqual(before.contexts.get(id));
      }
      expect(undoLast(changed)).toEqual(set);
      const added = changed.timeline.find(({ kind }) => kind === 'substitution')!;
      expect(replaySet(removeEntry(changed, added.id))).toEqual(before);
      expect(lastId(changed)).toBe(lastId(set));
    }
  });
});
