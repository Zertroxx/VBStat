// @vitest-environment jsdom
// Zakończenie meczu: reguły, zapis i ekrany bez logowania. Mecz w bazie sprawdza
// matchInDatabase.test.tsx.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { addSet, finishMatch, finishSet, reopenMatch } from '../src/domain/setOperations';
import { readMatch, serializeMatch } from '../src/storage/matchFormat';
import { loadMatch, loadPreviousMatch, saveMatch } from '../src/storage/matchStorage';
import type { Match } from '../src/types';
import { installFakeYouTube } from './fakeYouTube';
import textV13 from './fixtures/match-v13.json?raw';
import currentText from './fixtures/match-v15.json?raw';
import { matchOf, newSet, renderMatch, serve } from './helpers';

const OPEN = matchOf([serve(newSet(), 1)], [1, 2, 3, 4, 5, 6]);
const ENDED: Match = { ...OPEN, sets: [finishSet(OPEN.sets[0], { us: 25, opponent: 20 })] };
const CLOSED = finishMatch(ENDED);

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string | RegExp) => fireEvent.click(button(name));
const has = (name: string) => screen.queryByRole('button', { name }) !== null;
const tile = () => screen.getByRole('region', { name: 'Rejestrowanie meczu' });
const tileButtons = () => within(tile()).getAllByRole('button').map((item) => item.textContent);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  installFakeYouTube();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('reguły i zapis', () => {
  it('meczu z setem w toku nie da się zakończyć', () => {
    expect(finishMatch(OPEN)).toBe(OPEN);
    expect(finishMatch(addSet(ENDED))).not.toHaveProperty('isFinished');
    expect(CLOSED.isFinished).toBe(true);
    expect(reopenMatch(CLOSED)).toEqual(ENDED);
  });

  it('zapis przechowuje zakończenie, ale nie przy secie w toku', () => {
    expect(readMatch(serializeMatch(CLOSED))).toMatchObject({ skipped: 0, match: CLOSED });
    const broken = readMatch(serializeMatch({ ...OPEN, isFinished: true }));
    expect(broken.kind === 'match' && broken.match).toEqual(OPEN);
  });

  it('mecz z wersji 13 czyta się bez zmian i jest w toku', () => {
    const result = readMatch(textV13);
    expect(result).toMatchObject({ kind: 'match', skipped: 0, version: 13 });
    expect(result.kind === 'match' && serializeMatch(result.match)).toBe(currentText.trim());
    expect(result.kind === 'match' && result.match).not.toHaveProperty('isFinished');
  });
});

describe('kafelek w menu', () => {
  it('w trakcie meczu i w przerwie między setami wyróżnia powrót', () => {
    saveMatch(ENDED);
    render(<App />, { wrapper: StrictMode });
    expect(tileButtons()).toEqual(['Wróć do meczu', 'Nowy mecz']);
    expect(button('Wróć do meczu').className).toBe('primary-button');
    expect(button('Nowy mecz').className).toBe('secondary-button');
  });

  it('nowy mecz otwiera formularz, a „Anuluj” wraca do menu bez zmian', () => {
    saveMatch(OPEN);
    render(<App />);
    click('Nowy mecz');
    expect(window.location.hash).toBe('#nowy-mecz');
    click('Anuluj');
    expect(tileButtons()).toEqual(['Wróć do meczu', 'Nowy mecz']);
    expect(loadMatch().match).toEqual(OPEN);
  });

  it('po zakończonym meczu można zacząć nowy, a stary zostaje jako kopia', () => {
    saveMatch(CLOSED);
    render(<App />);
    expect(button(/Statystyki podstawowe.*Ostatni mecz/).disabled).toBe(false);
    click('Nowy mecz');
    fireEvent.change(screen.getByLabelText('Data meczu'), { target: { value: '2026-12-27' } });
    click(/Rozpocznij mecz/);
    click('Rozpocznij nowy mecz');
    expect(has('Dane meczu')).toBe(true);
    expect(loadMatch().match).not.toHaveProperty('isFinished');
    expect(loadPreviousMatch()).toEqual(CLOSED);
  });
});

describe('zakończenie na ekranie meczu', () => {
  it('przycisk jest tylko wtedy, gdy wszystkie sety są zakończone', () => {
    saveMatch(OPEN);
    renderMatch();
    expect(has('Zakończ mecz')).toBe(false);
    cleanup();
    saveMatch(ENDED);
    renderMatch();
    expect(has('Zakończ mecz')).toBe(true);
    click('Nowy set');
    expect(has('Zakończ mecz')).toBe(false);
  });

  it('pyta, a anulowanie niczego nie zmienia', () => {
    saveMatch(ENDED);
    renderMatch();
    click('Zakończ mecz');
    click('Anuluj');
    expect(screen.queryByRole('group', { name: 'Zakończyć mecz?' })).toBeNull();
    expect(loadMatch().match).toEqual(ENDED);
  });

  it('po zakończeniu „Wstecz” nie otwiera meczu, a „Edytuj ostatni mecz” tak', async () => {
    saveMatch(ENDED);
    render(<App />);
    click('Wróć do meczu');
    click('Zakończ mecz');
    const question = screen.getByRole('group', { name: 'Zakończyć mecz?' });
    fireEvent.click(within(question).getByRole('button', { name: 'Zakończ mecz' }));
    expect(loadMatch().match).toEqual(CLOSED);
    expect(tileButtons()).toEqual(['Nowy mecz', 'Edytuj ostatni mecz']);

    act(() => window.history.back());
    await waitFor(() => expect(window.location.hash).toBe('#mecz'));
    expect(has('Dane meczu')).toBe(false);
    expect(tileButtons()).toEqual(['Nowy mecz', 'Edytuj ostatni mecz']);

    click('Edytuj ostatni mecz');
    expect(has('Dane meczu')).toBe(true);
    expect(screen.queryByRole('group', { name: 'Zakończyć mecz?' })).toBeNull();
    expect(loadMatch().match).toEqual(ENDED);
  });

  it.each(['#mecz', '#dane-meczu'])('odświeżenie %s przy zakończonym meczu pokazuje menu', (hash) => {
    saveMatch(CLOSED);
    renderMatch();
    act(() => {
      window.history.replaceState(null, '', hash);
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(tileButtons()).toEqual(['Nowy mecz', 'Edytuj ostatni mecz']);
    expect(has('Wróć do rejestrowania')).toBe(false);
  });

  it('wczytany z pliku zakończony mecz zostaje zakończony, a menu o tym mówi', async () => {
    saveMatch(OPEN);
    renderMatch();
    click('Dane meczu');
    fireEvent.change(screen.getByLabelText('Plik z meczem'), {
      target: { files: [new File([serializeMatch(CLOSED)], 'mecz.json')] },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Wczytaj mecz' }));
    expect(screen.getByRole('status').textContent).toContain('Ten mecz jest zakończony');
    expect(loadMatch().match).toEqual(CLOSED);
  });
});
