// @vitest-environment jsdom
// Nowy mecz, dane meczu i zastępowanie meczu (KONCEPCJA, punkt 4.4).
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStartingTeamData, startingTeam } from '../src/data/startingTeam';
import {
  archivedChoices,
  playersInUse,
  playersOutside,
  rosterMismatches,
} from '../src/domain/matchRoster';
import { addRecording, createRecording } from '../src/domain/recordings';
import { addMembers, setPeriods } from '../src/domain/teamEdits';
import { serializeMatch } from '../src/storage/matchFormat';
import {
  loadMatch,
  loadPreviousMatch,
  PREVIOUS_KEY,
  replaceStoredMatch,
  saveMatch,
  savePreviousMatch,
  STORAGE_KEY,
} from '../src/storage/matchStorage';
import { saveTeamData, TEAMS_KEY } from '../src/storage/teamStorage';
import type { Match, TeamData } from '../src/types';
import { newId } from '../src/utils/ids';
import { FakePlayer, installFakeYouTube, playerReady } from './fakeYouTube';
import { matchOf, newMatch, newSet, P, renderMatch, serve } from './helpers';

const TEAM = startingTeam.id;
const CUP = newId();

// Marek S. (1) zmienił numer 1.07.2026, Tomek K. (2) odszedł 30.06.2026,
// Paweł W. (3) jest w archiwum, a w turnieju gra tylko Kuba M. (4) z numerem 44.
function teamData(): TeamData {
  let data = createStartingTeamData();
  data = { ...data, teams: [...data.teams, { id: CUP, name: 'Turniej', isArchived: false }] };
  data = setPeriods(data, TEAM, P(1), [
    { number: 16, from: null, to: '2026-06-30' },
    { number: 61, from: '2026-07-01', to: null },
  ]);
  data = setPeriods(data, TEAM, P(2), [{ number: 7, from: null, to: '2026-06-30' }]);
  data = {
    ...data,
    players: data.players.map((player) => ({ ...player, isArchived: player.id === P(3) })),
  };
  return addMembers(data, CUP, [{ playerId: P(4), name: '', number: 44 }], null);
}

const played = (places = [1, 2, 3, 4]): Match =>
  matchOf([serve(serve(newSet({ lineup: null }), 1), 2)], places);

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
// Inne ekrany zostają w tle, więc szukamy tylko na widocznym.
const visible = <T extends HTMLElement>(items: T[]) =>
  items.filter((item) => !item.closest('[hidden]'));
const input = (label: string | RegExp) =>
  visible(screen.getAllByLabelText<HTMLInputElement>(label)).find((item) => item.matches('input'))!;
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(input(label), { target: { value } });
const names = (players: { number: number; name: string }[]) =>
  players.map(({ number, name }) => `${number} ${name}`);
// Wszystko, czego nie wolno zmienić bez zgody.
const stored = () => [STORAGE_KEY, PREVIOUS_KEY, TEAMS_KEY].map((key) => localStorage.getItem(key));

function open(match: Match, data = teamData()) {
  saveTeamData(data);
  saveMatch(match);
  renderMatch();
  click('Dane meczu');
}

