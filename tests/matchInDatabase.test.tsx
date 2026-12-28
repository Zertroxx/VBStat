// @vitest-environment jsdom
// Mecz w bazie na ekranach: pierwszy mecz, stan zapisu, przejęcie edycji, dwie
// wersje, wygaśnięcie logowania i wylogowanie.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account, Accounts, AccountState } from '../src/account/accounts';
import App from '../src/app/App';
import { finishMatch, finishSet } from '../src/domain/setOperations';
import { addMembers, addTeam } from '../src/domain/teamEdits';
import { readMatch, serializeMatch } from '../src/storage/matchFormat';
import type { Match, TeamData } from '../src/types';
import { newId } from '../src/utils/ids';
import type { Id } from '../src/utils/ids';
import { describeListedSets } from '../src/utils/matchListText';
import { describeMoment, describeSets } from '../src/utils/matchText';
import { fakeRemoteCompetitions } from './fakeRemoteCompetitions';
import { fakeRemoteMatches } from './fakeRemoteMatches';
import { fakeRemoteSharing } from './fakeRemoteSharing';
import { fakeRemoteTeams } from './fakeRemoteTeams';
import { installFakeYouTube } from './fakeYouTube';
import { matchOf, newSet, serve } from './helpers';
import { createMemoryStores } from './memoryStores';

const TEAM = newId();
const PLAYERS = Array.from({ length: 7 }, (_, index) => ({ playerId: newId(), name: `Zawodnik ${index + 1}`, number: index + 1 }));
const DATA: TeamData = addMembers(addTeam({ teams: [], players: [], memberships: [] }, TEAM, 'Testowa'), TEAM, PLAYERS, null);
const USER: Account = { id: 'a', email: 'a@przyklad.pl', role: { isAdmin: true, teams: [] } };

// Mecz drużyny z bazy z jednym zdarzeniem.
const MATCH: Match = { ...matchOf([serve(newSet(), 1)], [1, 2, 3, 4, 5, 6]), team: { id: TEAM, name: 'Testowa' }, date: '2026-12-20', opponent: 'AZS' };

function fakeAccounts() {
  let state: AccountState = { account: USER, notice: null };
  const listeners = new Set<() => void>();
  const set = (next: AccountState) => {
    state = next;
    listeners.forEach((onChange) => onChange());
  };
  const accounts: Accounts = {
    getState: () => state,
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    signIn: async () => {
      set({ account: USER, notice: null });
      return 'ok';
    },
    signOut: () => set({ account: null, notice: 'signedOut' }),
    dismissNotice: () => state.notice && set({ ...state, notice: null }),
  };
  return { accounts, set };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string | RegExp) => fireEvent.click(button(name));
const tile = () => screen.getByRole('region', { name: 'Rejestrowanie meczu' }).textContent;
const badge = () => document.querySelector('.sync-badge')?.textContent ?? '';
const settle = (time = 40) => act(async () => void (await new Promise((resolve) => setTimeout(resolve, time))));
const eventually = (check: () => void) => waitFor(check, { timeout: 3000 });

const UNDO_CLEARED = /wcześniejszych zmian nie da się już cofnąć/;

type Server = ReturnType<typeof fakeRemoteMatches>['server'];
const stored = (server: Server, id: Id = MATCH.id) => {
  const result = readMatch(server.rows.get(id)?.text ?? '');
  return result.kind === 'match' ? result.match : null;
};
function put(server: Server, match: Match, editor: string | null = null, revision = 1) {
  // Baza nie przechowuje historii cofania.
  const saved = { ...match, sets: match.sets.map((set) => ({ ...set, undo: [] })) };
  server.rows.set(match.id, { text: serializeMatch(saved), revision, editor, updatedAt: new Date().toISOString() });
}

let files: string[];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  installFakeYouTube();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  files = [];
  URL.createObjectURL = vi.fn((blob: Blob) => {
    void blob.text().then((text) => files.push(text));
    return 'blob:x';
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});
afterEach(async () => {
  cleanup();
  await settle(0);
  vi.restoreAllMocks();
});

