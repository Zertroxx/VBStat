// @vitest-environment jsdom
// Zmiany zawodników na ekranie: przycisk, pytanie po zdarzeniu i historia.
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { replaySet } from '../src/domain/replay';
import { rolesInSet } from '../src/domain/roles';
import { addSubstitution, finishSet, removeEntry } from '../src/domain/setOperations';
import { findSubstitutionQuestion, outgoingPlayers } from '../src/domain/substitutions';
import { playerGroups } from '../src/domain/suggestions';
import { loadMatch, saveMatch } from '../src/storage/matchStorage';
import type { MatchSet } from '../src/types';
import { add, config, contexts, LIBERO, matchOf, newMatch, newSet, opponent, P, receive, renderMatch, scoreOf, serve } from './helpers';

// Ustawienie: Marek S. (P1, rozgrywający) … ; libero P(7), a na ławce P(8) i P(9).
const PLACES = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const FULL = { libero: { playerId: LIBERO, replaces: [P(3), P(6)] } };
const nameOf = (place: number) => newMatch(PLACES).players.find(({ id }) => id === P(place))!.name;

const open = (set: MatchSet) => {
  saveMatch(matchOf([set], PLACES));
  renderMatch();
};
const saved = () => loadMatch().match!.sets[0];
const subs = () => saved().timeline.filter((entry) => entry.kind === 'substitution');
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const form = () => within(screen.getByRole('region', { name: 'Zmiana zawodnika' }));
const choose = (group: string, name: string | RegExp) =>
  fireEvent.click(within(form().getByRole('group', { name: group })).getByRole('button', { name }));
const ends = (place: number) => new RegExp(`${nameOf(place).replaceAll('.', '\\.')}$`);
const prompt = () => screen.queryByRole('group', { name: /Wszedł na zmianę\?/ });
const court = () => screen.getByLabelText('Zawodnicy na boisku').textContent;
const register = (place: number, action: string, result: string) => {
  fireEvent.click(document.querySelector<HTMLElement>(`.player-grid button:nth-child(1)`)!);
  fireEvent.click(
    [...document.querySelectorAll<HTMLElement>('.player-card')].find((card) =>
      card.textContent!.includes(nameOf(place))
    )!
  );
  click(action);
  click(result);
  click('Zarejestruj akcję');
};

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('kto może zejść', () => {
  it('system pełny: sześciu na boisku i środkowy, którego zastępuje libero', () => {
    const list = outgoingPlayers(replaySet(newSet(FULL)));
    expect(list.map(({ id }) => id)).toEqual([P(1), P(2), P(3), P(4), P(5), LIBERO, P(6)]);
    expect(list.at(-1)).toEqual({ id: P(6), zone: null });
  });
  it('system uproszczony: tylko sześciu, bez ustawienia nikt', () => {
    const simplified = { gameSystem: 'simplified_5_1' as const, libero: { playerId: P(6), replaces: [P(3)] } };
    expect(outgoingPlayers(replaySet(newSet(simplified)))).toHaveLength(6);
    expect(outgoingPlayers(replaySet(newSet({ lineup: null })))).toEqual([]);
  });
});

