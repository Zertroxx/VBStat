// @vitest-environment jsdom
// Systemy gry: 5-1 Pełny i 5-1 Uproszczony (KONCEPCJA, punkt 9.9).
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actionTypes } from '../src/data/mockData';
import { findConfigProblem, liberoZones, positionsInRotation } from '../src/domain/lineup';
import { computeStats } from '../src/domain/matchStats';
import { replaySet } from '../src/domain/replay';
import { findServeHints } from '../src/domain/serveHints';
import { addSet, configureSet, correctRotation, correctScore, finishSet, undoLast } from '../src/domain/setOperations';
import { readMatch, serializeMatch } from '../src/storage/matchFormat';
import { loadMatch, saveMatch, STORAGE_KEY } from '../src/storage/matchStorage';
import type { MatchSet, Rotation, SetConfig, TeamSide } from '../src/types';
import textV8 from './fixtures/match-v8.json?raw';
import currentText from './fixtures/match-v14.json?raw';
import { add, config, contexts, LIBERO, matchOf, newMatch, newSet, opponent, P, receive, renderMatch, serve } from './helpers';

// Szóstka z helpers.ts stoi w strefach 1–6. Rozgrywający 1, atakujący 4.
const SIMPLIFIED: Partial<SetConfig> = {
  gameSystem: 'simplified_5_1',
  libero: { playerId: P(6), replaces: [P(3)] },
};
const FULL: Partial<SetConfig> = { libero: { playerId: LIBERO, replaces: [P(3), P(6)] } };

// Kto stoi w strefach 1–6 w kolejnych rotacjach, rozpisane ręcznie.
const ORDER: Rotation[] = [1, 6, 5, 4, 3, 2];
const COURTS = {
  simplified: [
    [1, 2, 3, 4, 5, 6],
    [2, 3, 4, 5, 6, 1],
    [6, 4, 5, 3, 1, 2], // zamiana: zagrywa libero 6, środkowy 3 idzie do P4
    [4, 5, 3, 1, 2, 6],
    [5, 3, 1, 2, 6, 4],
    [6, 1, 2, 3, 4, 5], // druga zamiana
  ],
  fullServing: [
    [1, 2, 3, 4, 5, 7],
    [2, 3, 4, 5, 7, 1],
    [3, 4, 5, 6, 1, 2], // środkowy zagrywa, więc libero schodzi
    [4, 5, 6, 1, 2, 7],
    [5, 6, 1, 2, 7, 4],
    [6, 1, 2, 3, 4, 5],
  ],
  fullReceiving: [
    [1, 2, 3, 4, 5, 7],
    [2, 3, 4, 5, 7, 1],
    [7, 4, 5, 6, 1, 2],
    [4, 5, 6, 1, 2, 7],
    [5, 6, 1, 2, 7, 4],
    [7, 1, 2, 3, 4, 5],
  ],
};

function courts(changes: Partial<SetConfig>, servingTeam: TeamSide) {
  return ORDER.map((rotation) => {
    const { court } = positionsInRotation(config(changes), rotation, servingTeam)!;
    return ([1, 2, 3, 4, 5, 6] as Rotation[]).map((zone) => court[zone]);
  });
}

const players = (rows: number[][]) => rows.map((row) => row.map(P));

// Każdy zagrywa raz i traci zagrywkę, a potem ją odzyskujemy.
function fullTurn(changes: Partial<SetConfig>, servers: number[]): MatchSet {
  return servers.reduce(
    (set, server) => add(receive(serve(set, server, 'error'), 5), 4, 'attack', 'point'),
    newSet(changes)
  );
}

function serveContexts(set: MatchSet) {
  const replay = replaySet(set);
  return set.timeline.flatMap((entry) =>
    entry.kind === 'event' && entry.actionId === 'serve' ? [replay.contexts.get(entry.id)!] : []
  );
}

describe('strefy w sześciu rotacjach', () => {
  it('5-1 Uproszczony: środkowy zawsze z przodu, libero zawsze z tyłu', () => {
    expect(courts(SIMPLIFIED, 'us')).toEqual(players(COURTS.simplified));
    expect(courts(SIMPLIFIED, 'opponent')).toEqual(players(COURTS.simplified));
  });

  it('5-1 Pełny działa jak dotąd', () => {
    expect(courts(FULL, 'us')).toEqual(players(COURTS.fullServing));
    expect(courts(FULL, 'opponent')).toEqual(players(COURTS.fullReceiving));
  });

  it('każdy start w systemie uproszczonym zachowuje zasadę i komplet szóstki', () => {
    for (const startRotation of ORDER) {
      for (const zone of liberoZones(startRotation)) {
        const base = config({ gameSystem: 'simplified_5_1', startRotation });
        const opposite = (zone > 3 ? zone - 3 : zone + 3) as Rotation;
        const middleId = base.lineup![opposite];
        const liberoId = base.lineup![zone];
        const setup = { ...base, libero: { playerId: liberoId, replaces: [middleId] } };
        expect(findConfigProblem(setup)).toBeNull();
        for (const rotation of ORDER) {
          const { court } = positionsInRotation(setup, rotation, 'us')!;
          expect([court[1], court[5], court[6]]).toContain(liberoId);
          expect([court[2], court[3], court[4]]).toContain(middleId);
          expect(new Set(Object.values(court)).size).toBe(6);
          // Numer rotacji to nadal strefa rozgrywającego.
          expect(court[rotation]).toBe(base.lineup![startRotation]);
        }
      }
    }
  });
});

