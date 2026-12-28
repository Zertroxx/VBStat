// @vitest-environment jsdom
// Strona dla oglądających: mecze i statystyki z linku, komunikaty i odczyt z bazy.
import { createClient } from '@supabase/supabase-js';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { finishSet } from '../src/domain/setOperations';
import { serializeMatch } from '../src/storage/matchFormat';
import type { GameEvent, Match, MatchSet } from '../src/types';
import { newId } from '../src/utils/ids';
import type { Id } from '../src/utils/ids';
import { SUPABASE_KEY, SUPABASE_URL } from '../src/database/project';
import { createSharedReader } from '../src/viewer/sharedReader';
import type { Answer, SharedMatch, SharedReader, SharedTeam } from '../src/viewer/sharedReader';
import Viewer from '../src/viewer/Viewer';
import { FakePlayer, installFakeYouTube, playerReady } from './fakeYouTube';
import { matchOf, newSet, opponent, P, serve } from './helpers';

const CODE = 'a'.repeat(32);
const make = (opponent: string | null, date: string | null, isFinished: boolean): Match => {
  const set = serve(serve(newSet(), 1, 'ace'), 1);
  return {
    ...matchOf([isFinished ? finishSet(set, { us: 25, opponent: 19 }) : set], [1, 2, 3, 4, 5, 6]),
    id: newId(), date, opponent,
  };
};
const [UNDATED, NEW, OLD] = [make(null, null, false), make('Zieloni', '2026-12-13', true), make('Dawni', '2026-05-24', true)];
const listItem = ({ id, date, opponent, sets }: Match, version = 'v1') => ({
  id, date, opponent, version, sets: sets.map(({ status, officialScore }) => ({ status, officialScore })),
});

function fakeReader(matches = [UNDATED, NEW, OLD]) {
  const server = {
    team: { kind: 'ok', value: { name: 'Czerwoni', showsRecordings: false, matches: matches.map((match) => listItem(match)) } } as Answer<SharedTeam>,
    match: null as Answer<SharedMatch> | null, // odpowiedź zamiast meczu
    hiddenPlayers: [] as Id[],
    codes: [] as string[],
  };
  const reader: SharedReader = {
    async readTeam(code) {
      server.codes.push(code);
      return server.team;
    },
    readMatch: async (_, { id }) =>
      server.match ?? { kind: 'ok', value: { match: matches.find((match) => match.id === id)!, hiddenPlayers: server.hiddenPlayers } },
  };
  return { reader, server };
}

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 10))));
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = async (name: string | RegExp) => {
  fireEvent.click(button(name));
  await settle();
};
const setWidth = (isWide: boolean) => {
  window.matchMedia = vi.fn(() => ({ matches: isWide, addEventListener() {}, removeEventListener() {} })) as never;
};
async function open(fake = fakeReader(), code = CODE) {
  window.history.replaceState(null, '', `/ogladaj#${code}`);
  const view = render(<Viewer reader={fake.reader} />, { wrapper: StrictMode });
  await settle();
  return { ...fake, ...view };
}

