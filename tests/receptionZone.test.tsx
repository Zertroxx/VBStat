// @vitest-environment jsdom
// Strefa przyjęcia (KONCEPCJA, punkt 11.1; docs/ZADANIA.md, etap 12, krok 8).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/app/App';
import { computeAdvancedStats } from '../src/domain/advancedStats';
import { filmSets, findEvents } from '../src/domain/filmFilter';
import { positionsInRotation } from '../src/domain/lineup';
import { automaticReceptionZone, receptionLine } from '../src/domain/receptionZone';
import { countReceptions } from '../src/domain/receptions';
import { automaticRoles } from '../src/domain/roles';
import { ROTATIONS } from '../src/domain/rotation';
import {
  configureSet,
  previewReceptionZone,
  updateEvent,
} from '../src/domain/setOperations';
import { allReceptions, errorShare, perfectShare, positiveShare } from '../src/domain/statFormulas';
import { readMatch, serializeMatch } from '../src/storage/matchFormat';
import { loadMatch, saveMatch } from '../src/storage/matchStorage';
import type { GameEvent, Lineup, MatchSet, Rotation, SetConfig } from '../src/types';
import type { Id } from '../src/utils/ids';
import { choiceFilter } from '../src/utils/statView';
import { installFakeYouTube, playerReady } from './fakeYouTube';
import textV12 from './fixtures/match-v12.json?raw';
import currentText from './fixtures/match-v15.json?raw';
import { add, config, events, LIBERO, matchOf, newSet, P, receive, renderMatch, serve } from './helpers';

// Rozgrywający 1, atakujący 4, przyjmujący 2 i 5, środkowi 3 i 6, libero 7.
const FULL: Partial<SetConfig> = {
  firstServe: 'opponent',
  libero: { playerId: LIBERO, replaces: [P(3), P(6)] },
};
const PLACES = [1, 2, 3, 4, 5, 6, 7];
const placeOf = (id: Id) => PLACES.find((place) => P(place) === id)!;

function lineIn(setConfig: SetConfig, rotation: Rotation) {
  const { court } = positionsInRotation(setConfig, rotation, 'opponent')!;
  const context = { court, servingTeam: 'opponent' as const };
  return { court, line: receptionLine(context, automaticRoles(setConfig), setConfig) };
}
const zonesOf = (set: MatchSet) =>
  computeAdvancedStats([{ sets: [set] }]).team.receptionList.map(({ zone }) => zone);

describe('strefa automatyczna', () => {
  // Kto przyjmuje w strefach 5, 6 i 1.
  const table: [Rotation, number[]][] = [
    [1, [5, 7, 2]],
    [6, [5, 7, 2]],
    [5, [5, 2, 7]],
    [4, [5, 2, 7]],
    [3, [2, 7, 5]],
    [2, [2, 5, 7]],
  ];
  it.each(table)('rotacja P%i', (rotation, expected) => {
    expect(lineIn(config(FULL), rotation).line?.map(placeOf)).toEqual(expected);
    // Strona atakującego zmienia tylko P1.
    const runs = lineIn(config({ ...FULL, oppositeRunsRight: true }), rotation).line;
    expect(runs?.map(placeOf)).toEqual(rotation === 1 ? [2, 5, 7] : expected);
  });

  // Obie kolejności na boisku i oba systemy: przyjmują zawsze przyjmujący i libero,
  // a dwaj z tylnej linii zachowują kolejność 5, 6, 1 z ustawienia.
  const orders = { przyjmujący: [1, 2, 3, 4, 5, 6], środkowy: [1, 3, 2, 4, 6, 5] };
  for (const [next, order] of Object.entries(orders)) {
    for (const gameSystem of ['full_5_1', 'simplified_5_1'] as const) {
      it(`zgodna z zasadami ustawienia: za rozgrywającym ${next}, ${gameSystem}`, () => {
        for (const startRotation of ROTATIONS) {
          for (const oppositeRunsRight of [false, true]) {
            const lineup = Object.fromEntries(
              order.map((place, index) => [((startRotation - 1 + index) % 6) + 1, P(place)])
            ) as Lineup;
            let libero = { playerId: LIBERO, replaces: [P(3), P(6)] };
            if (gameSystem === 'simplified_5_1') {
              const zone = ([1, 5, 6] as const).find((item) => [P(3), P(6)].includes(lineup[item]))!;
              const middle = lineup[zone] === P(3) ? P(6) : P(3);
              lineup[zone] = LIBERO;
              libero = { playerId: LIBERO, replaces: [middle] };
            }
            const setConfig = config({ gameSystem, startRotation, lineup, libero, oppositeRunsRight });
            for (const rotation of ROTATIONS) {
              const { court, line } = lineIn(setConfig, rotation);
              expect(line?.map(placeOf).toSorted()).toEqual([2, 5, 7]);
              const zoneIn = (id: Id) => ROTATIONS.find((zone) => court[zone] === id)!;
              const back = line!.map(zoneIn).filter((zone) => [5, 6, 1].includes(zone));
              expect(back).toEqual([5, 6, 1].filter((zone) => back.includes(zone as Rotation)));
              const front = line!.findIndex((id) => [4, 3, 2].includes(zoneIn(id)));
              expect(front).toBe(rotation === 1 && !oppositeRunsRight ? 2 : 0);
            }
          }
        }
      });
    }
  }

  it('bez libero zamiast niego przyjmuje środkowy z tyłu', () => {
    const setConfig = config({ firstServe: 'opponent' });
    const { court } = positionsInRotation(setConfig, 1, 'opponent')!;
    const roles = automaticRoles(config(FULL));
    const line = receptionLine({ court, servingTeam: 'opponent' }, roles, setConfig);
    expect(line?.map(placeOf)).toEqual([5, 6, 2]);
  });

  it('nieznana bez ustawienia, bez ról, spoza trójki i przy naszej zagrywce', () => {
    expect(zonesOf(receive(newSet({ lineup: null, firstServe: 'opponent' })))).toEqual([null]);
    expect(zonesOf(receive(newSet({ firstServe: 'opponent' })))).toEqual([null]);
    const set = newSet(FULL);
    expect([1, 3, 4, 6].map((place) => zonesOf(receive(set, place))[0])).toEqual([null, null, null, null]);
    const setConfig = config(FULL);
    const { court } = positionsInRotation(setConfig, 1, 'us')!;
    expect(
      automaticReceptionZone(P(5), { court, servingTeam: 'us' }, automaticRoles(setConfig), setConfig)
    ).toBeNull();
  });
});