async function open(teams: TeamData = DATA, prepare?: (server: Server) => void) {
  const matches = fakeRemoteMatches();
  prepare?.(matches.server);
  const users = fakeAccounts();
  const memory = createMemoryStores();
  const show = () =>
    render(
      <App
        stores={memory.stores}
        accounts={users.accounts}
        databaseTeams={fakeRemoteTeams(teams).remote}
        databaseSharing={fakeRemoteSharing().remote} databaseCompetitions={fakeRemoteCompetitions().remote}
        createSync={matches.createSync}
      />,
      { wrapper: StrictMode }
    );
  show();
  await settle();
  return { server: matches.server, ...users, memory, show };
}

// Najkrótsze zdarzenie: jeden przycisk.
async function register() {
  click('Błąd przeciwnika');
  await settle(0);
}
const timeline = (match: Match | null) => match?.sets[0].timeline.length;

describe('pierwszy mecz', () => {
  it('bez drużyny nie da się go rozpocząć', async () => {
    await open({ teams: [], players: [], memberships: [] });
    expect(tile()).toContain('Najpierw dodaj drużynę');
    expect(button('Nowy mecz').disabled).toBe(true);
    expect(button(/Statystyki podstawowe.*Nie ma jeszcze meczu/).disabled).toBe(true);
    expect(button(/Drużyny i zawodnicy.*Dodaj pierwszą drużynę/).className).toContain('main');
  });

  it('nowy mecz ma zawodników z bazy, trafia do niej i nie rusza meczu z przeglądarki', async () => {
    const { server, memory } = await open();
    click('Nowy mecz');
    fireEvent.change(screen.getByLabelText(/^Data/), { target: { value: '2027-01-08' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Zawodnik 1/ }));
    fireEvent.submit(document.querySelector('form.new-match')!);
    await eventually(() => expect(badge()).toBe('Zapisano w bazie'));
    const [row] = [...server.rows.values()];
    const result = readMatch(row.text);
    expect(result.kind === 'match' && result.match).toMatchObject({
      team: { id: TEAM },
      date: '2027-01-08',
      players: [{ name: 'Zawodnik 1' }],
    });
    expect(memory.saved.match?.team.name ?? 'Moja drużyna').toBe('Moja drużyna');
  });

  it('na nowym komputerze pokazuje ostatnio zmieniony mecz z bazy', async () => {
    await open(DATA, (server) => put(server, MATCH));
    expect(tile()).toContain('Testowa – AZS, set 1');
    click('Wróć do meczu');
    await settle();
    expect(badge()).toBe('Zapisano w bazie');
  });
});

describe('rejestrowanie', () => {
  it('zmiany wysyłają się same, a bez internetu czekają', async () => {
    const { server } = await open(DATA, (server) => put(server, MATCH));
    click('Wróć do meczu');
    await settle();
    await register();
    await eventually(() => expect(badge()).toBe('Zapisano w bazie'));
    expect(timeline(stored(server))).toBe(2);

    server.isOffline = true;
    act(() => void window.dispatchEvent(new Event('offline')));
    await register();
    await eventually(() => expect(badge()).toBe('Czeka na internet'));
    expect(timeline(stored(server))).toBe(2);
    server.isOffline = false;
    act(() => void window.dispatchEvent(new Event('online')));
    await eventually(() => expect(badge()).toBe('Zapisano w bazie'));
    expect(timeline(stored(server))).toBe(3);
  });

  it('powód odmowy widać w danych meczu', async () => {
    const { server } = await open(DATA, (server) => put(server, MATCH));
    click('Wróć do meczu');
    await settle();
    server.problem = 'W składzie jest obca osoba.';
    await register();
    await eventually(() => expect(badge()).toContain('Nie wysłano'));
    click('Dane meczu');
    expect(screen.getByRole('alert').textContent).toContain('W składzie jest obca osoba.');
  });

  it('wygaśnięcie logowania nie przerywa rejestrowania, a po zalogowaniu zmiany się wysyłają', async () => {
    const { server, set } = await open(DATA, (server) => put(server, MATCH));
    click('Wróć do meczu');
    await settle();
    act(() => set({ account: null, notice: 'expired' }));
    await register();
    await settle();
    expect(badge()).toBe('Zaloguj się, żeby wysłać');
    expect(timeline(stored(server))).toBe(1);
    click('Menu');
    expect(screen.getByRole('status').textContent).toContain('Logowanie wygasło');
    expect(tile()).toContain('Testowa – AZS');
    click('Zaloguj się');
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'a' } });
    fireEvent.change(screen.getByLabelText('Hasło'), { target: { value: 'b' } });
    click('Zaloguj się');
    await eventually(() => expect(timeline(stored(server))).toBe(2));
  });
});