beforeEach(() => {
  sessionStorage.clear();
  setWidth(false);
  window.scrollTo = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('telefon', () => {
  it('pokazuje listę, otwiera statystyki, a „Wstecz” wraca do listy', async () => {
    const { server } = await open();
    expect(server.codes.every((code) => code === CODE)).toBe(true);
    expect(screen.getByRole('heading', { name: 'Czerwoni' })).toBeTruthy();
    expect(document.title).toBe('Czerwoni – VBStat');
    expect(button(/Zieloni/).textContent).toBe('13.12.2026Zieloni25:191:0');
    expect(button(/Bez przeciwnika/).textContent).toContain('bez daty · w toku');
    expect(screen.queryByRole('table')).toBeNull();

    await press(/Zieloni/);
    expect(screen.queryByRole('navigation', { name: 'Mecze' })).toBeNull();
    expect(screen.getAllByRole('table').length).toBeGreaterThan(0);
    expect(window.location.hash).toBe(`#${CODE}`); // adres to nadal link do drużyny
    act(() => window.dispatchEvent(new PopStateEvent('popstate', { state: null })));
    expect(screen.getAllByRole('table').length).toBeGreaterThan(0); // stan historii bez zmian
    await press('‹ Mecze');
    expect(screen.getByRole('navigation', { name: 'Mecze' })).toBeTruthy();
  });

  it('po odświeżeniu zostaje na otwartym meczu', async () => {
    const fake = fakeReader();
    await open(fake);
    await press(/Zieloni/);
    cleanup();
    render(<Viewer reader={fake.reader} />);
    await settle();
    expect(screen.getByRole('heading', { name: /Czerwoni – Zieloni/ })).toBeTruthy();
  });
});

it('laptop: lista i najnowszy mecz z datą są obok siebie', async () => {
  setWidth(true);
  await open();
  expect(screen.getByRole('heading', { name: 'Czerwoni – Zieloni' })).toBeTruthy();
  expect(button(/Zieloni/).getAttribute('aria-pressed')).toBe('true');
  await press(/Dawni/);
  expect(screen.getByRole('heading', { name: 'Czerwoni – Dawni' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: '‹ Mecze' })).toBeNull();
});

it('ukryty zawodnik jest na liście bez numeru, za pozostałymi', async () => {
  const hidden = P(1);
  const match = {
    ...NEW,
    sets: [finishSet(serve(serve(newSet(), 1, 'ace'), 2), { us: 25, opponent: 19 })],
    players: NEW.players.map((player) => (player.id === hidden ? { ...player, name: 'Zawodnik ukryty', number: 0 } : player)),
  };
  const fake = fakeReader([match]);
  fake.server.hiddenPlayers = [hidden];
  await open(fake);
  await press(/Zieloni/);
  const [table] = screen.getAllByRole('table');
  const names = within(table).getAllByRole('rowheader').map((cell) => cell.textContent);
  expect(names).toHaveLength(3);
  expect(names[1]).toMatch(/^Zawodnik ukryty/);
});

describe('statystyki zaawansowane', () => {
  const NAME = 'Statystyki zaawansowane';
  const THIS = /^Statystyki zaawansowane tego meczu/;
  const playersList = () =>
    [...(screen.getByLabelText('Zawodnik') as HTMLSelectElement).options].map(({ text }) => text);

  it('zakładka liczy wszystkie udostępnione mecze i zostaje po odświeżeniu', async () => {
    const fake = await open();
    expect(button('Mecze').getAttribute('aria-current')).toBe('page');
    await press(NAME);
    expect(button('Mecze: wszystkie (3)')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Mecze' })).toBeNull();
    expect(screen.getByRole('complementary', { name: 'Jak to liczymy' })).toBeTruthy();
    const rows = within(screen.getByRole('region', { name: 'Mecz po meczu' })).getAllByRole('rowheader');
    expect(rows.map((cell) => cell.textContent)).toEqual([
      'Zieloni13.12.2026', 'Dawni24.05.2026', 'Bez przeciwnikabez daty',
    ]);
    expect(window.location.hash).toBe(`#${CODE}`);

    cleanup();
    render(<Viewer reader={fake.reader} />);
    await settle();
    expect(button(NAME).getAttribute('aria-current')).toBe('page');
    await press('Mecze');
    expect(screen.getByRole('navigation', { name: 'Mecze' })).toBeTruthy();
  });

  it.each([['telefon', false], ['laptop', true]])('przycisk przy meczu wybiera tylko ten mecz: %s', async (_, isWide) => {
    setWidth(isWide);
    await open();
    await press(/Dawni/);
    await press(THIS);
    expect(button('Mecze: Dawni, 24.05.2026')).toBeTruthy();
    expect(screen.queryByRole('button', { name: THIS })).toBeNull();
    await act(async () => {
      window.history.back();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.getByRole('heading', { name: 'Czerwoni – Dawni' })).toBeTruthy();
  });

  it('wybór meczów i widok zostają takie same jak w aplikacji', async () => {
    await open();
    await press(NAME);
    await press('Mecze: wszystkie (3)');
    fireEvent.click(screen.getByRole('checkbox', { name: /Dawni/ }));
    await press(/^Pokaż 2/);
    expect(button('Mecze: 2 z 3')).toBeTruthy();
    await press('Zagrywka');
    await press('Mecze');
    await press(NAME);
    expect(button('Zagrywka').getAttribute('aria-pressed')).toBe('true');
  });

  it('ukryty zawodnik jest na końcu, bez nazwiska i numeru', async () => {
    const hide = (match: Match): Match => ({
      ...match,
      players: match.players.map((player) =>
        player.id === P(1) ? { ...player, name: 'Zawodnik ukryty', number: 0 } : player
      ),
    });
    const fake = fakeReader([hide(NEW), hide(OLD)]);
    fake.server.hiddenPlayers = [P(1)];
    await open(fake);
    await press(NAME);
    await press('Zawodnik');
    expect(playersList().at(-1)).toBe('Zawodnik ukryty');
    expect(playersList().filter((text) => /ukryty|^0/.test(text))).toHaveLength(1);
  });

  it('mówi, których meczów nie udało się pobrać, i pozwala spróbować ponownie', async () => {
    const fake = fakeReader();
    await open(fake);
    fake.server.match = { kind: 'offline' };
    await press(NAME);
    expect(screen.getByRole('alert').textContent).toContain('Zieloni, 13.12.2026; Dawni, 24.05.2026');
    expect(screen.getByRole('alert').textContent).toContain('Sprawdź połączenie');
    fake.server.match = null;
    await press('Spróbuj ponownie');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button('Mecze: wszystkie (3)')).toBeTruthy();
  });

  it('bez meczów nie ma zakładek', async () => {
    await open(fakeReader([]));
    expect(screen.queryByRole('button', { name: NAME })).toBeNull();
  });
});

describe('komunikaty', () => {
  it.each<[string, Answer<SharedTeam>, string]>([
    ['zły link', { kind: 'invalid' }, 'Link jest nieaktualny'],
    ['brak internetu', { kind: 'offline' }, 'Brak internetu'],
    ['uśpiona baza', { kind: 'unavailable' }, 'Chwilowo niedostępne'],
    ['pusta lista', { kind: 'ok', value: { name: 'Czerwoni', showsRecordings: false, matches: [] } }, 'Nie ma jeszcze meczów'],
  ])('%s', async (_, team, title) => {
    const fake = fakeReader();
    fake.server.team = team;
    await open(fake);
    expect(screen.getByRole('heading', { name: title })).toBeTruthy();
  });

  it('adres bez kodu nie pyta bazy', async () => {
    const { server } = await open(fakeReader(), '');
    expect(screen.getByText('Link jest nieaktualny')).toBeTruthy();
    expect(server.codes).toEqual([]);
  });

  it('ponowna próba pobiera dane jeszcze raz', async () => {
    const fake = fakeReader();
    const { team } = fake.server;
    fake.server.team = { kind: 'offline' };
    await open(fake);
    fake.server.team = team;
    await press('Spróbuj ponownie');
    expect(button(/Zieloni/)).toBeTruthy();
  });

  it('mecz, którego udostępnienie właśnie cofnięto, prowadzi do aktualnej listy', async () => {
    const fake = fakeReader();
    await open(fake);
    fake.server.match = { kind: 'invalid' };
    await press(/Zieloni/);
    expect(screen.getByText('Tego meczu już tu nie ma')).toBeTruthy();
    fake.server.team = { kind: 'ok', value: { name: 'Czerwoni', showsRecordings: false, matches: [listItem(OLD)] } };
    await press('Pokaż aktualną listę');
    expect(within(screen.getByRole('navigation', { name: 'Mecze' })).getAllByRole('button')).toHaveLength(1);
  });
});

describe('odczyt z bazy', () => {
  const document_ = JSON.parse(serializeMatch(NEW)) as object;

  function connect(answer: () => unknown) {
    const requests: { path: string; body: unknown; headers: Headers }[] = [];
    const reader = createSharedReader(() =>
      createClient('https://test.supabase.co', 'sb_publishable_test', {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: {
          fetch: async (input, init) => {
            requests.push({ path: String(input), body: JSON.parse(String(init?.body)), headers: new Headers(init?.headers) });
            return new Response(JSON.stringify(answer()), { status: 200, headers: { 'Content-Type': 'application/json' } });
          },
        },
      })
    );
    return { reader, requests };
  }

  it('kod jest w treści pytania, a nie w adresie', async () => {
    const { reader, requests } = connect(() => ({ name: 'Czerwoni', showsRecordings: false, matches: [] }));
    expect(await reader.readTeam(CODE)).toMatchObject({ kind: 'ok', value: { name: 'Czerwoni' } });
    expect(requests).toHaveLength(1);
    expect(requests[0].path).not.toContain(CODE);
    expect(requests[0].body).toEqual({ code: CODE });
  });

  it('domyślne połączenie pyta bazę z samym kluczem publicznym', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(null));
    vi.stubGlobal('fetch', fetch);
    expect(await createSharedReader().readTeam(CODE)).toEqual({ kind: 'invalid' });
    const [address, request] = fetch.mock.calls[0];
    const headers = new Headers(request?.headers);
    expect(String(address)).toBe(`${SUPABASE_URL}/rest/v1/rpc/shared_team`);
    expect(request?.method).toBe('POST');
    expect(headers.get('apikey')).toBe(SUPABASE_KEY);
    expect(headers.get('authorization')).toBe(`Bearer ${SUPABASE_KEY}`);
    vi.unstubAllGlobals();
  });

  it('niezmieniony mecz pobiera się raz, a zmieniony ponownie', async () => {
    const { reader, requests } = connect(() => ({ version: 'v1', hiddenPlayers: [P(1)], document: document_ }));
    const first = await reader.readMatch(CODE, { id: NEW.id, version: 'v1' });
    expect(first).toEqual({ kind: 'ok', value: { match: NEW, hiddenPlayers: [P(1)] } });
    expect(await reader.readMatch(CODE, { id: NEW.id, version: 'v1' })).toEqual(first);
    expect(requests).toHaveLength(1);
    await reader.readMatch(CODE, { id: NEW.id, version: 'v2' });
    expect(requests).toHaveLength(2);
  });

  it('brak danych to nieaktualny link, a nowszy zapis prosi o odświeżenie', async () => {
    expect(await connect(() => null).reader.readTeam(CODE)).toEqual({ kind: 'invalid' });
    const newer = connect(() => ({ version: 'v1', hiddenPlayers: [], document: { ...document_, formatVersion: 999 } }));
    expect(await newer.reader.readMatch(CODE, { id: NEW.id, version: 'v1' })).toEqual({ kind: 'outdated' });
  });

  it('bez odpowiedzi rozróżnia brak internetu i niedostępną bazę', async () => {
    const { reader } = connect(() => {
      throw new TypeError('Failed to fetch');
    });
    expect(await reader.readTeam(CODE)).toEqual({ kind: 'unavailable' });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(await reader.readTeam(CODE)).toEqual({ kind: 'offline' });
  });
});

describe('film i akcje', () => {
  const [FIRST, SECOND, REMOVED] = ['nagranie-1', 'nagranie-2', 'nagranie-3'];
  const recording = (id: string, videoId: string, isRemoved = false) => ({
    id, name: id, source: { kind: 'youtube' as const, videoId }, isRemoved,
  });
  // Kolejne zdarzenia dostają czas i nagranie; null: zapisane bez nagrania.
  const mark = (set: MatchSet, marks: ([string, number] | null)[], favorites: number[]): MatchSet => {
    let index = -1;
    return {
      ...set,
      timeline: set.timeline.map((entry) => {
        index += 1;
        const at = marks[index];
        return {
          ...(entry as GameEvent),
          isFavorite: favorites.includes(index),
          video: at ? { recordingId: at[0], seconds: at[1] } : null,
        };
      }),
    };
  };
  const first = mark(
    opponent(serve(serve(newSet(), 1, 'ace'), 1), 'opponent_point'),
    [[FIRST, 61], [SECOND, 30.5], null], [0]
  );
  const second = { ...mark(serve(newSet(), 2), [[REMOVED, 5]], []), id: newId(), number: 2 };
  const match: Match = {
    ...NEW,
    sets: [
      { ...first, recordings: [recording(FIRST, 'aaaaaaaaaaa'), recording(SECOND, 'bbbbbbbbbbb')] },
      { ...second, recordings: [recording(REMOVED, 'ccccccccccc', true)] },
    ],
  };

  async function watch(isWide = false) {
    installFakeYouTube();
    setWidth(isWide);
    const fake = fakeReader([match]);
    if (fake.server.team.kind === 'ok') {
      fake.server.team.value.showsRecordings = true;
    }
    await open(fake);
    if (!isWide) {
      await press(/Zieloni/);
    }
    await press('Film i akcje');
    return fake;
  }
  const actions = () => [...document.querySelectorAll('.film-event')].map((item) => item.textContent);

  it('kliknięcie akcji włącza film trochę wcześniej, a drugie nagranie zmienia się samo', async () => {
    await watch();
    const player = await playerReady();
    expect(player.options.videoId).toBe('aaaaaaaaaaa');
    fireEvent.click(button(/01:01/));
    expect([player.time, player.playerState]).toEqual([56, 1]);
    expect(button(/01:01/).getAttribute('aria-current')).toBe('true');

    fireEvent.click(button(/00:30/));
    const next = await playerReady();
    expect(next.options.videoId).toBe('bbbbbbbbbbb');
    expect([next.time, next.playerState]).toEqual([25.5, 1]);
    expect(FakePlayer.all.filter(({ isDestroyed }) => !isDestroyed)).toHaveLength(1);
  });

  it('gdy telefon wymaga kliknięcia w film, rusza on od wybranego momentu', async () => {
    await watch();
    const player = await playerReady();
    player.autoplayBlocked = true;
    fireEvent.click(button(/01:01/));
    expect(player.playerState).toBe(5);
    player.time = 0;
    player.autoplayBlocked = false;
    act(() => player.playVideo());
    expect(player.time).toBe(56);
  });

  it('akcji bez czasu nie da się kliknąć, a filtry się łączą', async () => {
    await watch();
    expect(actions()).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /Punkt przeciwnika/ })).toBeNull();
    await press('Wyróżnione');
    expect(actions()).toHaveLength(1);
    expect(actions()[0]).toContain('As');

    const player = screen.getByLabelText('Zawodnik') as HTMLSelectElement;
    fireEvent.change(player, { target: { value: P(2) } });
    expect(screen.getByText(/Nie ma tu wyróżnionych akcji/)).toBeTruthy();
    await press('Wyróżnione');
    fireEvent.change(player, { target: { value: P(1) } });
    expect(actions()).toHaveLength(2); // bez punktu przeciwnika
  });

  it('set z samym usuniętym nagraniem pokazuje akcje bez filmu', async () => {
    await watch();
    fireEvent.change(screen.getByLabelText('Set'), { target: { value: second.id } });
    expect(screen.getByText('Ten set nie ma nagrania.')).toBeTruthy();
    expect(actions()).toHaveLength(1);
    expect(document.querySelector('button.film-event')).toBeNull();
  });

  it('na laptopie film chowa listę meczów, a „‹ Mecze” ją przywraca', async () => {
    await watch(true);
    expect(screen.queryByRole('navigation', { name: 'Mecze' })).toBeNull();
    await press('‹ Mecze');
    expect(screen.getByRole('navigation', { name: 'Mecze' })).toBeTruthy();
    expect(screen.getAllByRole('table').length).toBeGreaterThan(0);
  });

  it('bez zgody na nagrania albo bez filmu nie ma przełącznika', async () => {
    await open(fakeReader([match]));
    await press(/Zieloni/);
    expect(screen.queryByRole('button', { name: 'Film i akcje' })).toBeNull();
    cleanup();
    const fake = fakeReader([OLD]);
    fake.server.team = { kind: 'ok', value: { name: 'Czerwoni', showsRecordings: true, matches: [listItem(OLD)] } };
    await open(fake);
    await press(/Dawni/);
    expect(screen.queryByRole('button', { name: 'Film i akcje' })).toBeNull();
  });

  const choose = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it('filtruje po rodzaju akcji, wyniku i punktach, a filtry da się wyczyścić', async () => {
    await watch();
    expect((screen.getByLabelText('Wynik akcji') as HTMLSelectElement).disabled).toBe(true);
    choose('Rodzaj akcji', 'serve');
    expect(actions()).toHaveLength(2);
    choose('Wynik akcji', 'ace');
    expect(actions()).toHaveLength(1);
    choose('Rodzaj akcji', 'lost');
    expect(actions()).toHaveLength(1);
    expect(actions()[0]).toContain('Punkt przeciwnika');
    await press('Wyczyść filtry');
    expect(actions()).toHaveLength(3);
  });

  it('„Następna” i „Poprzednia” włączają kolejne akcje z filmem', async () => {
    await watch();
    const player = await playerReady();
    expect((button('Poprzednia akcja') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button('Następna akcja'));
    expect(player.time).toBe(56);
    expect(screen.getByText('1 z 2')).toBeTruthy();
    fireEvent.click(button('Następna akcja'));
    expect((await playerReady()).time).toBe(25.5);
    expect((button('Następna akcja') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button('Poprzednia akcja'));
    expect((await playerReady()).time).toBe(56);
  });

  it('kropka na wykresie tylko podświetla akcję, a film gra dalej', async () => {
    await watch();
    const player = await playerReady();
    fireEvent.click(button(/01:01/));
    player.time = 75;
    choose('Rodzaj akcji', 'serve');
    const dots = screen.getAllByRole('button', { name: /^Pokaż na liście/ });
    expect(dots).toHaveLength(2);
    fireEvent.click(dots[1]);
    expect(player.time).toBe(75);
    expect(button(/00:30/).className).toContain('pointed');
    expect(button(/01:01/).getAttribute('aria-current')).toBeNull();
  });

  it('wykres się zwija i zostaje zwinięty po ponownym otwarciu', async () => {
    await watch();
    fireEvent.click(button(/Zwiń/));
    expect(screen.queryByRole('img', { name: /Przewaga punktowa/ })).toBeNull();
    cleanup();
    await watch();
    expect(button(/Przebieg seta/).getAttribute('aria-expanded')).toBe('false');
    localStorage.clear();
  });

  it('bez nagrań wykres i najdłuższe serie są przy statystykach', async () => {
    await open(fakeReader([match]));
    await press(/Zieloni/);
    expect(screen.getByRole('img', { name: /Przewaga punktowa/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Pokaż na liście/ })).toBeNull();
    await press('Set 2');
    expect(screen.getByText('W tym secie nie ma jeszcze punktów.')).toBeTruthy();
  });
});

