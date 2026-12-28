// @vitest-environment jsdom
// Ekran drużyn i zawodników (KONCEPCJA, punkt 4.2).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/app/App';
import { createStartingTeamData, startingTeam } from '../src/data/startingTeam';
import {
  addMembers,
  isPlayerInMatch,
  periodsOverlap,
  removeMember,
  removeTeam,
  setPeriods,
  sharedNumbers,
  teamMembers,
} from '../src/domain/teamEdits';
import type { Period } from '../src/domain/teamEdits';
import { rosterChoices, teamPlayers } from '../src/domain/teams';
import { serializeMatch } from '../src/storage/matchFormat';
import { loadMatch, saveMatch, savePreviousMatch } from '../src/storage/matchStorage';
import { loadTeamData, saveTeamData, TEAMS_FORMAT_VERSION, TEAMS_KEY } from '../src/storage/teamStorage';
import type { TeamData } from '../src/types';
import { nextDay } from '../src/utils/dates';
import { newId } from '../src/utils/ids';
import type { Id } from '../src/utils/ids';
import { countTeams, findPeriodProblem } from '../src/utils/teamText';
import { installFakeYouTube } from './fakeYouTube';
import { matchOf, newSet, P, serve } from './helpers';

const TEAM = startingTeam.id;
const CUP = newId();
const TODAY = '2026-12-24';

const period = (number: number, from: string | null, to: string | null): Period => ({ number, from, to });

// Drużyna początkowa i turniejowa, w której gra też Tomek K. z innym numerem.
function twoTeams(): TeamData {
  const start = createStartingTeamData();
  return addMembers(
    { ...start, teams: [...start.teams, { id: CUP, name: 'Turniej', isArchived: false }] },
    CUP,
    [{ playerId: P(2), name: '', number: 17 }],
    null
  );
}

const member = (data: TeamData, id: Id, teamId = TEAM) =>
  teamMembers(data, teamId, TODAY).find(({ player }) => player.id === id);