describe('dwa komputery', () => {
  it('mecz otwarty gdzie indziej pyta o przejęcie, zanim da się rejestrować', async () => {
    const { server } = await open(DATA, (server) => put(server, MATCH, 'inna'));
    click('Wróć do meczu');
    await screen.findByRole('alertdialog', { name: /otwarty na innym komputerze/ });
    expect(screen.queryByRole('button', { name: 'Błąd przeciwnika' })).toBeNull();
    click('Zobacz statystyki');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    click('Menu');
    click('Wróć do meczu');
    click('Przejmij edycję');
    await eventually(() => expect(button('Błąd przeciwnika')).toBeTruthy());
    await register();
    await eventually(() => expect(timeline(stored(server))).toBe(2));
  });

  async function conflict() {
    const app = await open(DATA, (server) => put(server, MATCH));
    click('Wróć do meczu');
    await settle();
    app.server.isOffline = true;
    await register();
    await eventually(() => expect(badge()).toBe('Czeka na internet'));
    put(app.server, { ...MATCH, opponent: 'Z innego komputera' }, 'inna', 5);
    app.server.isOffline = false;
    act(() => void window.dispatchEvent(new Event('online')));
    await screen.findByRole('alertdialog', { name: /dwie różne wersje/ });
    return app;
  }
  const row = (name: string) =>
    within(screen.getByRole('row', { name: new RegExp(`^${name}`) })).getAllByRole('cell').map((cell) => cell.textContent);

  it('dwie wersje: porównuje je, a „później” niczego nie zmienia', async () => {
    const { server } = await conflict();
    expect(row('Zdarzenia')).toEqual(['1', '2']);
    click('Zdecyduj później');
    await settle();
    expect(stored(server)?.opponent).toBe('Z innego komputera');
    click('Wróć do meczu');
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(files).toEqual([]);
  });

  it('dwie wersje: zostaje ta z bazy, a własna pobiera się do pliku', async () => {
    await conflict();
    click('Zostaw wersję z bazy');
    await eventually(() => expect(badge()).toBe('Zapisano w bazie'));
    expect(screen.getByText('Testowa – Z innego komputera')).toBeTruthy();
    expect(files).toHaveLength(1);
    expect(timeline((JSON.parse(files[0]) as { match: Match }).match)).toBe(2);
    expect(screen.getByText(UNDO_CLEARED)).toBeTruthy();
    expect(button('Nie ma czego cofnąć').disabled).toBe(true);
  });

  it('nowsza wersja z bazy czyści historię cofania i o tym informuje', async () => {
    const { server } = await open(DATA, (server) => put(server, MATCH));
    click('Wróć do meczu');
    await settle();
    // Nie było czego cofać, więc nie ma też o czym informować.
    put(server, { ...MATCH, opponent: 'Pierwsza zmiana' }, null, 5);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await screen.findByText('Testowa – Pierwsza zmiana');
    expect(screen.queryByText(UNDO_CLEARED)).toBeNull();

    await register();
    await eventually(() => expect(badge()).toBe('Zapisano w bazie'));
    expect(button(/^Cofnij: /).disabled).toBe(false);
    put(server, { ...MATCH, opponent: 'Druga zmiana' }, null, 9);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await screen.findByText('Testowa – Druga zmiana');
    expect(screen.getByText(UNDO_CLEARED)).toBeTruthy();
    expect(button('Nie ma czego cofnąć').disabled).toBe(true);
    click('Zamknij');
    expect(screen.queryByText(UNDO_CLEARED)).toBeNull();
  });

  it('dwie wersje: zostaje własna, a ta z bazy pobiera się do pliku', async () => {
    const { server } = await conflict();
    click('Zapisz wersję z przeglądarki');
    await eventually(() => expect(badge()).toBe('Zapisano w bazie'));
    expect(stored(server)).toMatchObject({ opponent: 'AZS' });
    expect(timeline(stored(server))).toBe(2);
    expect((JSON.parse(files[0]) as { match: Match }).match.opponent).toBe('Z innego komputera');
  });

  it('mecz usunięty z bazy można zapisać ponownie', async () => {
    const { server } = await open(DATA, (server) => put(server, MATCH));
    click('Wróć do meczu');
    await settle();
    server.rows.clear();
    await register();
    await screen.findByRole('alertdialog', { name: /nie ma już w bazie/ });
    click('Zapisz go w bazie ponownie');
    await eventually(() => expect(timeline(stored(server))).toBe(2));
  });
});

