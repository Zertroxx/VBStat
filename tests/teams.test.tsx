// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStartingTeamData, startingTeam } from '../src/data/startingTeam';
import { rosterChoices, teamPlayers, togglePlayer } from '../src/domain/teams';
import { FORMAT_VERSION, readMatch, serializeMatch } from '../src/storage/matchFormat';
import { loadMatch, saveMatch, STORAGE_KEY, upgradeBackupKey } from '../src/storage/matchStorage';
import {
  loadTeamData,
  TEAMS_BACKUP_KEY,
  TEAMS_FORMAT_VERSION,
  TEAMS_KEY,
} from '../src/storage/teamStorage';
import type { Match, TeamData } from '../src/types';
import { isDate } from '../src/utils/dates';
import { newId } from '../src/utils/ids';
// Mecz zapisany aplikacją z wersją 4. Zawodnik nr 9 ma zdarzenie, ale jest poza składem.
import version4 from './fixtures/match-v4.json';
import { installFakeYouTube } from './fakeYouTube';
import { renderMatch, matchOf, newMatch, newSet, P, serve } from './helpers';

const [OTHER_TEAM, ANNA, EWA] = [newId(), newId(), newId()];

// Anna gra w dwóch drużynach, a do drugiej wróciła po przerwie z nowym numerem.
const data: TeamData = {
  teams: [
    { ...startingTeam, isArchived: false },
    { id: OTHER_TEAM, name: 'Turniejowa', isArchived: false },
  ],
  players: [
    { id: ANNA, name: 'Anna K.', isArchived: false },
    { id: EWA, name: 'Ewa L.', isArchived: false },
  ],
  memberships: [
    { playerId: ANNA, teamId: startingTeam.id, number: 5, from: null, to: null },
    { playerId: ANNA, teamId: OTHER_TEAM, number: 21, from: '2026-09-01', to: null },
    { playerId: ANNA, teamId: OTHER_TEAM, number: 20, from: '2025-01-01', to: '2025-06-30' },
    { playerId: EWA, teamId: OTHER_TEAM, number: 3, from: '2026-01-01', to: '2026-10-31' },
  ],
};
const saveTeams = (value: TeamData, formatVersion = TEAMS_FORMAT_VERSION) =>
  localStorage.setItem(TEAMS_KEY, JSON.stringify({ formatVersion, data: value }));
const names = (teamId: typeof OTHER_TEAM, day: string | null, source = data) =>
  teamPlayers(source, teamId, day).map(({ name, number }) => `${number} ${name}`);