beforeEach(() => {
  localStorage.clear();
  installFakeYouTube();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('skład a dzień meczu', () => {
  it('wylicza osoby poza drużyną, a zarchiwizowanych pomija', () => {
    const outside = (day: string) =>
      playersOutside(teamData(), TEAM, day).map(({ player }) => player.name);
    expect(outside('2026-06-30')).toEqual([]);
    expect(outside('2026-07-01')).toEqual(['Tomek K.']);
  });

  it('niezgodności: poza okresem, inny numer, osoba spoza listy', () => {
    const match = played();
    match.players.push({ id: newId(), name: 'Obcy', number: 5, isActive: true });
    const found = (day: string) =>
      rosterMismatches(match, teamData(), day).map(({ player, numberThen, eventCount }) => [
        player.name,
        numberThen,
        eventCount,
      ]);
    expect(found('2026-06-30')).toEqual([['Obcy', null, 0]]);
    expect(found('2026-07-01')).toEqual([
      ['Marek S.', 61, 1],
      ['Tomek K.', null, 1],
      ['Obcy', null, 0],
    ]);
    // Drużyny spoza listy nie da się sprawdzić, więc nie ma fałszywych ostrzeżeń.
    const foreign = { ...match, team: { id: newId(), name: 'Moja drużyna' } };
    expect(rosterMismatches(foreign, teamData(), '2026-07-01')).toEqual([]);
  });

  it('blokuje osoby ze zdarzeń, ustawienia i libero', () => {
    const match = matchOf(
      [serve(newSet({ libero: { playerId: P(7), replaces: [P(3), P(6)] } }), 8)],
      [1]
    );
    expect(playersInUse(match)).toEqual(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((place) => P(place))));
  });

  it('z archiwum proponuje tylko tych, którzy byli w drużynie w dniu meczu', () => {
    const data = setPeriods(teamData(), TEAM, P(3), [{ number: 12, from: null, to: '2026-01-31' }]);
    const on = (date: string) => names(archivedChoices({ ...newMatch([1]), date }, data));
    expect([on('2026-01-31'), on('2026-02-01')]).toEqual([['12 Paweł W.'], []]);
  });
});

describe('zapis przy zastąpieniu', () => {
  it.each([PREVIOUS_KEY, STORAGE_KEY])('bez miejsca na %s zostają oba zapisy', (failingKey) => {
    const [current, previous, next] = [played(), played([1]), newMatch([5])];
    saveMatch(current);
    savePreviousMatch(previous);
    const before = stored();
    const setItem = Storage.prototype.setItem;
    let failures = 1;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === failingKey && failures-- > 0) {
        throw new Error('QuotaExceededError');
      }
      setItem.call(this, key, value);
    });
    expect(replaceStoredMatch(current, next)).toBe(false);
    expect(stored()).toEqual(before);
  });
});