describe('pliki i wylogowanie', () => {
  it('starsza kopia tego samego meczu z pliku nie nadpisuje bazy bez pytania', async () => {
    const { server } = await open(DATA, (server) => put(server, MATCH));
    click('Wróć do meczu');
    await settle();
    await register();
    await eventually(() => expect(badge()).toBe('Zapisano w bazie'));
    click('Dane meczu');
    const file = new File([serializeMatch(MATCH)], 'stary.json');
    fireEvent.change(screen.getByLabelText('Plik z meczem'), { target: { files: [file] } });
    await screen.findByText(/To ten sam mecz/);
    click('Wczytaj mecz');
    await screen.findByRole('alertdialog', { name: /dwie różne wersje/ });
    expect(timeline(stored(server))).toBe(2);
    expect(files).toHaveLength(1);
  });

  it('wylogowanie wysyła ostatnie zmiany i zwalnia mecz', async () => {
    const { server } = await open(DATA, (server) => put(server, MATCH));
    click('Wróć do meczu');
    await settle();
    await register();
    click('Menu');
    click('Wyloguj się');
    await eventually(() => expect(screen.getByRole('status').textContent).toContain('Wylogowano'));
    expect(window.confirm).not.toHaveBeenCalled();
    expect(timeline(stored(server))).toBe(2);
    expect(server.rows.get(MATCH.id)?.editor).toBeNull();
    expect(Object.keys(localStorage).filter((key) => key.startsWith('vbstat:database:'))).toEqual([]);
    expect(tile()).toContain('Bieżący mecz: Moja drużyna, set 1');
  });

  it('wylogowanie bez internetu uprzedza i zachowuje zmiany do następnego razu', async () => {
    const { server, set } = await open(DATA, (server) => put(server, MATCH));
    click('Wróć do meczu');
    await settle();
    server.isOffline = true;
    await register();
    click('Menu');
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    click('Wyloguj się');
    await settle();
    expect(screen.getByText('a@przyklad.pl')).toBeTruthy(); // anulowano
    click('Wyloguj się');
    await eventually(() => expect(screen.getByRole('status').textContent).toContain('Wylogowano'));
    server.isOffline = false;
    act(() => set({ account: USER, notice: null }));
    await eventually(() => expect(timeline(stored(server))).toBe(2));
  });
});

