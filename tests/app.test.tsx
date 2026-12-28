// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { replaySet } from '../src/domain/replay';
import { correctRotation, correctScore, finishSet } from '../src/domain/setOperations';
import { FORMAT_VERSION } from '../src/storage/matchFormat';
import {
  BACKUP_KEY,
  loadMatch,
  parseMatch,
  saveMatch,
  STORAGE_KEY,
} from '../src/storage/matchStorage';
import type { Match } from '../src/types';
import { newId } from '../src/utils/ids';
import { renderMatch, matchOf, newSet, opponent, P, serve } from './helpers';

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(cleanup);

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const text = (id: string) => screen.getByTestId(id).textContent;
const score = () => `${text('score-us')}:${text('score-opponent')}`;

function configure() {
  click('P1');
  click('Nasza zagrywka');
  click('Zapisz konfigurację');
}

function register(player: RegExp, action: string, result: string) {
  click(player);
  click(action);
  click(result);
  click('Zarejestruj akcję');
}

describe('zapis i odczyt', () => {
  function sampleMatch(): Match {
    let set = newSet({ libero: { playerId: P(7), replaces: [P(3), P(6)] } });
    set = correctRotation(opponent(serve(set, 1), 'opponent_error'), () => 4);
    set = finishSet(correctScore(set, 'opponent', 1), { us: 25, opponent: 23 });
    return matchOf([set], [1, 2, 3, 4, 5, 6, 7]);
  }

  it('odtwarza cały mecz razem z cofaniem', () => {
    const match = sampleMatch();
    expect(saveMatch(match)).toBe(true);
    expect(loadMatch()).toEqual({ match, canSave: true, notice: null });
  });

  it('nie zapisuje danych wyliczanych', () => {
    saveMatch(sampleMatch());
    const raw = localStorage.getItem(STORAGE_KEY)!;
    expect(raw).not.toContain('scoreAfter');
    expect(raw).not.toContain('court');
  });

  it('przenosi zapis w wersji 1 do seta 1, chronologicznie', () => {
    const old = (id: number, actionId: string, resultId: string) => ({
      id,
      timeSeconds: 0,
      playerId: 1,
      actionId,
      resultId,
      attackTypeId: null,
      isFavorite: id === 1,
    });
    const raw = JSON.stringify({
      formatVersion: 1,
      match: {
        activePlayers: [1, 2],
        events: [old(2, 'block', 'point'), old(1, 'serve', 'in_play')],
      },
    });
    const { match, notice } = parseMatch(raw);
    expect(notice).toBeNull();
    expect(match?.players.map((player) => player.id)).toEqual([P(1), P(2)]);
    expect(match?.sets[0].config).toBeNull();
    expect(match?.sets[0].timeline).toMatchObject([
      { kind: 'event', actionId: 'serve', playerId: P(1), isFavorite: true },
      { kind: 'event', actionId: 'block', playerId: P(1), isFavorite: false },
    ]);
    expect(replaySet(match!.sets[0]).score).toEqual({ us: 1, opponent: 0 });
  });

  it('pomija uszkodzone wpisy i robi kopię', () => {
    const match = sampleMatch();
    const broken = structuredClone(match) as unknown as { sets: { timeline: unknown[] }[] };
    broken.sets[0].timeline.push({ kind: 'score', id: newId(), team: 'us', delta: 7 });
    const raw = JSON.stringify({ formatVersion: FORMAT_VERSION, match: broken });
    const result = parseMatch(raw);
    expect(result.match?.sets[0].timeline).toEqual(match.sets[0].timeline);
    expect(result.match?.sets[0].undo).toEqual([]);
    expect(result.notice).toContain('Pominięto');
    expect(localStorage.getItem(BACKUP_KEY)).toBe(raw);
  });

  it('nie nadpisuje nieczytelnego ani nowszego zapisu', () => {
    expect(parseMatch('{')).toMatchObject({ match: null, canSave: true });
    expect(localStorage.getItem(BACKUP_KEY)).toBe('{');
    const newer = JSON.stringify({ formatVersion: FORMAT_VERSION + 1, match: {} });
    expect(parseMatch(newer)).toMatchObject({ match: null, canSave: false });
  });
});