describe('okresy przynależności', () => {
  it.each([
    ['ten sam dzień końca i początku', period(1, null, '2026-06-30'), period(2, '2026-06-30', null), true],
    ['następny dzień', period(1, null, '2026-06-30'), period(2, '2026-07-01', null), false],
    ['nieznany początek i trwający okres', period(1, null, null), period(2, '2026-07-01', null), true],
    ['dwa nieznane początki', period(1, null, '2020-01-01'), period(2, null, '2026-07-01'), true],
    ['jeden wewnątrz drugiego', period(1, '2026-01-01', '2026-12-31'), period(2, '2026-05-01', '2026-05-02'), true],
  ])('%s', (_, a, b, expected) => {
    expect(periodsOverlap(a, b)).toBe(expected);
    expect(periodsOverlap(b, a)).toBe(expected);
    expect(findPeriodProblem([a, b]) !== null).toBe(expected);
  });

  it('nie zapisuje końca przed początkiem', () => {
    expect(findPeriodProblem([period(1, '2026-07-01', '2026-06-30')])).toMatch(/przed początkiem/);
  });

  it('zmiana numeru daje w każdym dniu dokładnie jeden numer', () => {
    const data = setPeriods(createStartingTeamData(), TEAM, P(1), [
      period(16, null, '2026-06-30'),
      period(99, '2026-07-01', null),
    ]);
    const numberOn = (day: string) => teamPlayers(data, TEAM, day).find(({ id }) => id === P(1))?.number;
    expect([numberOn('2020-01-01'), numberOn('2026-06-30'), numberOn('2026-07-01')]).toEqual([16, 16, 99]);
  });

  it('znana data końca ogranicza wybór, także przy nieznanym początku', () => {
    const data = setPeriods(createStartingTeamData(), TEAM, P(1), [period(16, null, '2026-06-30')]);
    const match = { ...matchOf([newSet()], []), date: '2026-07-01' };
    const ids = (date: string) => rosterChoices({ ...match, date }, data).map(({ id }) => id);
    expect(ids('2026-06-30')).toContain(P(1));
    expect(ids('2026-07-01')).not.toContain(P(1));
    // Zawodnik, który jest już w meczu, zostaje w nim.
    const played = { ...matchOf([serve(newSet(), 1)], [1]), date: '2026-07-01' };
    expect(rosterChoices(played, data).filter(({ isActive }) => isActive)).toEqual(played.players);
  });

  it('dzieli zawodników na obecnych, byłych i zarchiwizowanych', () => {
    let data = createStartingTeamData();
    data = setPeriods(data, TEAM, P(1), [period(16, null, '2026-12-23')]);
    data = setPeriods(data, TEAM, P(2), [period(7, null, '2026-12-24')]);
    data = setPeriods(data, TEAM, P(3), [period(12, '2027-02-01', null), period(1, null, '2025-01-01')]);
    data = { ...data, players: data.players.map((p) => ({ ...p, isArchived: p.id === P(4) })) };
    expect([1, 2, 3, 4].map((place) => member(data, P(place))!.group)).toEqual([
      'former',
      'current',
      'current',
      'archived',
    ]);
    expect(member(data, P(3))!.shown.number).toBe(12);
  });

  it('powtórzony numer liczy się tylko w nakładających się okresach tej samej drużyny', () => {
    const start = twoTeams();
    const names = (data: TeamData, since?: string) =>
      sharedNumbers(data, TEAM, P(1), since).map(({ player }) => player.name);
    // Numer 17 ma Tomek K., ale w innej drużynie.
    expect(names(setPeriods(start, TEAM, P(1), [period(17, null, null)]))).toEqual([]);
    const same = setPeriods(start, TEAM, P(1), [period(7, null, null)]);
    expect(names(same)).toEqual(['Tomek K.']);
    const later = setPeriods(same, TEAM, P(2), [period(7, null, '2026-06-30')]);
    expect(names(later)).toEqual(['Tomek K.']);
    expect(names(later, TODAY)).toEqual([]);
    expect(names(setPeriods(later, TEAM, P(1), [period(7, '2026-07-01', null)]))).toEqual([]);
  });

  it('daty i odmiana', () => {
    expect([nextDay('2026-12-31'), nextDay('2028-02-28'), nextDay('2026-03-28')]).toEqual([
      '2027-01-01',
      '2028-02-29',
      '2026-03-29',
    ]);
    expect([1, 2, 5, 12, 22].map(countTeams)).toEqual([
      '1 drużyna',
      '2 drużyny',
      '5 drużyn',
      '12 drużyn',
      '22 drużyny',
    ]);
  });
});

describe('usuwanie', () => {
  it('z jednej z dwóch drużyn usuwa tylko przynależność', () => {
    const data = removeMember(twoTeams(), CUP, P(2));
    expect(member(data, P(2), CUP)).toBeUndefined();
    expect(member(data, P(2))!.shown.number).toBe(7);
    const without = removeMember(data, TEAM, P(2));
    expect(without.players.some(({ id }) => id === P(2))).toBe(false);
    expect(without.memberships.some(({ playerId }) => playerId === P(2))).toBe(false);
  });

  it('usunięcie drużyny zostawia zawodników i inne drużyny', () => {
    const data = removeTeam(twoTeams(), CUP);
    expect(data).toEqual(createStartingTeamData());
  });

  it('mecz wskazuje na zawodnika także przez ustawienie i kroki cofania', () => {
    const match = matchOf([newSet()], []);
    expect([isPlayerInMatch(match, P(3)), isPlayerInMatch(match, P(12))]).toEqual([true, false]);
  });
});