describe('strefa ręczna', () => {
  const received = receive(newSet(FULL));
  const { id } = events(received)[0];
  const data = { playerId: P(5), actionId: 'reception', resultId: 'positive', attackTypeId: null } as const;

  it('nie zależy od przeliczeń, a zapis bez niej przywraca automatyczną', () => {
    const manual = updateEvent(received, id, { ...data, receptionZone: 3 });
    expect(zonesOf(manual)).toEqual([3]);
    expect(zonesOf(configureSet(manual, { ...manual.config!, oppositeRunsRight: true }))).toEqual([3]);
    expect(previewReceptionZone(manual, id, P(5))).toBe(5);
    const back = updateEvent(manual, id, data);
    expect(zonesOf(back)).toEqual([5]);
    expect(events(back)[0]).not.toHaveProperty('receptionZone');
  });

  it('podpowiedź przed zapisem jest taka sama jak po zapisie', () => {
    const set = newSet(FULL);
    const hints = PLACES.map((place) => previewReceptionZone(set, null, P(place)));
    expect(hints).toEqual([null, 1, null, null, 5, null, 6]);
    expect(PLACES.map((place) => zonesOf(receive(set, place))[0])).toEqual(hints);
    expect(events(set)).toHaveLength(0);
  });

  it('przechodzi przez zapis, a błędna jest zgłaszana', () => {
    const match = matchOf([updateEvent(received, id, { ...data, receptionZone: 3 })], PLACES);
    const text = serializeMatch(match);
    expect(readMatch(text)).toMatchObject({ kind: 'match', skipped: 0, match });
    const broken = readMatch(text.replaceAll('"receptionZone":3', '"receptionZone":9'));
    expect(broken.kind === 'match' && broken.skipped).toBeGreaterThan(0);
  });

  it('mecz z wersji 12 czyta się bez zmian', () => {
    const result = readMatch(textV12);
    expect(result).toMatchObject({ kind: 'match', skipped: 0, version: 12 });
    expect(result.kind === 'match' && serializeMatch(result.match)).toBe(currentText.trim());
  });
});

