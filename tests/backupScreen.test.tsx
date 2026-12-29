// @vitest-environment jsdom
// Ekran kopii zapasowej: kto go widzi, pobranie, podgląd pliku i odtworzenie.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountRole, Accounts } from '../src/account/accounts';
import App from '../src/app/App';
import { createStartingTeamData } from '../src/data/startingTeam';
import type { Backup } from '../src/database/remoteBackup';
import { addMembers, addTeam } from '../src/domain/teamEdits';
import { LAST_BACKUP_KEY } from '../src/storage/backupFile';
import { browserTeamsBackup } from '../src/storage/browserTeams';
import { serializeMatch } from '../src/storage/matchFormat';
import type { Match, TeamData } from '../src/types';
import { backupReminder, countPart, isBackupDue } from '../src/utils/backupText';
import { newId } from '../src/utils/ids';
import { fakeRemoteCompetitions } from './fakeRemoteCompetitions';
import { fakeRemoteBackup } from './fakeRemoteBackup';
import { fakeRemoteMatches } from './fakeRemoteMatches';
import { fakeRemoteSharing } from './fakeRemoteSharing';
import { fakeRemoteTeams } from './fakeRemoteTeams';
import { installFakeYouTube } from './fakeYouTube';
import { matchOf, newSet, serve } from './helpers';
import { createMemoryStores } from './memoryStores';

const [TEAM, TOMEK, OLA, STATS] = [newId(), newId(), newId(), newId()];
const TEAMS: TeamData = addMembers(
  addTeam({ teams: [], players: [], memberships: [] }, TEAM, 'Czerwoni'),
  TEAM,
  [{ playerId: TOMEK, name: 'Tomek', number: 7 }, { playerId: OLA, name: 'Ola', number: 3 }],
  '2026-09-01'
);
const matchWith = (opponent: string, date: string): Match => ({
  ...matchOf([serve(newSet(), 1)], [1, 2, 3, 4, 5, 6]), team: { id: TEAM, name: 'Czerwoni' }, date, opponent,
});
const [BIALI, ZIELONI] = [matchWith('Biali', '2026-11-22'), matchWith('Zieloni', '2026-12-13')];

const inBackup = (match: Match, updated_at: string) => ({
  id: match.id, document: JSON.parse(serializeMatch(match)) as unknown, revision: 1, is_shared: false, updated_at,
});
const BACKUP: Backup = {
  kind: 'vbstat-backup',
  backupVersion: 1,
  exportedAt: new Date(2027, 0, 10, 18, 5).toISOString(),
  teams: TEAMS.teams.map(({ id, name }) => ({ id, name, is_archived: false })),
  players: TEAMS.players.map(({ id, name }) => ({ id, name, is_archived: false, is_hidden: false })),
  memberships: TEAMS.memberships.map(({ playerId, teamId, number, from, to }) => ({
    id: newId(), player_id: playerId, team_id: teamId, number, starts_on: from, ends_on: to,
  })),
  matches: [
    inBackup(BIALI, new Date(2026, 10, 22, 20, 0).toISOString()),
    inBackup(ZIELONI, new Date(2026, 11, 28, 20, 14).toISOString()),
  ],
  statisticians: [{ user_id: STATS, team_id: TEAM }],
};

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string | RegExp) => fireEvent.click(button(name));
const settle = (time = 40) => act(async () => void (await new Promise((resolve) => setTimeout(resolve, time))));
const seen = (text: string | RegExp) => waitFor(() => expect(document.body.textContent).toMatch(text));

let files: { name: string; text: Promise<string> }[];

