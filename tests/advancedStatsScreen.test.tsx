// @vitest-environment jsdom
// Ekran statystyk zaawansowanych (docs/ZADANIA.md, etap 12, krok 4).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account, Accounts } from '../src/account/accounts';
import App from '../src/app/App';
import { startingPlayers } from '../src/data/startingTeam';
import { addMembers, addTeam } from '../src/domain/teamEdits';
import { serializeMatch } from '../src/storage/matchFormat';
import { saveMatch } from '../src/storage/matchStorage';
import type { Match, MatchSet } from '../src/types';
import { newId } from '../src/utils/ids';
import type { Id } from '../src/utils/ids';
import { fakeRemoteCompetitions } from './fakeRemoteCompetitions';
import { fakeRemoteMatches } from './fakeRemoteMatches';
import { fakeRemoteSharing } from './fakeRemoteSharing';
import { fakeRemoteTeams } from './fakeRemoteTeams';
import { installFakeYouTube } from './fakeYouTube';
import { add, matchOf, newSet, P, receive, serve } from './helpers';
import { createMemoryStores } from './memoryStores';

const PLACES = [1, 2, 3, 4, 5, 6];
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string | RegExp) => fireEvent.click(button(name));
const region = (name: string) => within(screen.getByRole('region', { name }));
const texts = (cells: Iterable<Element>) => [...cells].map((cell) => cell.textContent);
const row = (area: string, name: string | RegExp) =>
  texts(region(area).getByRole('rowheader', { name }).closest('tr')!.querySelectorAll('td'));
const tile = (label: string) =>
  region('Wskaźniki').getByText(label).closest('div')!.querySelector('dd')!.textContent;
const legend = () => screen.getByRole('complementary', { name: 'Jak to liczymy' }).textContent;
const settle = (time = 40) =>
  act(async () => void (await new Promise((resolve) => setTimeout(resolve, time))));

const attack = (set: MatchSet, result: string, quality = 'positive', place = 4) =>
  add(receive(set, 5, quality), place, 'attack', result);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  installFakeYouTube();
});
afterEach(async () => {
  cleanup();
  await settle(0);
  vi.restoreAllMocks();
});