// P1: 5 w strefie 5 (dobre, złe), 7 w 6, 2 w 1 (błąd). P6: 5 w strefie 5. Do tego
// środkowy w nieznanej i skrót osoby 2 w strefie 3.
function countedSet(): MatchSet {
  let set = add(receive(newSet(FULL), 5, 'perfect'), 4, 'attack', 'error');
  set = add(receive(set, 5, 'negative'), 4, 'attack', 'error');
  set = add(receive(set, 7, 'positive'), 4, 'attack', 'error');
  set = receive(set, 2, 'error');
  set = add(receive(set, 3, 'negative'), 4, 'attack', 'error');
  set = receive(set, 2, 'positive');
  const last = events(set).at(-1)!;
  set = updateEvent(set, last.id, {
    playerId: P(2), actionId: 'reception', resultId: 'positive', attackTypeId: null, receptionZone: 3,
  });
  set = add(set, 4, 'attack', 'point');
  set = serve(set, 2, 'error'); // po przejściu P6
  return add(receive(set, 5, 'positive'), 4, 'attack', 'point');
}

const ZONES = ['any', ...ROTATIONS, null] as const;

describe('liczenie', () => {
  const { team, players } = computeAdvancedStats([{ sets: [countedSet()] }]);
  const count = (zone: Rotation | null | 'any', rotation: Rotation | 'any' = 'any') =>
    countReceptions(team, { zone, rotation });

  it('dzieli przyjęcia na strefy i rotacje', () => {
    expect(count(5)).toEqual({ perfect: 1, positive: 1, negative: 1, error: 0 });
    expect(count(1)).toEqual({ perfect: 0, positive: 0, negative: 0, error: 1 });
    expect([6, 3, null].map((zone) => allReceptions(count(zone as Rotation | null)))).toEqual([1, 1, 1]);
    expect(allReceptions(count(5, 1))).toBe(2);
    expect(allReceptions(count(5, 6))).toBe(1);
  });

  it('strefy razem dają te same liczby i procenty co cała sekcja', () => {
    for (const line of [team, ...players.values()]) {
      const all = countReceptions(line, { zone: 'any', rotation: 'any' });
      expect(all).toEqual(line.results.reception);
      const zones = [...ROTATIONS, null].map((zone) => countReceptions(line, { zone, rotation: 'any' }));
      expect(zones.reduce((sum, item) => sum + allReceptions(item), 0)).toBe(allReceptions(all));
    }
    expect(positiveShare(count('any'))).toEqual({ count: 4, attempts: 7 });
    expect(perfectShare(count('any')).count).toBe(1);
    expect(errorShare(count('any')).count).toBe(1);
  });
});

const makeMatch = (set: MatchSet) => ({ ...matchOf([set], PLACES), opponent: 'Rywal' });
const withFilm = (set: MatchSet): MatchSet => ({
  ...set,
  recordings: [{ id: 'f1', name: 'f1', source: { kind: 'youtube', videoId: 'aaaaaaaaaaa' }, isRemoved: false }],
  timeline: set.timeline.map((entry, index) => ({
    ...(entry as GameEvent), video: { recordingId: 'f1', seconds: 60 + index * 10 },
  })),
});

it('lista na filmie ma tyle przyjęć, ile wynosi każda liczba w tabeli', () => {
  const match = makeMatch(countedSet());
  const sets = filmSets([match]);
  let checked = 0;
  for (const [playerId, line] of computeAdvancedStats([match]).players) {
    for (const zone of ZONES) {
      for (const rotation of ZONES) {
        const count = countReceptions(line, { zone, rotation });
        for (const resultId of [null, ...Object.keys(count)]) {
          const reception = { zone, rotation, resultId };
          const filter = choiceFilter({ metricId: 'all', playerId, scopeId: null, reception }, 'reception')!;
          const found = findEvents(sets, filter);
          expect(found).toHaveLength(resultId ? count[resultId] : allReceptions(count));
          checked += found.length;
        }
      }
    }
  }
  expect(checked).toBeGreaterThan(20);
});