beforeEach(() => {
  localStorage.clear();
  installFakeYouTube();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('przynależność do drużyny', () => {
  it('ta sama osoba ma w każdej drużynie inny numer', () => {
    expect(names(startingTeam.id, '2026-12-24')).toEqual(['5 Anna K.']);
    expect(names(OTHER_TEAM, '2026-10-01')).toEqual(['21 Anna K.', '3 Ewa L.']);
  });

  it('liczy się dzień meczu, razem z pierwszym i ostatnim dniem', () => {
    expect(names(OTHER_TEAM, '2025-06-30')).toEqual(['20 Anna K.']);
    expect(names(OTHER_TEAM, '2025-07-01')).toEqual([]);
    expect(names(OTHER_TEAM, '2026-01-01')).toEqual(['3 Ewa L.']);
    expect(names(OTHER_TEAM, '2026-10-31')).toContain('3 Ewa L.');
    expect(names(OTHER_TEAM, '2026-11-01')).toEqual(['21 Anna K.']);
  });

  it('bez daty meczu pokazuje wszystkich, z najnowszym numerem', () => {
    expect(names(OTHER_TEAM, null)).toEqual(['21 Anna K.', '3 Ewa L.']);
  });

  it('zarchiwizowany zawodnik znika z wyboru', () => {
    const archived = {
      ...data,
      players: data.players.map((player) => ({ ...player, isArchived: player.id === EWA })),
    };
    expect(names(OTHER_TEAM, null, archived)).toEqual(['21 Anna K.']);
  });
});

describe('skład meczowy', () => {
  it('nie zmienia się po zmianie nazwy, numeru, drużyny ani po archiwizacji', () => {
    const match = matchOf([serve(newSet(), 1)], [1, 2]);
    const changed = createStartingTeamData();
    changed.players[0] = { ...changed.players[0], name: 'Nowe Nazwisko', isArchived: true };
    changed.memberships[0] = { ...changed.memberships[0], number: 99 };
    changed.memberships[1] = { ...changed.memberships[1], teamId: newId() };
    const active = (source: TeamData) =>
      rosterChoices(match, source)
        .filter((player) => player.isActive)
        .map(({ id, number, name }) => [id, number, name])
        .toSorted();
    expect(active(changed)).toEqual(active(createStartingTeamData()));
    expect(active(changed)).toContainEqual([P(1), 16, 'Marek S.']);
  });

  it('usunięcie i ponowne dodanie zawodnika', () => {
    const match = matchOf([serve(newSet(), 1)], [1, 2, 8]);
    const toggle = (current: Match, place: number) =>
      togglePlayer(
        current,
        rosterChoices(current, createStartingTeamData()).find(({ id }) => id === P(place))!
      );
    // Zawodnik ze zdarzeniami zostaje w meczu jako nieaktywny, a bez nich znika.
    const without = toggle(toggle(match, 1), 8);
    expect(without.players).toEqual([{ ...match.players[0], isActive: false }, match.players[1]]);
    expect(toggle(toggle(without, 1), 8)).toEqual(match);
  });
});

describe('aktualizacja z wersji 4', () => {
  it('kopiuje nazwiska i numery, także zawodnika poza składem, i niczego nie zmyśla', () => {
    const raw = JSON.stringify(version4);
    localStorage.setItem(STORAGE_KEY, raw);
    const { match, notice } = loadMatch();
    expect(notice).toBeNull();
    expect(match).toMatchObject({ team: startingTeam, date: null, opponent: null });
    // Dochodzi tylko system gry (wersja 9), także w krokach cofania, i role (wersja 10).
    const withoutNew = JSON.stringify(match!.sets)
      .replaceAll('"gameSystem":"full_5_1",', '')
      .replaceAll('"roles":{},', '');
    expect(JSON.parse(withoutNew)).toEqual(version4.match.sets);
    expect(match!.id).toBe(version4.match.id);
    expect(match!.players.map(({ number, name, isActive }) => [number, name, isActive])).toEqual([
      [16, 'Marek S.', true],
      [7, 'Tomek K.', true],
      [12, 'Paweł W.', true],
      [4, 'Kuba M.', true],
      [9, 'Michał P.', true],
      [3, 'Bartek L.', true],
      [11, 'Adam R.', true],
      [2, 'Kamil D.', false],
    ]);
    expect(localStorage.getItem(upgradeBackupKey(4))).toBe(raw);
  });
});

describe('zapis danych meczu', () => {
  it('odczytuje drużynę, datę, przeciwnika i skład bez zmian', () => {
    const match = { ...newMatch([1]), date: '2026-12-24', opponent: 'Rywal' };
    expect(readMatch(serializeMatch(match))).toMatchObject({ match, skipped: 0 });
  });

  it('uszkodzone dane pomija i zgłasza, ale mecz otwiera', () => {
    const match = { ...newMatch([1]), date: '2026-02-30', opponent: 7, team: null };
    const players = [...match.players, { id: 'x' }];
    const raw = JSON.stringify({ formatVersion: FORMAT_VERSION, match: { ...match, players } });
    const result = readMatch(raw);
    expect(result).toMatchObject({ skipped: 4, match: { date: null, opponent: null } });
  });

  it('rozpoznaje daty', () => {
    expect(['2026-12-24', '2028-02-29'].every(isDate)).toBe(true);
    expect(['2026-02-29', '24.12.2026', '2026-13-01', '', null].some(isDate)).toBe(false);
  });
});

describe('zapis drużyn', () => {
  it('pierwsze uruchomienie zapisuje drużynę początkową, a kolejne ją czyta', () => {
    expect(loadTeamData()).toEqual({ data: createStartingTeamData(), canSave: true, notice: null });
    expect(localStorage.getItem(TEAMS_KEY)).toContain('Marek S.');
    saveTeams(data);
    expect(loadTeamData().data).toEqual(data);
  });

  it.each(['{', 'null', '{"formatVersion":1,"data":{"teams":[]}}'])(
    'nieczytelny zapis %s trafia do kopii',
    (raw) => {
      localStorage.setItem(TEAMS_KEY, raw);
      const loaded = loadTeamData();
      expect(loaded.data).toEqual(createStartingTeamData());
      expect(loaded.notice).toMatch(/Kopia uszkodzonego zapisu/);
      expect(localStorage.getItem(TEAMS_BACKUP_KEY)).toBe(raw);
    }
  );

  it('zapisu z nowszej wersji nie nadpisuje', () => {
    saveTeams(data, TEAMS_FORMAT_VERSION + 1);
    const raw = localStorage.getItem(TEAMS_KEY);
    expect(loadTeamData()).toMatchObject({ data: createStartingTeamData(), canSave: false });
    expect(localStorage.getItem(TEAMS_KEY)).toBe(raw);
  });
});

describe('aplikacja', () => {
  const header = () => document.querySelector('.match-info')!.textContent;
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  it('nowy mecz bierze zawodników z zapisanych drużyn, a nie z kodu', () => {
    saveTeams({ ...data, teams: data.teams.toReversed() });
    renderMatch();
    expect(header()).toBe('TurniejowaData nieuzupełniona · Set 1');
    click('Konfiguruj skład');
    expect(screen.getByRole('checkbox', { name: '#21Anna K.' })).toBeTruthy();
    expect(screen.queryByText('Marek S.')).toBeNull();
  });

  it('plik pokazuje właściwe nazwiska na komputerze, który ich nie zna', async () => {
    const match: Match = {
      ...matchOf([serve(newSet({ lineup: null }), 1)], []),
      team: { id: OTHER_TEAM, name: 'Turniejowa' },
      date: '2026-12-24',
      opponent: 'Rywal',
      players: [
        { id: P(1), name: 'Inne Nazwisko', number: 77, isActive: true },
        { id: ANNA, name: 'Anna K.', number: 21, isActive: true },
      ],
    };
    renderMatch();
    click('Dane meczu');
    fireEvent.change(screen.getByLabelText('Plik z meczem'), {
      target: { files: [new File([serializeMatch(match)], 'mecz.json')] },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Wczytaj mecz' }));
    await screen.findByText(/Wczytano mecz/);
    expect(header()).toBe('Turniejowa – Rywal24.12.2026 · Set 1');
    expect(screen.getByRole('button', { name: /Anna K\./ })).toBeTruthy();
    expect(document.querySelector('.event-player')!.textContent).toContain('Inne Nazwisko');
    expect(screen.queryByText('Marek S.')).toBeNull();
    await waitFor(() => expect(loadMatch().match).toEqual(match));
  });

  it('zawodnika ze zdarzeniami lub w ustawieniu nie da się odznaczyć, innego tak', () => {
    saveMatch(matchOf([serve(newSet({ lineup: null }), 1)], [1, 2]));
    renderMatch();
    click('Konfiguruj skład');
    const box = (name: RegExp) => screen.getByRole<HTMLInputElement>('checkbox', { name });
    expect([box(/Marek S\./).disabled, box(/Tomek K\./).disabled]).toEqual([true, false]);
    fireEvent.click(box(/Marek S\./));
    expect(box(/Marek S\./).checked).toBe(true);
    expect(screen.getByText(/Nie można odznaczyć tych/)).toBeTruthy();
    fireEvent.click(box(/Tomek K\./));
    expect(screen.queryByRole('button', { name: /Tomek K\./ })).toBeNull();
    expect(document.querySelector('.event-player')!.textContent).toContain('Marek S.');
    expect(screen.getByText('1 z 14 zawodników')).toBeTruthy();
    const list = within(document.querySelector<HTMLElement>('.checkbox-grid')!);
    expect(list.getAllByRole('checkbox')).toHaveLength(14);
  });
});