describe('ekran', () => {
  const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
  const click = (name: string | RegExp) => fireEvent.click(button(name));
  const type = (element: HTMLElement, value: string) =>
    fireEvent.change(element, { target: { value } });
  const saved = () => loadTeamData().data;
  const rowNames = () =>
    [...document.querySelectorAll('.teams-screen .team-table tbody th')].map((cell) => cell.textContent);
  const played = () => matchOf([serve(newSet({ lineup: null }), 1)], [1]);

  function openTeams(data = createStartingTeamData(), match = played()) {
    saveTeamData(data);
    saveMatch(match);
    render(<App />);
    click(/Drużyny i zawodnicy/);
  }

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

  it('zmiana nazwy i numeru nie rusza bieżącego meczu', () => {
    openTeams();
    const before = loadMatch().match;
    click('Edytuj: Marek S.');
    expect(screen.getByText(/Bieżący mecz zachowa nazwę i numer/)).toBeTruthy();
    type(screen.getByLabelText(/Nazwa, wspólna/), '  Marek Sowa ');
    type(screen.getByLabelText('Numer'), '1');
    click('Zapisz zmiany');
    expect(rowNames()[0]).toBe('Marek Sowa');
    expect(member(saved(), P(1))).toMatchObject({
      player: { id: P(1), name: 'Marek Sowa' },
      shown: { number: 1, from: null, to: null },
    });
    expect(loadMatch().match).toEqual(before);
    click('Menu');
    click('Wróć do meczu');
    expect(document.querySelector('.event-player')!.textContent).toContain('Marek S.');
  });

  it('odejście przenosi na listę byłych, a powrót to nowy okres', () => {
    openTeams();
    click('Edytuj: Filip N.');
    type(screen.getByLabelText('Do (włącznie)'), '2020-06-30');
    click('Zapisz zmiany');
    expect(screen.getByText('Zapisano „Filip N.”. Jest teraz na liście „Byli”.')).toBeTruthy();
    expect(rowNames()).not.toContain('Filip N.');
    click('Byli (1)');
    click('Edytuj: Filip N.');
    click('＋ Dodaj okres');
    expect(screen.getAllByLabelText<HTMLInputElement>('Od')[0].value).toBe('2020-07-01');
    type(screen.getAllByLabelText('Numer')[0], '66');
    click('Zapisz zmiany');
    expect(saved().memberships.filter(({ playerId }) => playerId === P(12))).toMatchObject([
      { number: 66, from: '2020-07-01', to: null },
      { number: 6, from: null, to: '2020-06-30' },
    ]);
  });

  it('nakładających się okresów i złych danych nie zapisuje', () => {
    openTeams();
    const before = saved();
    click('Edytuj: Filip N.');
    click('＋ Dodaj okres');
    click('Zapisz zmiany');
    expect(screen.getByRole('alert').textContent).toMatch(/Okresy nakładają się/);
    type(screen.getAllByLabelText('Numer')[0], 'x');
    click('Zapisz zmiany');
    expect(screen.getByRole('alert').textContent).toMatch(/Numer musi/);
    type(screen.getByLabelText(/Nazwa, wspólna/), ' ');
    click('Zapisz zmiany');
    expect(screen.getByRole('alert').textContent).toMatch(/Podaj nazwę/);
    expect(saved()).toEqual(before);
  });

  it('powtórzony numer ostrzega, ale zapis działa', () => {
    openTeams();
    click('Edytuj: Marek S.');
    type(screen.getByLabelText('Numer'), '7');
    expect(screen.getByText('Numer 7 ma też Tomek K.')).toBeTruthy();
    click('Zapisz zmiany');
    expect(member(saved(), P(1))!.shown.number).toBe(7);
    expect(screen.getByText('Numer 7: Marek S., Tomek K.')).toBeTruthy();
  });

  it('niezapisanych zmian nie porzuca bez zgody', () => {
    openTeams();
    click('Edytuj: Marek S.');
    type(screen.getByLabelText('Numer'), '55');
    vi.mocked(window.confirm).mockReturnValue(false);
    click('Edytuj: Tomek K.');
    click('Anuluj');
    expect(screen.getByLabelText<HTMLInputElement>('Numer').value).toBe('55');
    // Wyjście do menu niczego nie gubi, więc o nic nie pyta.
    vi.mocked(window.confirm).mockClear();
    click('Menu');
    click(/Drużyny i zawodnicy/);
    expect(window.confirm).not.toHaveBeenCalled();
    expect(screen.getByLabelText<HTMLInputElement>('Numer').value).toBe('55');
  });

  it('archiwizacja i przywrócenie nie zmieniają meczu ani okresów', () => {
    openTeams();
    const match = loadMatch().match;
    click('Edytuj: Marek S.');
    const form = () => within(screen.getByRole('region', { name: 'Edycja: Marek S.' }));
    click('Archiwizuj we wszystkich drużynach');
    // Tylko jedna drużyna, więc nie ma o co pytać.
    expect(window.confirm).not.toHaveBeenCalled();
    expect(rowNames()).not.toContain('Marek S.');
    expect(member(saved(), P(1))).toMatchObject({ group: 'archived', shown: { number: 16 } });
    // Archiwum drużyny: znika z listy, ale da się ją pokazać i przywrócić.
    click('Archiwizuj');
    expect(saved().teams[0].isArchived).toBe(true);
    click('Przywróć z archiwum');
    click('Zarchiwizowani (1)');
    click('Edytuj: Marek S.');
    fireEvent.click(form().getByRole('button', { name: 'Przywróć z archiwum' }));
    expect(saved()).toEqual(createStartingTeamData());
    expect(loadMatch().match).toEqual(match);
  });

  it('zawodnika z kilku drużyn archiwizuje po zgodzie, a „Cofnij” go przywraca', () => {
    openTeams(twoTeams());
    vi.mocked(window.confirm).mockReturnValue(false);
    click('Edytuj: Tomek K.');
    type(screen.getByLabelText('Numer'), '8');
    click('Archiwizuj we wszystkich drużynach');
    const question = vi.mocked(window.confirm).mock.calls[0][0];
    expect(question).toContain('„Moja drużyna”, „Turniej”');
    expect(question).toContain('polu „Do”');
    // Odmowa niczego nie zmienia, także w otwartym formularzu.
    expect(saved()).toEqual(twoTeams());
    expect(screen.getByLabelText<HTMLInputElement>('Numer').value).toBe('8');

    vi.mocked(window.confirm).mockReturnValue(true);
    click('Archiwizuj we wszystkich drużynach');
    expect([member(saved(), P(2))!.group, member(saved(), P(2), CUP)!.group]).toEqual([
      'archived',
      'archived',
    ]);
    expect(screen.getByText(/w każdej z jego drużyn/)).toBeTruthy();
    click('Cofnij');
    expect(saved()).toEqual(twoTeams());
    expect(screen.queryByRole('button', { name: 'Cofnij' })).toBeNull();
    expect(rowNames()).toContain('Tomek K.');
  });

  it('drużynę turniejową składa ze znanych i nowych osób', () => {
    openTeams();
    click('＋ Nowa drużyna');
    type(screen.getByLabelText('Nazwa nowej drużyny'), 'Turniej');
    click('Utwórz');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tomek K.' }));
    type(screen.getByLabelText('Numer: Tomek K.'), '17');
    type(screen.getByLabelText('Nazwa'), 'Igor T.');
    type(screen.getByLabelText('Numer'), '17');
    // Niedopisana osoba nie przepada po cichu.
    click('Dodaj zawodników (1)');
    expect(screen.getByRole('alert').textContent).toMatch(/Najpierw kliknij „Dopisz”/);
    click('Dopisz');
    expect(screen.getByText('Numer 17: Igor T. i Tomek K.')).toBeTruthy();
    click('Dodaj zawodników (2)');
    expect(rowNames()).toEqual(['Igor T.', 'Tomek K.']);
    const cup = saved().teams[1];
    expect(cup.name).toBe('Turniej');
    expect(member(saved(), P(2), cup.id)!.shown).toMatchObject({ number: 17, from: null, to: null });
    expect(member(saved(), P(2))!.shown.number).toBe(7);
    expect(saved().players).toHaveLength(15);
  });

  it('przy tej samej nazwie pyta, czy to ta sama osoba', () => {
    openTeams(twoTeams());
    click(/^Turniej/);
    const add = () => {
      type(screen.getByLabelText('Nazwa'), ' marek  s. ');
      type(screen.getByLabelText('Numer'), '30');
      click('Dopisz');
    };
    click('＋ Dodaj zawodników');
    add();
    click('Tak: Moja drużyna, nr 16');
    expect(screen.getByLabelText<HTMLInputElement>('Numer: Marek S.').value).toBe('30');
    add();
    click('Nie, to ktoś inny');
    click('Dodaj zawodników (2)');
    const namesakes = saved().players.filter(({ name }) => /marek/i.test(name));
    expect(new Set(namesakes.map(({ id }) => id)).size).toBe(2);
    expect(member(saved(), P(1), CUP)!.shown.number).toBe(30);
  });

  it('osoba z archiwum wraca, a nie powstaje drugi raz', () => {
    const data = twoTeams();
    data.players[0].isArchived = true;
    openTeams(data);
    click(/^Turniej/);
    click('＋ Dodaj zawodników');
    expect(screen.queryByRole('checkbox', { name: 'Marek S.' })).toBeNull();
    type(screen.getByLabelText('Nazwa'), 'Marek S.');
    type(screen.getByLabelText('Numer'), '30');
    click('Dopisz');
    click(/wróci z archiwum/);
    click('Dodaj zawodników (1)');
    expect(saved().players).toHaveLength(14);
    expect(member(saved(), P(1), CUP)).toMatchObject({ group: 'current', shown: { number: 30 } });
  });

  it('usuwanie: blokada w bieżącym meczu, poza nim ostrzeżenie i propozycja archiwizacji', () => {
    savePreviousMatch(matchOf([newSet({ lineup: null })], [12]));
    openTeams();
    click('Edytuj: Marek S.');
    expect(button('Usuń na stałe').disabled).toBe(true);
    expect(screen.getByText(/jest w bieżącym meczu/)).toBeTruthy();
    click('Edytuj: Filip N.');
    click('Usuń na stałe');
    const box = within(screen.getByRole('alertdialog'));
    expect(box.getByText(/nie widzi meczów zapisanych w plikach/)).toBeTruthy();
    expect(box.getByText(/w kopii poprzedniego meczu/)).toBeTruthy();
    fireEvent.click(box.getByRole('button', { name: 'Archiwizuj zamiast usuwać' }));
    expect(member(saved(), P(12))!.group).toBe('archived');
    click('Zarchiwizowani (1)');
    click('Edytuj: Filip N.');
    click('Usuń na stałe');
    click('Tak, usuń na stałe');
    expect(saved().players.some(({ id }) => id === P(12))).toBe(false);
  });

  it('drużyny z bieżącego meczu nie usuwa, inną tylko po potwierdzeniu', () => {
    openTeams(twoTeams());
    expect(button('Usuń').disabled).toBe(true);
    click(/^Turniej/);
    click('Usuń');
    expect(saved().teams).toHaveLength(2);
    click('Tak, usuń na stałe');
    expect(saved()).toEqual(createStartingTeamData());
  });

  it('import meczu nie zmienia listy drużyn', async () => {
    const data = twoTeams();
    data.players[0].name = 'Aktualna Nazwa';
    openTeams(data);
    click('Menu');
    click('Wróć do meczu');
    const match = { ...played(), id: newId(), team: { id: newId(), name: 'Nieznana' } };
    click('Dane meczu');
    fireEvent.change(screen.getByLabelText('Plik z meczem'), {
      target: { files: [new File([serializeMatch(match)], 'mecz.json')] },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Wczytaj mecz' }));
    await screen.findByText(/Wczytano mecz/);
    await waitFor(() => expect(loadMatch().match).toEqual(match));
    expect(saved()).toEqual(data);
  });

  it('przejmuje zmiany z innej karty, a zapisu z nowszej wersji nie rusza', () => {
    openTeams();
    const send = (newValue: string) =>
      act(() => {
        localStorage.setItem(TEAMS_KEY, newValue);
        window.dispatchEvent(new StorageEvent('storage', { key: TEAMS_KEY, newValue }));
      });
    send(JSON.stringify({ formatVersion: TEAMS_FORMAT_VERSION, data: twoTeams() }));
    expect(button(/^Turniej/)).toBeTruthy();
    const newer = JSON.stringify({ formatVersion: TEAMS_FORMAT_VERSION + 1, data: {} });
    send(newer);
    expect(screen.getByRole('alert').textContent).toMatch(/nowsza wersja/);
    expect(screen.queryByRole('button', { name: '＋ Nowa drużyna' })).toBeNull();
    expect(localStorage.getItem(TEAMS_KEY)).toBe(newer);
  });

  it.each([
    ['na telefonie formularz jest od góry, a potem wraca miejsce na liście', true, 0],
    ['na komputerze strona się nie przewija', false, 640],
  ])('%s', (_, isPhone, atForm) => {
    vi.stubGlobal('matchMedia', () => ({ matches: isPhone }));
    openTeams();
    const page = document.documentElement;
    page.scrollTop = 640;
    click('Edytuj: Marek S.');
    expect(page.scrollTop).toBe(atForm);
    click('Anuluj');
    expect(page.scrollTop).toBe(640);
    page.scrollTop = 0;
    vi.unstubAllGlobals();
  });
});
