// @vitest-environment jsdom
// Strefa ataku (KONCEPCJA, punkt 11.1; docs/ZADANIA.md, etap 12, krok 5).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { computeAdvancedStats } from '../src/domain/advancedStats';
import { automaticAttackZone } from '../src/domain/attackZone';
import { positionsInRotation } from '../src/domain/lineup';
import type { EventContext } from '../src/domain/replay';
import { automaticRoles, setRoles } from '../src/domain/roles';
import {
  addSet,
  configureSet,
  finishSet,
  previewAttackZone,
  updateEvent,
} from '../src/domain/setOperations';
import { readMatch, serializeMatch } from '../src/storage/matchFormat';
import { loadMatch, saveMatch } from '../src/storage/matchStorage';
import type { MatchSet, Rotation, SetConfig, TeamSide } from '../src/types';
import textV11 from './fixtures/match-v11.json?raw';
import currentText from './fixtures/match-v14.json?raw';
import { installFakeYouTube } from './fakeYouTube';
import {
  add,
  config,
  events,
  LIBERO,
  matchOf,
  newMatch,
  newSet,
  P,
  receive,
  renderMatch,
  serve,
} from './helpers';

// Rozgrywający 1, atakujący 4, przyjmujący 2 i 5, środkowi 3 i 6.
const FULL: Partial<SetConfig> = { libero: { playerId: LIBERO, replaces: [P(3), P(6)] } };
const PLACES = [1, 2, 3, 4, 5, 6, 7];
const zones = (set: MatchSet) =>
  computeAdvancedStats([{ sets: [set] }]).team.attackList.map(({ zone }) => zone);

describe('strefa automatyczna', () => {
  // Strefy kolejno dla rozgrywającego, przyjmującego 2, środkowego 3, atakującego,
  // przyjmującego 5, środkowego 6 i libero. null: nieznana.
  const table: [Rotation, (Rotation | null)[], (Rotation | null)[]][] = [
    // rotacja, nasza zagrywka, zagrywka przeciwnika
    [1, [null, 4, 3, 2, 6, null, null], [null, 2, 3, 4, 6, null, null]],
    [6, [null, 6, 3, 2, 4, null, null], [null, 6, 3, 2, 4, null, null]],
    [5, [null, 6, null, 2, 4, 3, null], [null, 6, null, 2, 4, 3, null]],
    [4, [2, 6, null, 1, 4, 3, null], [2, 6, null, 1, 4, 3, null]],
    [3, [2, 4, null, 1, 6, 3, null], [2, 4, null, 1, 6, 3, null]],
    [2, [2, 4, 3, 1, 6, null, null], [2, 4, 3, 1, 6, null, null]],
  ];

  function inRotation(rotation: Rotation, servingTeam: TeamSide, changes: Partial<SetConfig> = {}) {
    const setConfig = config({ ...FULL, ...changes });
    const { court } = positionsInRotation(setConfig, rotation, servingTeam)!;
    const context = { court, servingTeam };
    return PLACES.map((place) =>
      automaticAttackZone(P(place), context as EventContext, automaticRoles(setConfig), setConfig)
    );
  }

  it.each(table)('rotacja P%i', (rotation, ownServe, reception) => {
    expect(inRotation(rotation, 'us')).toEqual(ownServe);
    expect(inRotation(rotation, 'opponent')).toEqual(reception);
  });

  it('gdy atakujący przebiega na prawą, przyjęcie w P1 nie jest wyjątkiem', () => {
    const [[, ownServe]] = table;
    expect(inRotation(1, 'opponent', { oppositeRunsRight: true })).toEqual(ownServe);
  });

  it('w P1 atakujący bije z lewej w każdej akcji aż do przejścia', () => {
    let set = newSet({ ...FULL, firstServe: 'opponent' });
    set = add(add(receive(set), 4, 'attack', 'defended'), 4, 'attack', 'blocked');
    set = add(add(receive(set), 2, 'attack', 'defended'), 4, 'attack', 'point');
    set = add(serve(set, 2), 4, 'attack', 'point'); // po przejściu
    expect(zones(set)).toEqual([4, 4, 2, 4, 2]);
    const runs = configureSet(set, config({ ...FULL, firstServe: 'opponent', oppositeRunsRight: true }));
    expect(zones(runs)).toEqual([2, 2, 4, 2, 2]);
  });

  it('bez ustawienia, bez roli i dla drużyny jest nieznana, a po nadaniu ról znana', () => {
    expect(zones(add(newSet({ lineup: null }), 4, 'attack', 'point'))).toEqual([null]);
    expect(zones(add(newSet(), 'team', 'attack', 'point'))).toEqual([null]);
    const set = add(serve(newSet(), 1), 2, 'attack', 'point');
    expect(zones(set)).toEqual([null]);
    expect(zones(setRoles(set, { [P(2)]: 'receiver' }))).toEqual([4]);
  });
});