describe('przegląd meczów', () => {
  const OTHER: Match = { ...MATCH, id: newId(), opponent: 'Zieloni', date: '2026-12-13' };
  const UNDATED: Match = { ...MATCH, id: newId(), opponent: null, date: null };
  const rows = () => screen.queryAllByRole('row').slice(1).map((row) => row.textContent ?? '');

  // Bieżący jest MATCH, bo zmieniono go ostatnio.
  async function openList(prepare?: (server: Server) => void) {
    const result = await open(DATA, (server) => {
      put(server, OTHER);
      put(server, UNDATED);
      put(server, MATCH);
      server.rows.get(OTHER.id)!.updatedAt = '2026-12-14T10:00:00Z';
      server.rows.get(UNDATED.id)!.updatedAt = '2026-12-15T10:00:00Z';
      prepare?.(server);
    });
    click(/Przegląd meczów.*Mecze z bazy/);
    await settle();
    return result;
  }

  it('bez logowania nie ma listy, także z adresu', async () => {
    const { set } = await open();
    act(() => set({ account: null, notice: 'signedOut' }));
    expect(screen.queryByRole('button', { name: /Przegląd meczów/ })).toBeNull();
    window.history.replaceState(null, '', '/#mecze');
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')));
    expect(screen.getByRole('heading', { name: 'Co chcesz zrobić?' })).toBeTruthy();
  });

  it('mecz bez daty jest pierwszy, a bieżący wyróżniony', async () => {
    await openList();
    expect(rows()).toHaveLength(3);
    expect(rows()[0]).toContain('bez daty');
    expect(rows()[1]).toContain('Testowa – AZSBieżący mecz');
    expect(rows()[1]).toContain('w toku');
    expect(rows()[2]).toContain('13.12.2026Testowa – Zieloni');
    expect(document.querySelectorAll('tr.selected')).toHaveLength(1);
  });

  it('otwiera wybrany mecz, a poprzedni zostaje na liście', async () => {
    const { server } = await openList();
    click(/^Otwórz: Testowa – Zieloni/);
    await eventually(() => expect(badge()).toBe('Zapisano w bazie'));
    expect(window.location.hash).toBe('#mecz');
    expect(screen.getByRole('button', { name: 'Dane meczu' })).toBeTruthy();
    await register();
    await eventually(() => expect(timeline(stored(server, OTHER.id))).toBe(2));
    expect(timeline(stored(server))).toBe(1);
    click('Menu');
    click(/Przegląd meczów/);
    await settle();
    expect(rows()[2]).toContain('Bieżący mecz');
  });

  it('statystyki z listy nie zajmują meczu', async () => {
    const { server } = await openList();
    click(/^Statystyki podstawowe: Testowa – Zieloni/);
    await settle();
    expect(window.location.hash).toBe('#statystyki');
    expect(server.rows.get(OTHER.id)?.editor).toBeNull();
  });

  it('mecz otwarty gdzie indziej jest oznaczony, a po otwarciu pyta o przejęcie', async () => {
    await openList((server) => {
      server.rows.get(OTHER.id)!.editor = newId();
    });
    expect(rows()[2]).toContain('Otwarty na innym komputerze');
    click(/^Otwórz: Testowa – Zieloni/);
    await eventually(() => expect(button('Przejmij edycję')).toBeTruthy());
  });

  it('usuwa po potwierdzeniu, z możliwością zapisu do pliku', async () => {
    const { server } = await openList();
    click(/^Usuń: Testowa – Zieloni/);
    click('Nie usuwaj');
    expect(server.rows.size).toBe(3);
    click(/^Usuń: Testowa – Zieloni/);
    click('Zapisz do pliku');
    await eventually(() => expect(files[0]).toContain('Zieloni'));
    await settle(0);
    click('Usuń mecz na stałe');
    await eventually(() => expect(rows()).toHaveLength(2));
    expect(server.rows.has(OTHER.id)).toBe(false);
    expect(screen.getByRole('status').textContent).toContain('Usunięto mecz: Testowa – Zieloni');
  });

  it('po usunięciu bieżącego meczu można rozpocząć nowy, a usunięty nie wraca', async () => {
    const { server } = await openList();
    click(/^Usuń: Testowa – AZS/);
    click('Usuń mecz na stałe');
    await eventually(() => expect(rows()).toHaveLength(2));
    await settle();
    expect(server.rows.has(MATCH.id)).toBe(false);
    click('Menu');
    expect(tile()).toContain('Nie ma jeszcze meczu');
    expect(button('Nowy mecz').disabled).toBe(false);
    expect(button(/Statystyki podstawowe/).disabled).toBe(true);
  });

  it('nieudane usunięcie zostawia mecz i podaje powód', async () => {
    const { server } = await openList();
    click(/^Usuń: Testowa – Zieloni/);
    server.isOffline = true;
    click('Usuń mecz na stałe');
    await eventually(() => expect(screen.getByRole('alert').textContent).toContain('Brak internetu'));
    expect(server.rows.size).toBe(3);
  });

  it('statystyk nie widzi usuwania', async () => {
    const { set } = await openList();
    act(() => set({ account: { ...USER, role: { isAdmin: false, teams: [TEAM] } }, notice: null }));
    expect(rows()).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /^Usuń/ })).toBeNull();
  });

  it('bez internetu pokazuje mecze z przeglądarki, a po powrocie wszystkie', async () => {
    const { server } = await openList();
    server.isOffline = true;
    act(() => void window.dispatchEvent(new Event('offline')));
    await eventually(() => expect(rows()).toHaveLength(1));
    expect(screen.getByText(/Nie ma połączenia z bazą/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Usuń/ })).toBeNull();
    server.isOffline = false;
    click('Spróbuj ponownie');
    await eventually(() => expect(rows()).toHaveLength(3));
  });

  it('pusta lista proponuje pierwszy mecz, a „Anuluj” do niej wraca', async () => {
    await open();
    click(/Przegląd meczów/);
    await settle();
    expect(screen.getByRole('heading', { name: 'Nie ma jeszcze żadnego meczu' })).toBeTruthy();
    click('Nowy mecz');
    click('Anuluj');
    expect(window.location.hash).toBe('#mecze');
  });

  it('nowy mecz nie pyta o zastąpienie, a poprzedni zostaje w bazie', async () => {
    const { server } = await openList();
    click('Nowy mecz');
    fireEvent.change(screen.getByLabelText(/^Data/), { target: { value: '2027-01-08' } });
    fireEvent.submit(document.querySelector('form.new-match')!);
    await eventually(() => expect(server.rows.size).toBe(4));
    expect(window.location.hash).toBe('#mecz');
    expect(screen.getByText(/Poprzedni jest na liście/)).toBeTruthy();
    click('Dane meczu');
    expect(screen.queryByText('Poprzedni mecz')).toBeNull();
  });

  it('przed otwarciem innego meczu pyta o niezapisany szkic akcji', async () => {
    const { server } = await openList();
    click(/^Otwórz: Testowa – AZS/);
    await settle();
    fireEvent.click(screen.getAllByRole('button', { name: /^Nowa akcja/ })[0]);
    await register();
    expect(screen.getByText(/Zdarzenia w szkicu: 1/)).toBeTruthy();
    const goToList = async () => {
      click('Menu');
      click(/Przegląd meczów/);
      await settle();
    };
    await goToList();
    click(/^Otwórz: Testowa – Zieloni/);
    click('Wróć do szkicu');
    expect(window.location.hash).toBe('#mecz');
    expect(screen.getByText(/Zdarzenia w szkicu: 1/)).toBeTruthy();
    await goToList();
    click(/^Otwórz: Testowa – Zieloni/);
    click('Porzuć szkic i otwórz mecz');
    await eventually(() => expect(window.location.hash).toBe('#mecz'));
    await settle();
    expect(screen.queryByText(/Zdarzenia w szkicu/)).toBeNull();
    expect(timeline(stored(server))).toBe(1);
  });
});