describe('formularz zmiany', () => {
  it('zapisuje zmianę na końcu historii i podpowiada rolę schodzącego', () => {
    open(serve(newSet(FULL), 1, 'ace'));
    click('Zmiana zawodnika');
    expect(form().getByText('Zadziała od następnej akcji. Rotacja zostaje: P1.')).toBeTruthy();
    expect((form().getByRole('button', { name: 'Zapisz' }) as HTMLButtonElement).disabled).toBe(true);
    choose('Kto schodzi?', ends(1));
    choose('Kto wchodzi?', ends(8));
    expect(form().getByRole('button', { name: 'Rozgrywający' }).getAttribute('aria-pressed')).toBe('true');
    click('Zapisz');
    expect(subs()).toMatchObject([{ outId: P(1), inId: P(8), role: 'setter' }]);
    expect(court()).toContain(`P1${nameOf(8)}`);
    expect(screen.getByText(`Zmiana: ${nameOf(8)}`)).toBeTruthy();
    click('Cofnij: zmiana zawodnika');
    expect(subs()).toEqual([]);
  });

  it('podwójna zmiana: dwie zmiany pod rząd', () => {
    open(serve(newSet(FULL), 1, 'ace'));
    click('Zmiana zawodnika');
    choose('Kto schodzi?', ends(1));
    choose('Kto wchodzi?', ends(8));
    choose('Rola', 'Atakujący');
    click('Zapisz i dodaj kolejną');
    choose('Kto schodzi?', ends(4));
    choose('Kto wchodzi?', ends(9));
    choose('Rola', 'Rozgrywający');
    click('Zapisz');
    expect(subs().map(({ role }) => role)).toEqual(['opposite', 'setter']);
    // Podpowiadany rozgrywający to już nowa osoba.
    click('Rozegranie');
    expect(document.querySelector('.player-card.selected')!.textContent).toContain(nameOf(9));
  });

  it('wracający ma już swoją rolę, a na liście wchodzących są też ci, którzy zeszli', () => {
    open(addSubstitution(newSet(FULL), null, { outId: P(1), inId: P(8), role: 'opposite' }));
    click('Zmiana zawodnika');
    choose('Kto schodzi?', ends(8));
    choose('Kto wchodzi?', ends(1));
    expect(form().getByRole('button', { name: 'Rozgrywający' }).getAttribute('aria-pressed')).toBe('true');
    click('Anuluj');
    expect(subs()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Zarejestruj akcję' })).toBeTruthy();
  });

  it('wybrana rola zastępuje wpisaną wcześniej ręcznie', () => {
    open({ ...newSet(FULL), roles: { [P(8)]: 'receiver' } });
    click('Zmiana zawodnika');
    choose('Kto schodzi?', ends(1));
    choose('Kto wchodzi?', ends(8));
    expect(form().getByRole('button', { name: 'Przyjmujący' }).getAttribute('aria-pressed')).toBe('true');
    choose('Rola', 'Rozgrywający');
    click('Zapisz');
    expect(rolesInSet(saved())[P(8)]).toBe('setter');
  });

  it('nie ma go bez ustawienia i w zakończonym secie', () => {
    open(serve(newSet({ lineup: null }), 1, 'ace'));
    expect(screen.queryByRole('button', { name: /Zmiana zawodnika/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Nowa akcja przed akcją 1' })).toBeTruthy();
    cleanup();
    open(finishSet(serve(newSet(FULL), 1, 'ace'), { us: 25, opponent: 20 }));
    expect(screen.queryByRole('button', { name: /Zmiana zawodnika/ })).toBeNull();
  });

  it('mówi, gdy ostatnia akcja nie ma punktu', () => {
    open(serve(newSet(FULL), 1));
    click('Zmiana zawodnika');
    expect(form().getByText(/zadziała już od następnego zdarzenia/)).toBeTruthy();
  });
});

describe('pytanie po zdarzeniu osoby spoza boiska', () => {
  const played = () => add(receive(serve(newSet(FULL), 1, 'ace'), 5), 8, 'setting', 'positive');
  const ask = (set: MatchSet) => findSubstitutionQuestion(set, replaySet(set), () => false);

  it('pojawia się po rejestracji i zapisuje zmianę przed akcją z tym zdarzeniem', () => {
    open(receive(serve(newSet(FULL), 1, 'ace'), 5));
    expect(prompt()).toBeNull();
    register(8, 'Rozegranie', 'Pozytywne');
    const box = within(prompt()!);
    expect((box.getByLabelText('Za kogo') as HTMLSelectElement).value).toBe(P(1));
    expect((box.getByLabelText('Rola') as HTMLSelectElement).value).toBe('setter');
    fireEvent.click(box.getByRole('button', { name: 'Tak, zapisz zmianę' }));
    expect(prompt()).toBeNull();
    expect(saved().timeline.map(({ kind }) => kind)).toEqual(['event', 'substitution', 'event', 'event']);
    expect(contexts(saved()).map(({ issue }) => issue)).toEqual([null, null, null]);
    expect(scoreOf(saved())).toEqual({ us: 1, opponent: 0 });
  });

  it('nie blokuje rejestrowania, a „Nie” zamyka je dla tej osoby', () => {
    open(played());
    register(4, 'Atak', 'Punkt');
    expect(prompt()).toBeTruthy();
    fireEvent.click(within(prompt()!).getByRole('button', { name: 'Nie' }));
    expect(prompt()).toBeNull();
    register(8, 'Obrona', 'Obrona po ataku');
    expect(prompt()).toBeNull();
    register(9, 'Obrona', 'Obrona po ataku');
    expect(prompt()!.textContent).toContain(nameOf(9));
    // Obrona nie wskazuje, za kogo wszedł.
    const yes = within(prompt()!).getByRole('button', { name: 'Tak, zapisz zmianę' });
    expect((yes as HTMLButtonElement).disabled).toBe(true);
  });

  it('przy zagrywce podpowiada tego, kto miał zagrywać', () => {
    const regained = add(receive(serve(newSet(FULL), 1, 'error'), 5), 4, 'attack', 'point');
    expect(ask(serve(regained, 8))).toMatchObject({ playerId: P(8), outId: P(2) });
  });

  it('nie pyta o środkowego, którego zastępuje libero, ani bez ustawienia', () => {
    expect(ask(add(receive(newSet({ ...FULL, firstServe: 'opponent' })), 6, 'defense', 'in_play'))).toBeNull();
    expect(ask(serve(newSet({ lineup: null }), 8))).toBeNull();
  });

  it('po zejściu pyta znowu, a zapisaną zmianę uznaje za odpowiedź', () => {
    const set = played();
    const { rallyId } = ask(set)!;
    const answered = addSubstitution(set, rallyId, { outId: P(1), inId: P(8), role: 'setter' });
    expect(ask(answered)).toBeNull();
    const back = addSubstitution(answered, null, { outId: P(8), inId: P(1), role: 'setter' });
    expect(ask(back)).toBeNull();
    expect(ask(serve(back, 8))).toMatchObject({ playerId: P(8) });
  });
});

describe('zmiany w historii', () => {
  it('dodaje zmianę między akcjami i usuwa ją', () => {
    open(opponent(serve(serve(newSet(FULL), 1, 'ace'), 1, 'ace'), 'opponent_point'));
    click('Zmiana zawodnika między akcją 1 a 2');
    expect(form().getByText('Zadziała od akcji 2. Rotacja zostaje: P1.')).toBeTruthy();
    expect(screen.getByText('▸ Tu trafi zmiana zawodnika')).toBeTruthy();
    choose('Kto schodzi?', ends(4));
    choose('Kto wchodzi?', ends(8));
    click('Zapisz');
    expect(saved().timeline.map(({ kind }) => kind)).toEqual(['event', 'substitution', 'event', 'opponent']);
    click(`Usuń zmianę: ${nameOf(8)} za ${nameOf(4)}`);
    expect(vi.mocked(window.confirm).mock.lastCall![0]).toContain('wynik i zdarzenia zostaną');
    expect(subs()).toEqual([]);
  });

  it('ostrzega przy zmianie, która straciła podstawę', () => {
    let set = addSubstitution(newSet(FULL), null, { outId: P(1), inId: P(8), role: null });
    set = addSubstitution(set, null, { outId: P(8), inId: P(9), role: null });
    open(removeEntry(set, set.timeline[0].id));
    expect(screen.getByText(new RegExp(`nie działa: ${nameOf(8).replace('.', '\\.')} nie grał`))).toBeTruthy();
  });

  it('zdarzenie dodane na końcu akcji trafia przed zmianę', () => {
    open(serve(addSubstitution(serve(newSet(FULL), 1), null, { outId: P(4), inId: P(8), role: null }), 1));
    click('Dodaj zdarzenie do akcji 1');
    click('▸ Tu trafi nowe zdarzenie · Na końcu akcji');
  });
});

describe('koszulki po zmianie', () => {
  const { players } = newMatch(PLACES);
  const ids = (groups: ReturnType<typeof playerGroups>) => groups.map((group) => group.map(({ id }) => id));
  it('wchodzący zajmuje miejsce schodzącego, reszta stoi, własna kolejność bez zmian', () => {
    const sub = [{ outId: P(1), inId: P(8) }];
    const swap = (id: string) => (id === P(1) ? P(8) : id === P(8) ? P(1) : id);
    const before = ids(playerGroups(players, config(FULL), []));
    expect(ids(playerGroups(players, config(FULL), [], sub))).toEqual(before.map((group) => group.map(swap)));
    const custom = [P(3), P(1), P(8)];
    expect(playerGroups(players, config(FULL), custom, sub)).toEqual(playerGroups(players, config(FULL), custom));
  });
});