describe('nowy mecz', () => {
  function openNew(match = played(), data = teamData()) {
    open(match, data);
    click('Nowy mecz');
  }
  const checked = () =>
    [...document.querySelectorAll<HTMLInputElement>('.new-match .roster-checkbox input')]
      .filter((item) => item.checked)
      .map((item) => item.closest('label')!.textContent);

  it('bez daty nie da się rozpocząć, bez przeciwnika tak', () => {
    openNew();
    expect(button(/Rozpocznij mecz/).disabled).toBe(true);
    type('Data meczu', '2026-12-20');
    expect(button(/Rozpocznij mecz/).disabled).toBe(false);
  });

  it('skład z bieżącego meczu sprawdza według nowej daty i bierze numery z tego dnia', () => {
    openNew();
    type('Data meczu', '2026-06-30');
    expect(checked()).toEqual(['#4Kuba M.', '#7Tomek K.', '#16Marek S.']);
    type('Data meczu', '2026-07-01');
    expect(checked()).toEqual(['#4Kuba M.', '#61Marek S.']);
    expect(screen.getByText(/Tomek K\. \(do 30\.06\.2026\)/)).toBeTruthy();
    // Ręczny wybór zostaje po zmianie daty.
    fireEvent.click(screen.getByRole('checkbox', { name: /Kuba M\./ }));
    type('Data meczu', '2026-07-02');
    expect(checked()).toEqual(['#61Marek S.']);

    type(/Przeciwnik/, ' AZS ');
    click(/Rozpocznij mecz/);
    const before = loadMatch().match!;
    click('Rozpocznij nowy mecz');
    const match = loadMatch().match!;
    expect(match).toMatchObject({
      team: startingTeam,
      date: '2026-07-02',
      opponent: 'AZS',
      players: [{ id: P(1), name: 'Marek S.', number: 61, isActive: true }],
    });
    expect(match.id).not.toBe(before.id);
    expect(loadPreviousMatch()).toEqual(before);
    expect(document.querySelector('.match-info')!.textContent).toBe(
      'Moja drużyna – AZS02.07.2026 · Set 1'
    );
  });

  it('inna drużyna nie dziedziczy składu, a pusty skład można uzupełnić później', () => {
    openNew();
    click('Turniej');
    type('Data meczu', '2026-12-20');
    expect(checked()).toEqual([]);
    click(/Rozpocznij mecz/);
    click('Rozpocznij nowy mecz');
    expect(loadMatch().match!.players).toEqual([]);
    // Lista składu jest od razu otwarta.
    fireEvent.click(screen.getByRole('checkbox', { name: '#44Kuba M.' }));
    expect(names(loadMatch().match!.players)).toEqual(['44 Kuba M.']);
  });

  it('zarchiwizowanego można dodać na życzenie i zostaje w archiwum', () => {
    openNew();
    const teams = localStorage.getItem(TEAMS_KEY);
    type('Data meczu', '2026-01-10');
    expect(checked()).not.toContain('#12Paweł W.');
    click('Pokaż zarchiwizowanych (1)');
    expect(checked()).toContain('#12Paweł W.');
    click(/Rozpocznij mecz/);
    click('Rozpocznij nowy mecz');
    expect(names(loadMatch().match!.players)).toContain('12 Paweł W.');
    expect(localStorage.getItem(TEAMS_KEY)).toBe(teams);
  });

  it('zarchiwizowanego można też dodać do trwającego meczu', () => {
    open(played([1, 2]));
    click('Wróć do rejestrowania');
    click('Konfiguruj skład');
    expect(screen.queryByRole('checkbox', { name: /Paweł W\./ })).toBeNull();
    click('Pokaż zarchiwizowanych (1)');
    fireEvent.click(screen.getByRole('checkbox', { name: /Paweł W\./ }));
    expect(names(loadMatch().match!.players)).toContain('12 Paweł W.');
  });

  it('pytanie wskazuje, co zniknie, pozwala to zapisać, a anulowanie niczego nie zmienia', () => {
    const exported: string[] = [];
    URL.createObjectURL = vi.fn(() => 'blob:mecz') as typeof URL.createObjectURL;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      exported.push(this.download);
    });
    savePreviousMatch({ ...played([1]), opponent: 'Dawny rywal', date: '2026-02-03' });
    openNew();
    const before = stored();
    type('Data meczu', '2026-12-20');
    click(/Rozpocznij mecz/);
    const text = screen.getByRole('region', { name: 'Rozpocząć nowy mecz?' }).textContent;
    expect(text).toMatch(/Bieżący mecz.*zdarzenia: 2.*Zostanie jako poprzedni/);
    expect(text).toMatch(/Dawny rywal, 03\.02\.2026.*Zniknie z przeglądarki/);
    click('Zapisz bieżący do pliku');
    click('Zapisz kopię do pliku');
    expect(exported).toEqual([
      expect.stringMatching(/^vbstat-mecz-/),
      expect.stringMatching(/^vbstat-poprzedni-mecz-/),
    ]);
    click('Anuluj');
    // Formularz zostaje wypełniony, a jego anulowanie też nic nie zmienia.
    expect(input('Data meczu').value).toBe('2026-12-20');
    click('Anuluj');
    expect(button('Wróć do rejestrowania')).toBeTruthy();
    expect(stored()).toEqual(before);
  });

  it('pusty mecz nie wypiera kopii, w której coś jest', () => {
    const previous = played();
    savePreviousMatch(previous);
    openNew({ ...newMatch([1]), date: '2026-12-01' });
    type('Data meczu', '2026-12-20');
    click(/Rozpocznij mecz/);
    expect(screen.getByText(/nie zostanie zachowany/)).toBeTruthy();
    click('Rozpocznij nowy mecz');
    expect(loadMatch().match!.date).toBe('2026-12-20');
    expect(loadPreviousMatch()).toEqual(previous);
  });
});