describe('strefa ręczna', () => {
  const attacked = add(receive(newSet({ ...FULL, firstServe: 'opponent' })), 4, 'attack', 'point');
  const id = events(attacked)[1].id;
  const data = { playerId: P(4), actionId: 'attack', resultId: 'point', attackTypeId: null } as const;

  it('nie zależy od przeliczeń, a zapis bez niej przywraca automatyczną', () => {
    const manual = updateEvent(attacked, id, { ...data, attackZone: 3 });
    expect(zones(manual)).toEqual([3]);
    expect(zones(configureSet(manual, { ...manual.config!, oppositeRunsRight: true }))).toEqual([3]);
    expect(previewAttackZone(manual, id, P(4))).toBe(4);
    const back = updateEvent(manual, id, data);
    expect(zones(back)).toEqual([4]);
    expect(events(back)[1]).not.toHaveProperty('attackZone');
  });

  it('podpowiedź dotyczy podanego zawodnika i niczego nie zapisuje', () => {
    const set = receive(newSet({ ...FULL, firstServe: 'opponent' }));
    expect([2, 3, 4, 5, 6].map((place) => previewAttackZone(set, null, P(place)))).toEqual([2, 3, 4, 6, null]);
    expect(previewAttackZone(set, null, 'team')).toBeNull();
    expect(events(set)).toHaveLength(1);
  });

  it('przechodzi przez zapis, a błędna jest zgłaszana', () => {
    const set = updateEvent(attacked, id, { ...data, attackZone: 3 });
    const runs = configureSet(set, { ...set.config!, oppositeRunsRight: true });
    const match = { ...matchOf([runs], PLACES), oppositeRunsRight: true };
    const text = serializeMatch(match);
    expect(readMatch(text)).toMatchObject({ kind: 'match', skipped: 0, match });
    const broken = readMatch(text.replaceAll('"attackZone":3', '"attackZone":9'));
    expect(broken.kind === 'match' && broken.skipped).toBeGreaterThan(0);
  });

  it('mecz z wersji 11 czyta się bez zmian', () => {
    const result = readMatch(textV11);
    expect(result).toMatchObject({ kind: 'match', skipped: 0, version: 11 });
    expect(result.kind === 'match' && serializeMatch(result.match)).toBe(currentText.trim());
  });
});