describe('bez logowania: bieżący mecz', () => {
  function open(...sets: MatchSet[]) {
    saveMatch({ ...matchOf(sets, PLACES), opponent: 'AZS', date: '2026-12-20' });
    render(<App allowsLocalWork />);
    click(/Statystyki zaawansowane/);
  }

  function countedSet() {
    let set = serve(newSet(), 1, 'ace');
    set = attack(set, 'point');
    set = attack(set, 'blocked');
    return attack(set, 'error', 'negative', 3);
  }

  it('pokazuje mecz bez wyboru meczów i zaczyna od podsumowania drużyny', () => {
    open(countedSet());
    expect(window.location.hash).toBe('#statystyki-zaawansowane');
    expect(screen.queryByRole('button', { name: /^Mecze:/ })).toBeNull();
    expect(screen.getByText(/– AZS, 20\.12\.2026/)).toBeTruthy();
    expect(button('Podsumowanie').getAttribute('aria-pressed')).toBe('true');
    expect(
      region('Wskaźniki').getByRole('heading', { name: 'Cała drużyna' })
    ).toBeTruthy();
    const views = [...button('Drużyna').parentElement!.querySelectorAll('button')];
    expect(views.slice(0, 3).map((item) => item.textContent)).toEqual([
      'Drużyna',
      'Zawodnik',
      'Porównanie',
    ]);
    click('Zawodnik');
    fireEvent.change(screen.getByLabelText('Zawodnik'), { target: { value: P(1) } });
    expect([tile('Zdobyte'), tile('Breakpoint'), tile('Ratio')]).toEqual(['1', '1', '+1']);
  });

  it('sekcja ataku: procenty z liczbami i atak po przyjęciu', () => {
    open(countedSet());
    click('Zawodnik');
    click('Atak');
    fireEvent.change(screen.getByLabelText('Zawodnik'), { target: { value: P(4) } });
    expect(tile('Skuteczność')).toBe('50%1/2');
    expect(tile('Efektywność')).toBe('0%(1 − 1) / 2');
    expect(row('Atak po przyjęciu', 'Po dobrym przyjęciu')).toEqual(['2', '1', '50%1/2', '0%(1 − 1) / 2']);
    expect(row('Atak po przyjęciu', 'Po złym przyjęciu')).toEqual(['0', '0', '–', '–']);
    expect(region('Atak po przyjęciu').queryByText('Bez zapisanego przyjęcia')).toBeNull();
    click('Następny zawodnik');
    expect(tile('Ataki')).toBe('0');
  });

  it('każda sekcja ma własną legendę, którą można ukryć', () => {
    open(countedSet());
    expect(legend()).toContain('zdobyte − stracone');
    click('Zagrywka');
    expect(legend()).toContain('(asy − błędy) / zagrywki');
    expect(legend()).not.toContain('Ratio');
    click('Ukryj');
    expect(legend()).not.toContain('(asy − błędy)');
    click('Blok');
    expect(legend()).toContain('Blok');
    click('Pokaż');
    expect(legend()).toContain('skuteczności bloku nie da się policzyć');
  });

  it('drużyna: side-out i rotacje', () => {
    open(countedSet());
    click('Drużyna');
    expect(tile('Side-out')).toBe('33%1/3');
    expect(tile('Własna zagrywka')).toBe('100%1/1');
    expect(row('Rotacje', 'P1')).toEqual(['33%1/3', '100%1/1']);
    expect(legend()).toContain('akcje wygrane przy zagrywce przeciwnika');
    click('Przyjęcie');
    expect(tile('Side-out po złym')).toBe('0%0/1');
  });

  it('podsumowanie drużyny: karty z liderem i przejście do zakładki', () => {
    open(countedSet());
    const card = (name: string) => screen.getByRole('region', { name: `Podsumowanie: ${name}` });
    const title = (place: number) => `#${startingPlayers[place - 1].number} ${startingPlayers[place - 1].name}`;
    expect(card('Atak').textContent).toBe(
      `Atak ›+1−2Skuteczność33%1/3Efektywność-33%Stracone2Najwięcej punktów: ${title(4)} (1)`.replace('-', '−')
    );
    expect(card('Zagrywka').textContent).toContain(`Najwięcej asów: ${title(1)} (1)`);
    expect(card('Blok').textContent).toContain('bez bloków');
    expect(card('Blok').textContent).not.toContain('Najwięcej');
    click('Otwórz zakładkę Atak');
    expect(button('Atak').getAttribute('aria-pressed')).toBe('true');
  });

  it('podsumowanie zawodnika porównuje go z całą drużyną', () => {
    open(countedSet());
    click('Zawodnik');
    fireEvent.change(screen.getByLabelText('Zawodnik'), { target: { value: P(4) } });
    const text = screen.getByRole('region', { name: 'Podsumowanie: Atak' }).textContent;
    expect(text).toContain('50%1/2');
    expect(text).toContain('Cała drużyna: 33%');
  });

  it('porównanie w podsumowaniu: kolumny z każdego elementu i najlepszy wynik', () => {
    open(countedSet());
    click('Porównanie');
    const heads = texts(region('Porównanie zawodników').getAllByRole('columnheader'));
    expect(heads.slice(5)).toEqual(['Asy', 'Przyj. pozyt.', 'Asysty', 'Skut. ataku', 'Obrony', 'Bloki']);
    const best = [...document.querySelectorAll('td.best')].map(({ textContent }) => textContent);
    expect(best).toContain('50%1/2');
  });

  it('kliknięta strefa porównuje zawodników, także przy wybranym przyjęciu', () => {
    open(countedSet());
    click('Atak');
    const zones = () => screen.getByRole('region', { name: 'Strefy ataku' }).querySelectorAll('button');
    expect(screen.queryByRole('region', { name: 'Porównanie w strefie' })).toBeNull();
    const used = [...zones()].filter((zone) => !zone.disabled);
    expect(used.length).toBeGreaterThan(0);
    const attempts = used.map((zone) => {
      fireEvent.click(zone);
      const team = row('Porównanie w strefie', 'Cała drużyna');
      expect(zone.textContent).toContain(`próby ${team[0]}`);
      return Number(team[0]);
    });
    // Trzeci atak nie ma znanej strefy.
    expect(screen.getByText(/Ataki w nieznanej strefie: 1\./)).toBeTruthy();
    expect(attempts.reduce((sum, count) => sum + count, 0)).toBe(2);
    click('Po złym przyjęciu');
    click('Zamknij');
    expect(screen.queryByRole('region', { name: 'Porównanie w strefie' })).toBeNull();
  });

  it('porównanie: sortowanie, rola i przejście do zawodnika', () => {
    open(countedSet());
    click('Porównanie');
    click('Atak');
    const title = (place: number) => {
      const { number, name } = startingPlayers[place - 1];
      return `#${number} ${name}`;
    };
    // Miejsca na liście, w kolejności wierszy, bez wiersza drużyny.
    const places = () =>
      texts(region('Porównanie zawodników').getAllByRole('rowheader'))
        .slice(0, -1)
        .map((text) => PLACES.find((place) => text?.startsWith(title(place))));
    const byNumber = PLACES.toSorted(
      (a, b) => startingPlayers[a - 1].number - startingPlayers[b - 1].number
    );
    expect(places()).toEqual(byNumber);
    click('Efektywność');
    // Bez prób na końcu, także przy sortowaniu rosnąco.
    expect(places().slice(0, 2)).toEqual([4, 3]);
    click(/^Efektywność/);
    expect(places().slice(0, 2)).toEqual([3, 4]);
    expect(row('Porównanie zawodników', 'Cała drużyna')[0]).toBe('3');
    fireEvent.change(screen.getByLabelText('Rola'), { target: { value: 'setter' } });
    expect(places()).toEqual([1]);
    fireEvent.click(region('Porównanie zawodników').getByRole('button', { name: title(1) }));
    expect(tile('Ataki')).toBe('0');
  });

  it('średnie dzielą liczby, a nie procenty', () => {
    open(countedSet(), { ...attack(newSet(), 'point'), id: newId(), number: 2 });
    click('Drużyna');
    click('Atak');
    expect([tile('Ataki'), tile('Skuteczność')]).toEqual(['4', '50%2/4']);
    click('Średnia na set');
    expect([tile('Ataki'), tile('Skuteczność')]).toEqual(['2,0', '50%2/4']);
    click('Średnia na mecz');
    expect(tile('Ataki')).toBe('4,0');
    expect(legend()).toContain('rozegrane mecze');
  });

  it('mecz bez akcji ma wyjaśnienie zamiast pustych tabel', () => {
    open(newSet());
    expect(screen.getByText('W wybranych meczach nie ma jeszcze żadnych akcji.')).toBeTruthy();
  });

  it('wybór zostaje po wyjściu z ekranu', () => {
    open(countedSet());
    click('Atak');
    click('Menu');
    click(/Statystyki zaawansowane/);
    expect(button('Atak').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('po zalogowaniu: mecze z bazy', () => {
  const TEAM = newId();
  const USER: Account = { id: 'a', email: 'a@przyklad.pl', role: { isAdmin: true, teams: [] } };
  const teams = addMembers(
    addTeam({ teams: [], players: [], memberships: [] }, TEAM, 'Testowa'),
    TEAM,
    [{ playerId: newId(), name: 'Zawodnik', number: 1 }],
    null
  );
  const make = (opponent: string, date: string | null, points: number, team = { id: TEAM, name: 'Testowa' }) => {
    let set = newSet();
    for (let i = 0; i < points; i += 1) {
      set = attack(set, 'point');
    }
    return { ...matchOf([attack(set, 'error')], PLACES), team, date, opponent };
  };
  const RIVALS = make('Rywale', '2026-11-01', 9, { id: newId(), name: 'Inna' });

  async function open(matches: Match[], prepare?: (load: ReturnType<typeof fakeRemoteMatches>) => void) {
    const fake = fakeRemoteMatches();
    matches.forEach((match, index) =>
      fake.server.rows.set(match.id, {
        text: serializeMatch(match),
        revision: 1,
        editor: null,
        updatedAt: new Date(2027, 0, 1, 12, index).toISOString(),
      })
    );
    prepare?.(fake);
    const account = { account: USER, notice: null };
    const accounts: Accounts = {
      getState: () => account,
      subscribe: () => () => {},
      signIn: async () => 'ok',
      signOut: () => {},
      dismissNotice: () => {},
    };
    render(
      <App
        stores={createMemoryStores().stores}
        accounts={accounts}
        databaseTeams={fakeRemoteTeams(teams).remote}
        databaseSharing={fakeRemoteSharing().remote} databaseCompetitions={fakeRemoteCompetitions().remote}
        createSync={fake.createSync}
      />,
      { wrapper: StrictMode }
    );
    await settle();
    return fake;
  }
  const showTeamAttack = () => {
    click('Drużyna');
    click('Atak');
  };

  const FIRST = make('Zieloni', '2026-12-01', 1);
  const SECOND = make('Żółci', '2026-12-10', 3);
  const UNDATED = make('Biali', null, 5);

  it('z menu obejmuje wszystkie mecze drużyny bieżącego meczu', async () => {
    await open([RIVALS, FIRST, UNDATED, SECOND]);
    click(/Statystyki zaawansowane/);
    await waitFor(() => button('Mecze: wszystkie (3)'));
    await waitFor(showTeamAttack);
    expect(tile('Skuteczność')).toBe('75%9/12');
    const matches = texts(region('Mecz po meczu').getAllByRole('rowheader'));
    expect(matches).toEqual(['Żółci10.12.2026', 'Zieloni01.12.2026', 'Bialibez daty']);
    fireEvent.change(screen.getByLabelText('Drużyna'), { target: { value: RIVALS.team.id } });
    await waitFor(() => expect(tile('Skuteczność')).toBe('90%9/10'));
  });

  it('z listy meczów otwiera jeden mecz, bez zmiany bieżącego i bez zajmowania go', async () => {
    const { server } = await open([FIRST, SECOND]);
    click(/Przegląd meczów/);
    await settle();
    click(/^Statystyki zaawansowane: Testowa – Zieloni/);
    await waitFor(() => button('Mecze: Zieloni, 01.12.2026'));
    await waitFor(showTeamAttack);
    expect(tile('Skuteczność')).toBe('50%1/2');
    expect(server.rows.get(FIRST.id)?.editor).toBeNull();
    click('Menu');
    // Z menu znów wszystkie.
    click(/Statystyki zaawansowane/);
    await waitFor(() => button('Mecze: wszystkie (2)'));
  });

  it('wybór meczów: pojedyncze i zakres dat', async () => {
    await open([FIRST, UNDATED, SECOND]);
    click(/Statystyki zaawansowane/);
    await waitFor(() => button(/^Mecze: wszystkie/));
    await waitFor(showTeamAttack);
    click(/^Mecze:/);
    fireEvent.click(screen.getByRole('checkbox', { name: /Biali/ }));
    click('Pokaż 2 mecze');
    expect(button('Mecze: 2 z 3')).toBeTruthy();
    expect(tile('Skuteczność')).toBe('67%4/6');
    click(/^Mecze:/);
    fireEvent.change(screen.getByLabelText('Od'), { target: { value: '2026-12-05' } });
    click('Pokaż 1 mecz');
    expect(tile('Skuteczność')).toBe('75%3/4');
    click(/^Mecze:/);
    fireEvent.click(screen.getByRole('checkbox', { name: /Żółci/ }));
    expect(button('Pokaż 0 meczów').disabled).toBe(true);
    click('Wszystkie');
    click('Pokaż 3 mecze');
    expect(button('Mecze: wszystkie (3)')).toBeTruthy();
  });

  it('każdy mecz pobiera raz, a przy błędzie mówi, którego brakuje', async () => {
    const asked: Id[] = [];
    let isBroken = true;
    await open([FIRST, UNDATED, SECOND], ({ remote }) => {
      const { load } = remote;
      remote.load = async (id) => {
        asked.push(id);
        return isBroken && id === FIRST.id ? { kind: 'failed', text: 'Błąd bazy.' } : load(id);
      };
    });
    asked.length = 0;
    click(/Statystyki zaawansowane/);
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Zieloni, 01.12.2026')
    );
    showTeamAttack();
    expect(tile('Skuteczność')).toBe('80%8/10');
    // Bieżący mecz jest już wczytany.
    expect(asked.toSorted()).toEqual([FIRST.id, UNDATED.id].toSorted());
    isBroken = false;
    click('Spróbuj ponownie');
    await waitFor(() => expect(tile('Skuteczność')).toBe('75%9/12'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(asked).toHaveLength(3);
  });

  it('bez meczów w bazie wyjaśnia, czemu nic nie ma', async () => {
    await open([]);
    click(/Statystyki zaawansowane/);
    await waitFor(() => expect(screen.getByText('Nie ma jeszcze żadnego meczu.')).toBeTruthy());
  });
});