beforeEach(() => {
  // Stały dzień, inny niż daty w danych: dzisiejszą aplikacja pokazuje jako „dziś”.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 1, 1, 12, 0) });
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  installFakeYouTube();
  files = [];
  let latest: Promise<string>;
  URL.createObjectURL = vi.fn((blob: Blob) => {
    latest = blob.text();
    return 'blob:x';
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    files.push({ name: this.download, text: latest });
  });
});
afterEach(async () => {
  cleanup();
  await settle(0);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function open(
  role: AccountRole | null = { isAdmin: true, teams: [] },
  isSignedIn = true,
  browserTeams?: TeamData
) {
  const matches = fakeRemoteMatches();
  for (const match of [BIALI, ZIELONI]) {
    matches.server.rows.set(match.id, {
      text: serializeMatch(match), revision: 1, editor: null, updatedAt: '2026-12-28T20:14:00Z',
    });
  }
  const backup = fakeRemoteBackup(BACKUP);
  const teams = fakeRemoteTeams(TEAMS);
  const state = {
    account: isSignedIn ? { id: 'a', email: 'a@przyklad.pl', role } : null,
    notice: null,
  };
  const accounts: Accounts = {
    getState: () => state, subscribe: () => () => {}, signIn: async () => 'ok', signOut: () => {}, dismissNotice: () => {},
  };
  const memory = createMemoryStores();
  if (browserTeams) {
    memory.stores.teams.save(browserTeams);
  }
  render(
    <App
      stores={memory.stores}
      accounts={accounts}
      databaseTeams={teams.remote}
        databaseSharing={fakeRemoteSharing().remote} databaseCompetitions={fakeRemoteCompetitions().remote}
      databaseBackup={backup.remote}
      createSync={matches.createSync}
    />,
    { wrapper: StrictMode }
  );
  await settle();
  return { backup: backup.server, matches: matches.server, teams };
}

async function openScreen() {
  const servers = await open();
  click('Kopia zapasowa');
  await settle();
  return servers;
}

async function choose(content: unknown, name = 'kopia.json') {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  fireEvent.change(screen.getByLabelText('Plik kopii zapasowej'), {
    target: { files: [new File([text], name, { type: 'application/json' })] },
  });
  await settle();
}

// Po zrobieniu kopii zniknął Tomek i mecz z Białymi, a mecz z Zielonymi poprawiono.
function damage(server: Awaited<ReturnType<typeof open>>['backup']) {
  server.data.players = server.data.players.filter(({ id }) => id !== TOMEK);
  server.data.memberships = server.data.memberships.filter(({ player_id }) => player_id !== TOMEK);
  server.data.matches = [
    inBackup({ ...ZIELONI, sets: [serve(serve(newSet(), 1), 1)] }, new Date(2027, 0, 12, 21, 30).toISOString()),
  ];
}

describe('dostęp', () => {
  it('admin otwiera ekran z menu i wraca do niego', async () => {
    await openScreen();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Kopia zapasowa');
    await seen('W bazie: 1 drużyna, 2 zawodników, 2 mecze');
    click('Menu');
    await seen('Co chcesz zrobić?');
    expect(document.body.textContent).toContain('nie pobrano jeszcze kopii');
  });

  it.each([
    ['statystyk', { isAdmin: false, teams: ['Czerwoni'] }, true],
    ['konto o nieznanej roli', null, true],
    ['osoba bez logowania', null, false],
  ])('nie widzi go %s, także z adresu', async (_, role, isSignedIn) => {
    sessionStorage.setItem('vbstat:open-tab', '1');
    window.history.replaceState(null, '', '#kopia');
    await open(role, isSignedIn);
    await seen('Co chcesz zrobić?');
    expect(screen.queryByRole('button', { name: 'Kopia zapasowa' })).toBeNull();
    expect(screen.queryByText('Pobierz kopię')).toBeNull();
  });
});

describe('pobranie', () => {
  it('zapisuje całą bazę do pliku i zapamiętuje datę', async () => {
    const { backup } = await openScreen();
    click('Pobierz kopię');
    await seen('Pobrano kopię');
    expect(files).toHaveLength(1);
    expect(files[0].name).toMatch(/^vbstat-kopia-\d{4}-\d\d-\d\d-\d{4}\.json$/);
    expect(JSON.parse(await files[0].text)).toMatchObject({ kind: 'vbstat-backup', matches: backup.data.matches });
    expect(localStorage.getItem(LAST_BACKUP_KEY)).not.toBeNull();
    await seen(/Ostatnia kopia z tej przeglądarki: dziś, /);
  });

  it('bez internetu mówi o tym i niczego nie zapisuje', async () => {
    const { backup } = await openScreen();
    backup.refusal = 'offline';
    click('Pobierz kopię');
    await seen('Nie ma połączenia z bazą');
    expect(files).toHaveLength(0);
    expect(localStorage.getItem(LAST_BACKUP_KEY)).toBeNull();
  });
});

describe('niewysłane zmiany', () => {
  async function openWithUnsent() {
    const servers = await open();
    servers.matches.problem = 'Kłopot';
    click('Wróć do meczu');
    await settle();
    click('Błąd przeciwnika');
    await settle();
    click('Menu');
    click('Kopia zapasowa');
    await settle();
    click('Pobierz kopię');
    await screen.findByRole('alertdialog', { name: 'Nie wszystko jest jeszcze w bazie' });
    expect(files).toHaveLength(0);
    return servers;
  }

  it('najpierw wysyła, a potem pobiera', async () => {
    const { matches } = await openWithUnsent();
    matches.problem = null;
    const { saves } = matches;
    click('Wyślij i pobierz kopię');
    await seen('Pobrano kopię');
    expect(matches.saves).toBeGreaterThan(saves);
    expect(files).toHaveLength(1);
  });

  it('gdy nie da się wysłać, nie pobiera i zostawia wybór', async () => {
    await openWithUnsent();
    click('Wyślij i pobierz kopię');
    await seen('Nie udało się wysłać wszystkich zmian');
    expect(files).toHaveLength(0);
    click('Pobierz bez tych zmian');
    await seen('Pobrano kopię');
    expect(files).toHaveLength(1);
  });

  it('można zrezygnować', async () => {
    await openWithUnsent();
    click('Anuluj');
    expect(button('Pobierz kopię').disabled).toBe(false);
    expect(files).toHaveLength(0);
  });
});

describe('odtworzenie', () => {
  it('pokazuje, co doda i co się różni, a zapisuje dopiero po zgodzie', async () => {
    const { backup } = await openScreen();
    damage(backup);
    await choose(BACKUP);
    await seen('Co jest w pliku');
    expect(document.body.textContent).toContain('Kopia: 10.01.2027, 18:05 (kopia.json)');
    const cells = (name: string) =>
      within(screen.getByRole('row', { name: new RegExp(`^${name}`) })).getAllByRole('cell').map(({ textContent }) => textContent);
    expect(cells('Zawodnicy')).toEqual(['2', '1', '1', '0']);
    expect(cells('Okresy gry')).toEqual(['2', '1', '1', '0']);
    expect(cells('Mecze')).toEqual(['2', '1', '0', '1']);
    const items = (label: string) =>
      within(screen.getByRole('list', { name: label })).getAllByRole('listitem').map(({ textContent }) => textContent);
    expect(items('Zostanie dodane')).toEqual([
      'Zawodnik: TomekCzerwoni, nr 7, od 01.09.2026',
      'Mecz: Czerwoni – Biali, 22.11.2026sety: 1, zdarzenia: 1',
    ]);
    expect(items('Różni się')).toEqual([
      'Mecz: Czerwoni – Zieloni, 13.12.2026' +
        'w pliku: zmiana 28.12.2026, 20:14, sety: 1, zdarzenia: 1' +
        'w bazie: zmiana 12.01.2027, 21:30, sety: 1, zdarzenia: 2',
    ]);
    expect(backup.writes).toBe(0);

    click('Dodaj brakujące dane');
    await seen('Dane z kopii są w bazie');
    expect(document.body.textContent).toContain('Dodano: 1 zawodnika, 1 okres gry i 1 mecz.');
    expect(document.body.textContent).toContain('Różnią się od kopii: Mecz: Czerwoni – Zieloni');
    expect(backup.writes).toBe(1);

    // Drugi raz ten sam plik.
    click('Zamknij');
    await choose(BACKUP);
    await seen('Nie ma czego dodać');
    expect(backup.writes).toBe(1);
  });

  it('po odtworzeniu odświeża drużyny i prowadzi do listy meczów', async () => {
    const { backup, teams } = await openScreen();
    damage(backup);
    const load = vi.spyOn(teams.remote, 'load');
    await choose(BACKUP);
    click('Dodaj brakujące dane');
    await seen('Dane z kopii są w bazie');
    expect(load).toHaveBeenCalled();
    click('Przegląd meczów');
    await settle();
    expect(window.location.hash).toBe('#mecze');
  });

  it('rezygnacja niczego nie zapisuje', async () => {
    const { backup } = await openScreen();
    damage(backup);
    await choose(BACKUP);
    click('Anuluj');
    expect(button('Wybierz plik kopii')).toBeTruthy();
    expect(backup.writes).toBe(0);
  });

  it('inne dane drużyny, zawodnika i okresu pokazuje obok siebie', async () => {
    const { backup } = await openScreen();
    backup.data.teams[0].name = 'Nowi';
    backup.data.players[0].is_hidden = true;
    backup.data.memberships[0].number = 9;
    backup.data.players = backup.data.players.filter(({ id }) => id !== OLA);
    await choose(BACKUP);
    await seen('Różni się: zostanie wersja z bazy');
    for (const text of [
      'w bazie: Nowi',
      'w bazie: Tomek, ukryty przed oglądającymi',
      'w pliku: Czerwoni, nr 7, od 01.09.2026',
      'w bazie: Czerwoni, nr 9, od 01.09.2026',
    ]) {
      expect(document.body.textContent).toContain(text);
    }
  });

  it('mówi o przypisaniu, którego konta już nie ma', async () => {
    const { backup } = await openScreen();
    backup.data.statisticians = [];
    backup.accounts = [];
    await choose(BACKUP);
    await seen('Pominięte: 1 przypisanie statystyka');
  });

  it('brak odpowiedzi w trakcie zapisu to niepewny wynik', async () => {
    const { backup } = await openScreen();
    damage(backup);
    await choose(BACKUP);
    backup.refusal = 'uncertain';
    click('Dodaj brakujące dane');
    await seen('Nie wiadomo, czy dane się zapisały');
    expect(button('Wybierz plik kopii').disabled).toBe(false);
  });
});

describe('drużyny z przeglądarki', () => {
  const [SUN, CREAM, EWA] = [newId(), newId(), newId()];
  const member = { playerId: EWA, name: 'Ewa', number: 5 };
  const starting = createStartingTeamData();
  const withSun = addMembers(addTeam(starting, SUN, 'Słońce'), SUN, [member], null);
  const BROWSER = addMembers(addTeam(withSun, CREAM, 'Ciastka'), CREAM, [member], '2026-09-01');

  async function openWith(teams: TeamData) {
    const servers = await open(undefined, true, teams);
    click('Kopia zapasowa');
    await settle();
    return servers;
  }

  it('przechodzą do bazy po jednym potwierdzeniu, bez drużyny początkowej', async () => {
    const { backup, teams } = await openWith(BROWSER);
    await seen('Słońce, Ciastka (1 zawodnik)');
    click('Przenieś drużyny');
    await seen('Drużyny z tej przeglądarki');
    const list = within(screen.getByRole('list', { name: 'Zostanie dodane' }));
    expect(list.getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
      'Drużyna: Słońce',
      'Drużyna: Ciastka',
      expect.stringMatching(/^Zawodnik: EwaSłońce, nr 5, .*Ciastka, nr 5, od 01\.09\.2026$/),
    ]);
    expect(backup.writes).toBe(0);
    const load = vi.spyOn(teams.remote, 'load');
    click('Dodaj do bazy');
    await seen('Drużyny są w bazie');
    expect(document.body.textContent).toContain('Dodano: 2 drużyny, 1 zawodnika i 2 okresy gry.');
    expect(backup.writes).toBe(1);
    expect(load).toHaveBeenCalled();
    click('Drużyny i zawodnicy');
    await settle();
    expect(window.location.hash).toBe('#druzyny');
  });

  it.each([
    ['jest tylko drużyna początkowa', starting],
    ['wszystko jest już w bazie', TEAMS],
  ])('propozycji nie ma, gdy %s', async (_, teams) => {
    await openWith(teams);
    await seen('W bazie: 1 drużyna');
    expect(screen.queryByRole('button', { name: 'Przenieś drużyny' })).toBeNull();
  });

  it('drużyny z archiwum zostają w przeglądarce', () => {
    const teams = BROWSER.teams.map((team) => (team.id === SUN ? { ...team, isArchived: true } : team));
    const backup = browserTeamsBackup({ ...BROWSER, teams });
    expect(backup.teams.map(({ name }) => name)).toEqual(['Ciastka']);
    expect(backup.memberships).toHaveLength(1);
  });
});

describe('zły plik', () => {
  it.each([
    ['nie JSON', 'abc', 'To nie jest plik kopii'],
    ['null', 'null', 'To nie jest plik kopii'],
    ['inny JSON', { a: 1 }, 'To nie jest plik kopii'],
    ['plik meczu', serializeMatch(BIALI), 'To plik jednego meczu'],
    ['nowsza kopia', { ...BACKUP, backupVersion: 2 }, 'z nowszej wersji VBStat'],
    ['mecz w nowszym formacie', { ...BACKUP, matches: [{ ...BACKUP.matches[0], document: { ...(BACKUP.matches[0].document as object), formatVersion: 999 } }] }, 'z nowszej wersji VBStat'],
    ['bez zawodników', { ...BACKUP, players: undefined }, 'To nie jest plik kopii'],
    ['uszkodzony mecz', { ...BACKUP, matches: [{ ...BACKUP.matches[0], document: {} }] }, 'To nie jest plik kopii'],
  ])('%s', async (_, content, message) => {
    const { backup } = await openScreen();
    await choose(content);
    await seen(message);
    expect(screen.queryByText('Co jest w pliku')).toBeNull();
    expect(backup.writes).toBe(0);
  });
});

it('odmienia nazwy przez liczby', () => {
  expect([1, 2, 5, 12, 22, 101].map((count) => countPart(count, 'matches'))).toEqual([
    '1 mecz', '2 mecze', '5 meczów', '12 meczów', '22 mecze', '101 meczów',
  ]);
});

describe('przypomnienie o kopii w menu', () => {
  const now = new Date(2027, 1, 1, 12, 0);
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

  it('przypomina po więcej niż 7 dniach albo bez kopii, gdy są nowe zmiany', () => {
    expect(isBackupDue(ago(7), now)).toBe(false);
    expect(isBackupDue(ago(7.1), now)).toBe(true);
    expect(isBackupDue('coś', now)).toBe(true);
    expect(backupReminder(ago(6), [ago(1)], now)).toBeNull();
    expect(backupReminder(ago(12), [ago(20), ago(13)], now)).toBeNull();
    expect(backupReminder(ago(12), [ago(20), ago(3), ago(2), ago(1)], now)).toBe(
      'Od 12 dni nie było kopii zapasowej z tej przeglądarki, a od tego czasu zmieniono 3 mecze.'
    );
    expect(backupReminder(ago(8), [ago(1)], now)).toContain('zmieniono 1 mecz.');
    expect(backupReminder(null, [], now)).toBeNull();
    expect([1, 2, 5].map((count) => backupReminder(null, Array(count).fill(ago(1)), now))).toEqual(
      ['jest 1 mecz', 'są 2 mecze', 'jest 5 meczów'].map(
        (end) => `W tej przeglądarce nie pobrano jeszcze kopii zapasowej, a w bazie ${end}.`
      )
    );
  });

  it('prowadzi do ekranu kopii i znika po jej pobraniu', async () => {
    await open();
    await seen('w bazie są 2 mecze.');
    click('Zrób kopię');
    await settle();
    click('Pobierz kopię');
    await seen('Pobrano kopię');
    click('Menu');
    await settle();
    expect(screen.queryByRole('button', { name: 'Zrób kopię' })).toBeNull();
  });

  it('statystyk go nie widzi', async () => {
    await open({ isAdmin: false, teams: ['Czerwoni'] });
    expect(screen.queryByRole('button', { name: 'Zrób kopię' })).toBeNull();
  });

  it('bez internetu nic nie pokazuje', async () => {
    const { matches } = await open();
    await seen('w bazie są 2 mecze.');
    click('Kopia zapasowa');
    await settle();
    matches.isOffline = true;
    click('Menu');
    await settle();
    expect(screen.queryByRole('button', { name: 'Zrób kopię' })).toBeNull();
  });
});
