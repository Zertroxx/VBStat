// @vitest-environment jsdom
// Strona dla oglądających: mecze i statystyki z linku, komunikaty i odczyt z bazy.
import { createClient } from '@supabase/supabase-js';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { finishSet } from '../src/domain/setOperations';
import { serializeMatch } from '../src/storage/matchFormat';
import type { Match } from '../src/types';
import { newId } from '../src/utils/ids';
import type { Id } from '../src/utils/ids';
import { createSharedReader } from '../src/viewer/sharedReader';
import type { Answer, SharedMatch, SharedReader, SharedTeam } from '../src/viewer/sharedReader';
import Viewer from '../src/viewer/Viewer';
import { matchOf, newSet, P, serve } from './helpers';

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
    team: { kind: 'ok', value: { name: 'Czerwoni', matches: matches.map((match) => listItem(match)) } } as Answer<SharedTeam>,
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

describe('komunikaty', () => {
  it.each<[string, Answer<SharedTeam>, string]>([
    ['zły link', { kind: 'invalid' }, 'Link jest nieaktualny'],
    ['brak internetu', { kind: 'offline' }, 'Brak internetu'],
    ['uśpiona baza', { kind: 'unavailable' }, 'Chwilowo niedostępne'],
    ['pusta lista', { kind: 'ok', value: { name: 'Czerwoni', matches: [] } }, 'Nie ma jeszcze meczów'],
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
    fake.server.team = { kind: 'ok', value: { name: 'Czerwoni', matches: [listItem(OLD)] } };
    await press('Pokaż aktualną listę');
    expect(screen.getAllByRole('button')).toHaveLength(1);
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
    const { reader, requests } = connect(() => ({ name: 'Czerwoni', matches: [] }));
    expect(await reader.readTeam(CODE)).toMatchObject({ kind: 'ok', value: { name: 'Czerwoni' } });
    expect(requests).toHaveLength(1);
    expect(requests[0].path).not.toContain(CODE);
    expect(requests[0].body).toEqual({ code: CODE });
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