describe('zagrywający i ostrzeżenia', () => {
  it.each([
    ['5-1 Uproszczony', SIMPLIFIED, [1, 2, 6, 4, 5, 6]],
    ['5-1 Pełny', FULL, [1, 2, 3, 4, 5, 6]],
  ])('%s: właściwi zagrywający przez dwa obroty bez ostrzeżeń', (_, changes, servers) => {
    const set = fullTurn(changes, [...servers, ...servers]);
    const served = serveContexts(set);
    expect(served.map(({ rotation }) => rotation)).toEqual([...ORDER, ...ORDER]);
    expect(served.map(({ court }) => court![1])).toEqual([...servers, ...servers].map(P));
    expect(served.every(({ issue }) => issue === null)).toBe(true);
    const libero = changes === SIMPLIFIED ? P(6) : null;
    expect(findServeHints(replaySet(set), 'us', libero)).toEqual([]);
  });

  it.each([
    ['5-1 Uproszczony', SIMPLIFIED, 6],
    ['5-1 Pełny', FULL, 6],
  ])('%s: niewłaściwy zagrywający dostaje ostrzeżenie w każdej rotacji', (_, changes, places) => {
    for (const rotation of ORDER) {
      const { court } = positionsInRotation(config(changes), rotation, 'us')!;
      for (let place = 1; place <= places; place += 1) {
        // Korekta przy zagrywce ustawia rotację, którą sprawdzamy.
        const set = correctRotation(serve(newSet(changes), place), () => rotation);
        const [context] = contexts(set);
        expect(context.rotation).toBe(rotation);
        expect(context.issue).toBe(court[1] === P(place) ? null : 'server_not_in_zone_1');
      }
    }
  });

  it('uproszczony: cała szóstka zawsze na boisku, a osoba spoza niej z ostrzeżeniem', () => {
    for (const rotation of ORDER) {
      for (let place = 1; place <= 7; place += 1) {
        const set = correctRotation(receive(newSet(SIMPLIFIED), place), () => rotation);
        expect(contexts(set)[0].issue).toBe(place === 7 ? 'player_off_court' : null);
      }
    }
  });

  it('libero może wrócić na zagrywkę po trzech rotacjach, gdy brakuje zapisanych zagrywek', () => {
    const regain = (set: MatchSet) => add(receive(set, 5), 4, 'attack', 'point');
    const loseServe = (set: MatchSet) => opponent(set, 'opponent_point');
    let set = regain(serve(newSet(SIMPLIFIED), 6, 'error'));
    set = regain(loseServe(regain(loseServe(set))));
    set = serve(set, 6);
    const replay = replaySet(set);
    expect(findServeHints(replay, 'us', P(6))).toEqual([]);
    expect(findServeHints(replay, 'us').map(({ kind }) => kind)).toEqual(['server_repeated']);
    // Po jednej rotacji ten sam libero to nadal pomyłka.
    const early = serve(regain(serve(newSet(SIMPLIFIED), 6, 'error')), 6);
    expect(findServeHints(replaySet(early), 'us', P(6))).toHaveLength(1);
  });
});