describe('ekran', () => {
  const button = (name: string | RegExp) => screen.getByRole('button', { name });
  const click = (name: string | RegExp) => fireEvent.click(button(name));
  const court = () => screen.queryByRole('group', { name: 'Strefa ataku' });
  const saved = () => loadMatch().match!;
  const savedZones = () =>
    events(saved().sets[0]).flatMap((event) =>
      event.kind === 'event' && event.actionId === 'attack' ? [event.attackZone] : []
    );

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    installFakeYouTube();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('panel', () => {
    beforeEach(() => {
      saveMatch(matchOf([receive(newSet({ ...FULL, firstServe: 'opponent' }))], PLACES));
      renderMatch();
      click(/Kuba M\./); // atakujący w strefie 4
      click('Atak');
    });

    it('zwykły atak nie wymaga kliknięcia i nie zapisuje strefy', () => {
      expect(button('Strefa 4')).toBeTruthy();
      expect(court()).toBeNull();
      click('Punkt');
      click('Zarejestruj akcję');
      expect(savedZones()).toEqual([undefined]);
    });

    it('ręczna strefa zapisuje się, wraca przy edycji i daje się cofnąć', () => {
      click('Strefa 4');
      click('Strefa 3 środek');
      expect(court()).toBeNull();
      expect(button('Strefa 3 (ręcznie)')).toBeTruthy();
      click('Punkt');
      click('Zarejestruj akcję');
      expect(savedZones()).toEqual([3]);

      fireEvent.click(screen.getAllByRole('button', { name: 'Edytuj zdarzenie' })[0]);
      click('Strefa 3 (ręcznie)');
      click('Strefa 4 lewe skrzydło');
      expect(button('Strefa 4')).toBeTruthy();
      click('Zapisz zmiany');
      expect(savedZones()).toEqual([undefined]);
    });

    it('Escape i kliknięcie obok zamykają boisko bez zmiany', () => {
      click('Strefa 4');
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(court()).toBeNull();
      click('Strefa 4');
      fireEvent.pointerDown(document.body);
      expect(court()).toBeNull();
      expect(button('Strefa 4')).toBeTruthy();
    });

    it('zmiana zawodnika kasuje strefę wybraną dla poprzedniego', () => {
      click('Strefa 4');
      click('Strefa 3 środek');
      click(/Tomek K\./);
      expect(screen.queryByRole('button', { name: /ręcznie/ })).toBeNull();
    });

    it('strefa wybrana przed zawodnikiem zostaje', () => {
      click(/Kuba M\./); // odznacza
      click('Strefa ?');
      click('Strefa 3 środek');
      click(/Kuba M\./);
      expect(button('Strefa 3 (ręcznie)')).toBeTruthy();
    });
  });

  describe('atakujący przy przyjęciu w P1', () => {
    it('wybór z danych meczu podstawia się w secie, a zapisuje się w secie', () => {
      saveMatch(newMatch(PLACES));
      renderMatch();
      expect(button('Zostaje na lewej').getAttribute('aria-pressed')).toBe('true');
      click('Dane meczu');
      click('Przebiega na prawą');
      click('Zapisz dane');
      expect(saved().oppositeRunsRight).toBe(true);
      click('Wróć do rejestrowania');
      click('P1');
      click('Przyjęcie');
      click('Zapisz konfigurację');
      expect(saved().sets[0].config?.oppositeRunsRight).toBe(true);

      click('Konfiguracja seta');
      click('Zostaje na lewej');
      click('Zapisz konfigurację');
      expect(saved().sets[0].config).not.toHaveProperty('oppositeRunsRight');
      expect(saved().oppositeRunsRight).toBe(true);
    });

    it('przepisanie z poprzedniego seta przenosi wybór', () => {
      const first = finishSet(newSet({ ...FULL, oppositeRunsRight: true }), { us: 25, opponent: 20 });
      saveMatch(addSet(matchOf([first], PLACES)));
      renderMatch();
      click(/^Przepisz system/);
      click('Nasza zagrywka');
      click('Zapisz konfigurację');
      expect(saved().sets[1].config).toEqual(first.config);
    });
  });

  it('boisko w statystykach: kolory, atak po przyjęciu, rotacja i strefa nieznana', () => {
    let set = newSet({ ...FULL, firstServe: 'opponent' });
    set = add(receive(set), 4, 'attack', 'blocked'); // P1, strefa 4, po dobrym
    set = add(receive(set, 5, 'negative'), 4, 'attack', 'point'); // P1, strefa 4, po złym
    set = add(serve(set, 2), 4, 'attack', 'point'); // P6, strefa 2, kontratak
    set = add(serve(set, 2), 7, 'attack', 'error'); // nieznana
    saveMatch(matchOf([set], PLACES));
    render(<App allowsLocalWork />);
    click(/Statystyki zaawansowane/);
    click('Drużyna');
    click('Atak');
    const map = () => within(screen.getByRole('region', { name: 'Strefy ataku' }));
    const cell = (name: string) => map().getByText(name).closest('li')!.textContent;
    const choose = (label: string, value: string) =>
      fireEvent.change(map().getByLabelText(label), { target: { value } });

    expect(cell('4 lewe skrzydło')).toBe('4 lewe skrzydło1pkt 1 · str. 1 · próby 2');
    expect(cell('3 środek')).toBe('3 środek–brak ataków');
    expect(map().getByText(/nieznanej strefie: 1/)).toBeTruthy();
    choose('Co pokazują kolory', 'kill');
    expect(cell('4 lewe skrzydło')).toContain('50%');
    click('Po dobrym przyjęciu');
    expect(cell('4 lewe skrzydło')).toContain('0%pkt 0 · str. 1 · próby 1');
    expect(map().queryByText(/nieznanej strefie/)).toBeNull();
    click('Wszystkie ataki');
    choose('Rotacja', '6');
    expect(cell('4 lewe skrzydło')).toContain('brak ataków');
    expect(cell('2 prawe skrzydło')).toContain('100%');
  });
});