describe('aplikacja', () => {
  it('wymaga konfiguracji przed rejestracją', () => {
    renderMatch();
    expect(screen.queryByRole('button', { name: 'Zarejestruj akcję' })).toBeNull();
    configure();
    expect(text('rotation')).toBe('P1');
    expect(screen.getByRole('button', { name: 'Zarejestruj akcję' })).toBeTruthy();
  });

  it('liczy punkty i rotacje, a po ponownym uruchomieniu wraca do tego samego stanu', () => {
    const { unmount } = renderMatch();
    configure();
    register(/Marek S\./, 'Zagrywka', 'As');
    register(/Tomek K\./, 'Zagrywka', 'Udana');
    click('Punkt przeciwnika');
    click('Dodaj punkt: My');
    expect(score()).toBe('2:1');
    expect(text('rotation')).toBe('P6');

    unmount();
    renderMatch();
    expect(score()).toBe('2:1');
    expect(text('rotation')).toBe('P6');

    // Cofanie działa także po ponownym uruchomieniu.
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(score()).toBe('1:1');
    click('Cofnij: dodanie zdarzenia');
    expect(score()).toBe('1:0');
  });

  it('edycja i usunięcie przeliczają wynik i rotację', () => {
    renderMatch();
    configure();
    register(/Marek S\./, 'Zagrywka', 'As');
    register(/Tomek K\./, 'Zagrywka', 'Udana');

    fireEvent.click(screen.getAllByRole('button', { name: 'Edytuj zdarzenie' }).toReversed()[1]);
    click(/Marek S\./);
    click('Zapisz zmiany');
    expect(text('rotation')).toBe('P1');

    fireEvent.click(screen.getAllByRole('button', { name: 'Usuń zdarzenie' }).toReversed()[0]);
    expect(score()).toBe('0:0');
  });

  it('korekta rotacji w trakcie edycji dotyczy edytowanego zdarzenia', () => {
    renderMatch();
    configure();
    register(/Marek S\./, 'Zagrywka', 'Udana');
    register(/Tomek K\./, 'Zagrywka', 'Udana');
    fireEvent.click(screen.getAllByRole('button', { name: 'Edytuj zdarzenie' }).toReversed()[0]);
    expect(text('rotation')).toBe('P1');
    click('Następna rotacja');
    expect(text('rotation')).toBe('P6');
    click('Anuluj');
    expect(text('rotation')).toBe('P5');
  });

  it('zakończenie wymaga wyniku, pokazuje różnicę i pozwala otworzyć set ponownie', () => {
    renderMatch();
    configure();
    register(/Marek S\./, 'Zagrywka', 'As');
    click('Zakończ set');
    const submit = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Zapisz wynik i zakończ',
    });
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('My'), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText('Przeciwnik'), { target: { value: '20' } });
    fireEvent.click(submit);

    expect(screen.getByText(/Różnica: my \+24, przeciwnik \+20/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Zarejestruj akcję' })).toBeNull();

    click('Nowy set');
    expect(screen.getByText('Najpierw podaj konfigurację seta.')).toBeTruthy();
    click(/^Set 1 · \d+:/);
    click('Otwórz ponownie');
    expect(score()).toBe('1:0');
    register(/Marek S\./, 'Zagrywka', 'As');
    expect(score()).toBe('2:0');
  });

  it('konfiguruje ustawienie z libero i pokazuje skład na boisku', () => {
    renderMatch();
    click('P1');
    click('Przyjęcie');
    for (let zone = 1; zone <= 6; zone += 1) {
      fireEvent.change(screen.getByLabelText(`Zawodnik w strefie P${zone}`), {
        target: { value: P(zone) },
      });
    }
    expect(screen.getByText(/Rozgrywający:/).textContent).toContain('Marek S. (P1)');
    click('P2');
    expect(screen.getByText(/Rozgrywający:/).textContent).toContain('Tomek K. (P2)');
    click('P1');
    fireEvent.change(screen.getByLabelText('Libero'), { target: { value: P(7) } });
    const save = screen.getByRole<HTMLButtonElement>('button', { name: 'Zapisz konfigurację' });
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Zawodnicy zmieniani przez libero'), {
      target: { value: '2' },
    });
    fireEvent.click(save);

    const court = within(screen.getByLabelText('Zawodnicy na boisku'));
    expect(court.getByText(/Adam R\./).textContent).toContain('P6');
    expect(court.queryByText(/Bartek L\./)).toBeNull();

    // Podpis mówi, z którego momentu jest ustawienie.
    expect(screen.getByText('Na boisku: początek seta')).toBeTruthy();
    register(/Adam R\./, 'Przyjęcie', 'Pozytywne');
    expect(screen.getByText('Na boisku: ostatnia akcja')).toBeTruthy();
    click('Edytuj zdarzenie');
    expect(screen.getByText('Na boisku: edytowane zdarzenie')).toBeTruthy();
  });
});