describe('zmiana systemu w secie', () => {
  it('przelicza tylko strefy i ostrzeżenia', () => {
    let seed = 7;
    const random = (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    for (let round = 0; round < 40; round += 1) {
      let set = newSet(FULL);
      for (let i = 0; i < 50; i += 1) {
        const kind = random(10);
        if (kind === 0) {
          set = opponent(set, random(2) ? 'opponent_point' : 'opponent_error');
        } else if (kind === 1) {
          set = correctScore(set, random(2) ? 'us' : 'opponent', 1);
        } else if (kind === 2) {
          set = correctRotation(set, () => ORDER[random(6)]);
        } else {
          const action = actionTypes[random(actionTypes.length)];
          set = add(set, random(7) + 1, action.id, action.results[random(action.results.length)].id);
        }
      }
      const changed = configureSet(set, config(SIMPLIFIED));
      expect(changed.config!.gameSystem).toBe('simplified_5_1');
      expect(changed.timeline).toBe(set.timeline);
      const [before, after] = [replaySet(set), replaySet(changed)];
      expect(after.score).toEqual(before.score);
      expect(after.rotation).toBe(before.rotation);
      expect(after.rotationChanges).toEqual(before.rotationChanges);
      const kept = (replay: typeof before) =>
        [...replay.contexts].map(([id, context]) => {
          const { lineup: _lineup, court: _court, issue: _issue, ...rest } = context;
          return [id, rest];
        });
      expect(kept(after)).toEqual(kept(before));
      // Role wynikają z systemu, więc mogą się zmienić; liczby zawodników nie.
      const { roles: _after, ...changedStats } = computeStats([changed]);
      const { roles: _before, ...stats } = computeStats([set]);
      expect(changedStats).toEqual(stats);
      expect(undoLast(changed)).toEqual(set);
    }
  });
});

describe('sprawdzanie konfiguracji', () => {
  const problem = (changes: Partial<SetConfig>) => findConfigProblem(config({ ...SIMPLIFIED, ...changes }));

  it('libero jest w szóstce, z tyłu i naprzeciwko środkowego', () => {
    expect(problem({})).toBeNull();
    expect(problem({ libero: { playerId: P(5), replaces: [P(2)] } })).toBeNull();
    expect(problem({ libero: null })).toBe('Wskaż, kto jest libero.');
    expect(problem({ libero: { playerId: P(7), replaces: [P(3)] } })).not.toBeNull(); // spoza szóstki
    expect(problem({ libero: { playerId: P(3), replaces: [P(6)] } })).not.toBeNull(); // z przodu
    expect(problem({ libero: { playerId: P(1), replaces: [P(4)] } })).not.toBeNull(); // rozgrywający
    expect(problem({ libero: { playerId: P(6), replaces: [P(2)] } })).not.toBeNull();
    expect(problem({ libero: { playerId: P(6), replaces: [P(3), P(4)] } })).not.toBeNull();
    // Bez ustawienia system można zapisać, a rejestrowanie działa jak dotąd.
    expect(problem({ lineup: null, libero: null })).toBeNull();
    expect(findConfigProblem(config({ libero: { playerId: P(7), replaces: [P(3)] } }))).not.toBeNull();
  });
});

describe('zapis', () => {
  it('mecz z wersji 8 dostaje system pełny, a reszta zostaje bez zmian', () => {
    const result = readMatch(textV8);
    expect(result).toMatchObject({ kind: 'match', skipped: 0, version: 8 });
    expect(result.kind === 'match' && serializeMatch(result.match)).toBe(currentText.trim());
    const [old] = [JSON.parse(textV8)];
    const match = result.kind === 'match' ? result.match : null;
    expect(match!.sets.map(({ timeline }) => timeline)).toEqual(
      old.match.sets.map(({ timeline }: MatchSet) => timeline)
    );
  });

  it('brak systemu w wersji 9 nie kasuje konfiguracji ani cofania', () => {
    const result = readMatch(textV8.replace('"formatVersion":8', '"formatVersion":9'));
    expect(result).toMatchObject({ kind: 'match', skipped: 0 });
    expect(result.kind === 'match' && serializeMatch(result.match)).toBe(currentText.trim());
  });

  it('system seta przechodzi przez zapis, a nieznany jest zgłaszany', () => {
    const match = { ...matchOf([newSet(SIMPLIFIED)], [1, 2, 3, 4, 5, 6]), gameSystem: 'simplified_5_1' as const };
    const text = serializeMatch(match);
    expect(readMatch(text)).toMatchObject({ skipped: 0, match });
    const broken = readMatch(text.replaceAll('simplified_5_1', 'inny'));
    expect(broken).toMatchObject({ skipped: 2, match: { gameSystem: 'full_5_1' } });
  });
});

describe('ekran', () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const saved = () => loadMatch().match!;
  const isPressed = (name: string) =>
    screen.getByRole('button', { name }).getAttribute('aria-pressed') === 'true';

  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function fillLineup() {
    for (let zone = 1; zone <= 6; zone += 1) {
      fireEvent.change(screen.getByLabelText(`Zawodnik w strefie P${zone}`), {
        target: { value: P(zone) },
      });
    }
  }

  it('system z danych meczu podstawia się w secie, a zapisuje się w secie', () => {
    saveMatch(newMatch([1, 2, 3, 4, 5, 6, 7]));
    renderMatch();
    expect(isPressed('5-1 Pełny')).toBe(true);
    click('Dane meczu');
    click('5-1 Uproszczony');
    click('Zapisz dane');
    click('Wróć do rejestrowania');
    expect(saved().gameSystem).toBe('simplified_5_1');
    expect(isPressed('5-1 Uproszczony')).toBe(true);

    click('P1');
    click('Nasza zagrywka');
    fillLineup();
    expect(screen.getByText('Wskaż, kto jest libero.')).toBeTruthy();
    const choice = screen.getByRole('group', { name: 'Kto jest libero?' });
    // Tylna linia bez rozgrywającego.
    expect(within(choice).getAllByRole('button').map((item) => item.textContent?.slice(0, 2))).toEqual(['P5', 'P6']);
    fireEvent.click(within(choice).getByRole('button', { name: /^P6/ }));
    click('Zapisz konfigurację');
    expect(saved().sets[0].config).toEqual(config(SIMPLIFIED));

    // Późniejsza zmiana w meczu nie rusza skonfigurowanego seta.
    click('Dane meczu');
    click('5-1 Pełny');
    click('Zapisz dane');
    expect(saved().gameSystem).toBe('full_5_1');
    expect(saved().sets[0].config).toEqual(config(SIMPLIFIED));
  });

  it('w secie można wybrać inny system niż w meczu', () => {
    saveMatch(newMatch([1, 2, 3, 4, 5, 6, 7]));
    renderMatch();
    click('5-1 Uproszczony');
    expect(screen.getByText(/Inny niż w danych meczu/)).toBeTruthy();
    click('P1');
    click('Przyjęcie');
    click('Zapisz konfigurację');
    expect(saved().gameSystem).toBe('full_5_1');
    expect(saved().sets[0].config).toEqual(config({ gameSystem: 'simplified_5_1', firstServe: 'opponent', lineup: null }));
  });

  it('kolejny set bierze system z meczu, a przepisanie bierze go z wybranego seta', () => {
    const first = finishSet(newSet(SIMPLIFIED), { us: 25, opponent: 20 });
    saveMatch(addSet(matchOf([first], [1, 2, 3, 4, 5, 6, 7])));
    renderMatch();
    expect(isPressed('5-1 Pełny')).toBe(true);
    click('Set 1 · P1');
    expect(isPressed('5-1 Uproszczony')).toBe(true);
    click('Nasza zagrywka');
    click('Zapisz konfigurację');
    expect(saved().sets[1].config).toEqual(first.config);
  });

  it('można wybrać, z którego wcześniejszego seta przepisać', () => {
    const first = finishSet(newSet(SIMPLIFIED), { us: 25, opponent: 20 });
    const second = finishSet(newSet({ ...FULL, startRotation: 4, lineup: null, libero: null }), { us: 20, opponent: 25 });
    const two = addSet(matchOf([first], [1, 2, 3, 4, 5, 6, 7]));
    saveMatch(addSet({ ...two, sets: [first, { ...two.sets[1], ...second, id: two.sets[1].id, number: 2 }] }));
    renderMatch();
    const copy = () => screen.getByRole('group', { name: 'Przepisz system, rotację i ustawienie z:' });
    expect(within(copy()).getAllByRole('button').map((item) => item.textContent)).toEqual(['Set 1 · P1', 'Set 2 · P4']);

    click('Set 2 · P4');
    expect(isPressed('P4')).toBe(true);
    click('Set 1 · P1');
    expect(isPressed('P1')).toBe(true);
    expect(isPressed('5-1 Uproszczony')).toBe(true);
    click('Nasza zagrywka');
    click('Zapisz konfigurację');
    expect(saved().sets[2].config).toEqual(first.config);
  });

  it('zmiana systemu istniejącego seta usuwa ostrzeżenie, a historii nie zmienia', () => {
    const played = [1, 2, 6].reduce(
      (set, server) => add(receive(serve(set, server, 'error'), 5), 4, 'attack', 'point'),
      newSet()
    );
    saveMatch(matchOf([played], [1, 2, 3, 4, 5, 6, 7]));
    renderMatch();
    const warnings = () => serveContexts(saved().sets[0]).filter(({ issue }) => issue).length;
    expect(warnings()).toBe(1);
    click('Konfiguracja seta');
    click('5-1 Uproszczony');
    fireEvent.click(within(screen.getByRole('group', { name: 'Kto jest libero?' })).getByRole('button', { name: /^P6/ }));
    click('Zapisz konfigurację');
    expect(warnings()).toBe(0);
    expect(saved().sets[0].timeline).toEqual(played.timeline);
    expect(localStorage.getItem(STORAGE_KEY)).toContain('"gameSystem":"simplified_5_1"');
  });

  it('nowy mecz zapisuje wybrany system', () => {
    saveMatch(newMatch([1, 2, 3]));
    renderMatch();
    click('Dane meczu');
    click('Nowy mecz');
    click('5-1 Uproszczony');
    const form = within(screen.getByRole('region', { name: 'Mecz' }));
    fireEvent.change(form.getByLabelText('Data meczu'), { target: { value: '2026-12-25' } });
    click(/^Rozpocznij mecz/);
    expect(saved().gameSystem).toBe('simplified_5_1');
    expect(isPressed('5-1 Uproszczony')).toBe(true);
  });
});