describe('dane meczu', () => {
  it('datę i przeciwnika zapisuje, a o niezgodnościach tylko ostrzega', () => {
    const match = played();
    open(match);
    expect(screen.getByText('Ten mecz nie ma daty')).toBeTruthy();
    type('Data meczu', '2026-07-01');
    type(/Przeciwnik/, 'AZS');
    expect(screen.getByText(/Tomek K\. \(do 30\.06\.2026\),\s*zdarzenia: 1/)).toBeTruthy();
    expect(screen.getByText('Marek S.: w drużynie 61, w meczu 16')).toBeTruthy();
    expect(loadMatch().match).toEqual(match);
    click('Zapisz mimo to');
    expect(loadMatch().match).toEqual({ ...match, date: '2026-07-01', opponent: 'AZS' });
  });

  it('anulowanie zmian niczego nie zapisuje, a mecz bez daty działa dalej', () => {
    open(played());
    const before = stored();
    type('Data meczu', '2026-07-01');
    click('Anuluj');
    expect(input('Data meczu').value).toBe('');
    expect(stored()).toEqual(before);
    click('Zapisz dane');
    expect(loadMatch().match!.date).toBeNull();
  });

  it('przejście tam i z powrotem nie gubi szkicu, ustawienia seta ani miejsca w filmie', async () => {
    const recording = createRecording('Mecz', { kind: 'youtube', videoId: 'abcdefghijk' });
    saveTeamData(teamData());
    saveMatch(matchOf([addRecording(serve(newSet(), 1), recording)], [1, 2, 3, 4, 5, 6]));
    renderMatch();
    const player = await playerReady();
    act(() => player.playVideo());
    player.time = 77;
    click(/Wstaw akcję przed akcją 1/);
    click(/Marek S\./);
    click('Zagrywka');
    click('Udana');
    click('Dodaj do szkicu');
    click('Konfiguracja seta');
    const reception = () =>
      within(document.querySelector<HTMLElement>('.set-form')!).getByRole('button', {
        name: 'Przyjęcie',
      });
    fireEvent.click(reception());

    click('Dane meczu');
    expect(player.playerState).toBe(2);
    click('Nowy mecz');
    click('Anuluj');
    click('Wróć do rejestrowania');
    await act(async () => {});
    expect(screen.getByText(/Zdarzenia w szkicu: 1/)).toBeTruthy();
    expect(reception().className).toContain('selected');
    expect([FakePlayer.all.length, player.time, player.playerState]).toEqual([1, 77, 2]);
  });
});

describe('import meczu z nieznaną drużyną', () => {
  it('zachowuje wszystkie dane i ID, nie łączy po nazwie i mówi o ograniczeniu', async () => {
    open(played());
    const teams = localStorage.getItem(TEAMS_KEY);
    // Ta sama nazwa drużyny, ale inne ID.
    const foreign: Match = {
      ...played(),
      team: { id: newId(), name: startingTeam.name },
      date: '2026-03-04',
      opponent: 'AZS',
    };
    fireEvent.change(screen.getByLabelText('Plik z meczem'), {
      target: { files: [new File([serializeMatch(foreign)], 'mecz.json')] },
    });
    const box = await screen.findByRole('region', { name: 'Wczytać mecz z pliku?' });
    expect(box.textContent).toMatch(/nie ma na liście w tej przeglądarce/);
    click('Wczytaj mecz');
    await waitFor(() => expect(loadMatch().match).toEqual(foreign));
    expect(localStorage.getItem(TEAMS_KEY)).toBe(teams);
    click('Konfiguruj skład');
    expect(visible(screen.getAllByText(/nie można\s+dodać nowych osób/))).toHaveLength(1);
    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
  });
});