it('wyniki setów na liście', () => {
  const set = (us: number, opponent: number) =>
    ({ status: 'finished', officialScore: { us, opponent } }) as const;
  const open = { status: 'in_progress', officialScore: null } as const;
  expect(describeListedSets([set(25, 21), set(22, 25), open])).toEqual({ result: '1:1', scores: '25:21, 22:25, w toku' });
  expect(describeListedSets([open])).toEqual({ result: null, scores: 'w toku' });
  // Ponownie otwarty set ma wpisany wynik, ale jeszcze się nie liczy.
  expect(describeListedSets([{ ...set(25, 21), status: 'in_progress' }]).result).toBeNull();
});

it('opisy wersji', () => {
  expect(describeSets(MATCH)).toBe('0:0 w toku');
  const today = new Date();
  today.setHours(9, 5);
  expect(describeMoment(today.toISOString())).toBe('dziś, 9:05');
  expect(describeMoment('2020-02-03T12:30:00')).toBe('03.02.2020, 12:30');
  expect(describeMoment('x')).toBe('nieznana');
});

describe('zakończony mecz', () => {
  const ENDED: Match = { ...MATCH, sets: [finishSet(MATCH.sets[0], { us: 25, opponent: 20 })] };
  const CLOSED = finishMatch({ ...ENDED, id: newId(), opponent: 'Zieloni', date: '2026-12-13' });
  const row = (name: RegExp) => screen.getByRole('row', { name }).textContent;

  it('zakończenie wysyła mecz do bazy, zwalnia go i zostawia w menu tylko nowy mecz', async () => {
    const { server } = await open(DATA, (server) => put(server, ENDED));
    click('Wróć do meczu');
    await eventually(() => expect(server.rows.get(MATCH.id)?.editor).not.toBeNull());
    click('Zakończ mecz');
    const question = screen.getByRole('group', { name: 'Zakończyć mecz?' });
    expect(question.textContent).toMatch(/sety 1:0 \(25:20\)\. Do edycji wrócisz przez „Przegląd meczów”/);
    fireEvent.click(within(question).getByRole('button', { name: 'Zakończ mecz' }));
    expect(tile()).toContain('Żaden mecz nie jest w toku');
    expect(screen.getByRole('status').textContent).toContain('Zakończono mecz: Testowa – AZS');
    expect(screen.queryByRole('button', { name: /Wróć do meczu|Edytuj ostatni mecz/ })).toBeNull();
    await eventually(() => {
      expect(stored(server)?.isFinished).toBe(true);
      expect(server.rows.get(MATCH.id)?.editor).toBeNull();
    });
  });

  async function openClosed(prepare?: (server: Server) => void) {
    const result = await open(DATA, (server) => {
      put(server, CLOSED);
      server.rows.get(CLOSED.id)!.updatedAt = '2026-12-14T10:00:00Z';
      put(server, MATCH);
      prepare?.(server);
    });
    click(/Przegląd meczów/);
    await settle();
    return result;
  }

  it('otwarcie z listy pyta, a anulowanie nie zmienia bieżącego meczu', async () => {
    const { server } = await openClosed();
    const before = server.rows.get(CLOSED.id)!.text;
    click(/^Otwórz: Testowa – Zieloni/);
    await eventually(() =>
      expect(screen.getByRole('alertdialog').textContent).toContain('Zieloni, 13.12.2026, sety 1:0')
    );
    click('Anuluj');
    expect(row(/AZS/)).toContain('Bieżący mecz');
    expect(server.rows.get(CLOSED.id)!.text).toBe(before);
  });

  it('po zgodzie mecz znów jest bieżący i da się go edytować', async () => {
    const { server } = await openClosed();
    click(/^Otwórz: Testowa – Zieloni/);
    await eventually(() => expect(button('Edytuj mecz')).toBeTruthy());
    click('Edytuj mecz');
    await eventually(() => expect(screen.getByRole('button', { name: 'Dane meczu' })).toBeTruthy());
    await eventually(() => expect(badge()).toBe('Zapisano w bazie'));
    expect(stored(server, CLOSED.id)).not.toHaveProperty('isFinished');
    expect(timeline(stored(server))).toBe(1);
    click('Menu');
    expect(tile()).toContain('Bieżący mecz: Testowa – Zieloni');
  });

  it('ostatnio zakończony mecz nie jest na liście bieżącym, też pyta, a statystyki otwierają się od razu', async () => {
    await openClosed((server) => server.rows.delete(MATCH.id));
    expect(row(/Zieloni/)).not.toContain('Bieżący mecz');
    click(/^Otwórz: Testowa – Zieloni/);
    await eventually(() => expect(button('Edytuj mecz')).toBeTruthy());
    click('Anuluj');
    click(/^Statystyki podstawowe: Testowa – Zieloni/);
    await eventually(() => expect(window.location.hash).toBe('#statystyki'));
  });

  it('zakończony mecz otwarty na innym komputerze pyta o przejęcie', async () => {
    await openClosed((server) => {
      server.rows.get(CLOSED.id)!.editor = newId();
    });
    click(/^Otwórz: Testowa – Zieloni/);
    await eventually(() => expect(button('Edytuj mecz')).toBeTruthy());
    click('Edytuj mecz');
    await eventually(() => expect(button('Przejmij edycję')).toBeTruthy());
  });

  it('bez internetu podaje powód i zostaje na liście', async () => {
    const { server } = await openClosed();
    click(/^Otwórz: Testowa – Zieloni/);
    await eventually(() => expect(button('Edytuj mecz')).toBeTruthy());
    server.isOffline = true;
    click('Edytuj mecz');
    await eventually(() => expect(screen.getByText(/Brak internetu/)).toBeTruthy());
    expect(window.location.hash).toBe('#mecze');
  });
});