describe('zakładka „Rozgrywki”', () => {
  const LEAGUE = { id: newId(), name: 'Liga AAA' };
  const CUP = { id: newId(), name: 'Puchar' };
  function withCompetitions() {
    const fake = fakeReader();
    fake.server.team = {
      kind: 'ok',
      value: {
        name: 'Czerwoni',
        showsRecordings: false,
        matches: [
          { ...listItem(UNDATED), competition: null, isFinished: false },
          { ...listItem(NEW), competition: LEAGUE, isFinished: true },
          { ...listItem(OLD), competition: CUP, isFinished: true },
        ],
      },
    };
    return fake;
  }
  const region = () => within(screen.getByRole('region', { name: 'Podsumowanie rozgrywek' }));
  const tile = (label: string) => region().getByText(label, { selector: 'dt' }).parentElement!.textContent;

  it('bez rozgrywek w udostępnionych meczach jej nie ma', async () => {
    await open();
    expect(screen.queryByRole('button', { name: 'Rozgrywki' })).toBeNull();
    expect(button('Statystyki zaawansowane')).toBeTruthy();
  });

  it('na telefonie pokazuje bilans, mecze i wyróżnionych z wybranych rozgrywek', async () => {
    await open(withCompetitions());
    expect(button('Zaawansowane')).toBeTruthy();
    await press('Rozgrywki');
    // Na początek te, w których grano ostatnio.
    expect(button('Liga AAA').getAttribute('aria-pressed')).toBe('true');
    expect(tile('Mecze wygrane : przegrane')).toContain('1:0');
    expect(tile('Małe punkty')).toContain('25:19');
    expect(region().getByText('Zieloni')).toBeTruthy();
    expect(region().queryByText('Dawni')).toBeNull();
    expect(region().getByRole('region', { name: 'Zagrywka, asy' }).textContent).toContain('1. #');
    await press('Puchar');
    expect(region().getByText('Dawni')).toBeTruthy();
  });

  it('ukryty zawodnik nie jest wyróżniany', async () => {
    const fake = withCompetitions();
    fake.server.hiddenPlayers = [P(1)];
    await open(fake);
    await press('Rozgrywki');
    expect(region().getByRole('region', { name: 'Zagrywka, asy' }).textContent).toContain('Jeszcze nikt');
  });

  it('otwiera mecz, a „Wstecz” przeglądarki wraca do rozgrywek', async () => {
    setWidth(true);
    await open(withCompetitions());
    await press('Rozgrywki');
    await press('Puchar');
    await press(/^Otwórz mecz: Dawni/);
    expect(screen.queryByRole('region', { name: 'Podsumowanie rozgrywek' })).toBeNull();
    await act(async () => {
      window.history.back();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(button('Puchar').getAttribute('aria-pressed')).toBe('true');
  });

  it('otwiera statystyki zaawansowane tylko z meczów tych rozgrywek', async () => {
    await open(withCompetitions());
    await press('Rozgrywki');
    await press('Statystyki zaawansowane z tych meczów');
    expect(screen.getByText(/mecze: 1, sety: 1/)).toBeTruthy();
  });
});