describe('ekran', () => {
  const button = (name: string | RegExp) => screen.getByRole('button', { name });
  const click = (name: string | RegExp) => fireEvent.click(button(name));

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    installFakeYouTube();
  });
  afterEach(cleanup);

  describe('panel', () => {
    const saved = () =>
      events(loadMatch().match!.sets[0]).map((event) => event.kind === 'event' && event.receptionZone);
    beforeEach(() => {
      saveMatch(matchOf([newSet(FULL)], PLACES));
      renderMatch();
      click('Przyjęcie');
      click(/Michał P\./); // przyjmujący w strefie 5
    });

    it('zwykłe przyjęcie nie wymaga kliknięcia i nie zapisuje strefy', () => {
      expect(button('Strefa 5')).toBeTruthy();
      expect(screen.queryByRole('group', { name: 'Strefa przyjęcia' })).toBeNull();
      click('Zarejestruj akcję');
      expect(saved()).toEqual([undefined]);
    });

    it('ręczna strefa zapisuje się i wraca przy edycji', () => {
      click('Strefa 5');
      click('Strefa 4 przód, lewa');
      expect(button('Strefa 4 (ręcznie)')).toBeTruthy();
      click('Zarejestruj akcję');
      expect(saved()).toEqual([4]);
      click('Edytuj zdarzenie');
      click('Strefa 4 (ręcznie)');
      click('Strefa 5 lewa');
      click('Zapisz zmiany');
      expect(saved()).toEqual([undefined]);
    });

    it('nie przechodzi na atak ani na inną osobę', () => {
      click('Strefa 5');
      click('Strefa 4 przód, lewa');
      click('Atak');
      expect(screen.queryByRole('button', { name: /ręcznie/ })).toBeNull();
      click('Przyjęcie');
      click('Strefa 5');
      click('Strefa 4 przód, lewa');
      click(/Adam R\./); // libero
      expect(button('Strefa 6')).toBeTruthy();
    });
  });

  describe('statystyki', () => {
    const map = () => within(screen.getByRole('region', { name: 'Strefy przyjęcia' }));
    const cell = (name: string) => map().getByText(name).closest('li')!.textContent;
    const table = () => screen.getByRole('region', { name: 'Kto przyjmował' });
    const rows = () => within(table()).getAllByRole('row').slice(1).map((row) => row.textContent);
    const choose = (label: string, value: string) =>
      fireEvent.change(map().getByLabelText(label), { target: { value } });
    function open(set: MatchSet) {
      saveMatch(makeMatch(set));
      render(<App allowsLocalWork />);
      click(/Statystyki zaawansowane/);
      click('Przyjęcie');
    }

    it('boisko: kolory, rotacja, strefa nieznana i puste strefy', () => {
      open(countedSet());
      expect(cell('5 lewa')).toBe('5 lewa67%przyjęcia: 3');
      expect(cell('4 przód, lewa')).toBe('4 przód, lewa–brak przyjęć');
      expect(map().getByRole<HTMLButtonElement>('button', { name: /4 przód/ }).disabled).toBe(true);
      expect(map().getByText(/nieznanej strefie: 1/)).toBeTruthy();
      choose('Co pokazują kolory', 'errors');
      expect(cell('1 prawa')).toBe('1 prawa1przyjęcia: 1');
      choose('Co pokazują kolory', 'attempts');
      choose('Rotacja', '6');
      expect(cell('5 lewa')).toBe('5 lewa1przyjęcia: 1');
      expect(map().queryByText(/nieznanej strefie/)).toBeNull();
    });

    it('kliknięta strefa zawęża tabelę, a powrót pokazuje całe boisko', () => {
      open(countedSet());
      expect(rows()).toHaveLength(5); // cztery osoby i drużyna
      fireEvent.click(map().getByRole('button', { name: /5 lewa/ }));
      expect(rows()).toHaveLength(2);
      expect(rows()[0]).toContain('Michał P.3111067%2/3');
      click('Całe boisko');
      expect(rows()).toHaveLength(5);
      // Bez nagrania nie ma czego zaznaczać.
      expect(within(table()).queryByRole('button')).toBeNull();
    });

    it('w „Zawodniku” boisko jest jego, a w tabeli jest wyróżniony', () => {
      open(countedSet());
      click('Zawodnik');
      fireEvent.change(screen.getByLabelText('Zawodnik'), { target: { value: P(7) } });
      expect(cell('6 środek')).toBe('6 środek100%przyjęcia: 1');
      expect(cell('5 lewa')).toContain('brak przyjęć');
      expect(table().querySelector('tr.selected')!.textContent).toContain('Adam R.');
    });

    it('zaznaczona liczba otwiera na filmie same te przyjęcia', async () => {
      open(withFilm(countedSet()));
      fireEvent.click(map().getByRole('button', { name: /5 lewa/ }));
      click(/^Zaznacz: negatywne, .*Michał P\./);
      const bar = () => screen.queryByRole('region', { name: 'Zaznaczona liczba' });
      expect(bar()!.textContent).toMatch(/Przyjęcie, Negatywne: #9 Michał P\.strefa 5 lewa · 1 akcja/);
      choose('Rotacja', '1');
      expect(bar()).toBeNull(); // inna rotacja to inne liczby
      click(/^Zaznacz: przyjęcia, .*Michał P\./);
      click('Zobacz akcje');
      await playerReady();
      const list = () => document.querySelectorAll('.film-event');
      expect(list()).toHaveLength(2);
      click('Usuń filtr: strefa 5 lewa, P1');
      expect(list()).toHaveLength(3);
    });
  });
});
