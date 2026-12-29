// @vitest-environment jsdom
// Informacja o nowej wersji: sprawdzanie po powrocie do karty i pasek w menu.
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNewVersion } from '../src/app/useNewVersion';
import App from '../src/app/App';
import { reloadPage } from '../src/utils/reloadPage';
import { describeVersion } from '../src/utils/version';
import { installFakeYouTube } from './fakeYouTube';
import { createMemoryStores } from './memoryStores';

const BUILT = vi.hoisted(() => new Date(2026, 11, 29, 12, 40).toISOString());
vi.mock('../src/utils/version', async (original) => ({ ...(await original()), APP_VERSION: BUILT }));
vi.mock('../src/utils/reloadPage', () => ({ reloadPage: vi.fn() }));

let answer: () => Promise<Response>;
const request = vi.fn((_url: string, _options?: RequestInit) => answer());
const published = (version: unknown) => async () => new Response(JSON.stringify({ version }));

const comeBack = (isHidden = false) =>
  act(async () => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: isHidden });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
const later = (minutes: number) => vi.setSystemTime(Date.now() + minutes * 60_000);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 1, 12, 0) });
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  installFakeYouTube();
  answer = published(BUILT);
  vi.stubGlobal('fetch', request);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('sprawdzanie', () => {
  it('pyta po powrocie do karty, najwyżej raz na 15 minut', async () => {
    const { result } = renderHook(() => useNewVersion(), { wrapper: StrictMode });
    expect(request).not.toHaveBeenCalled();
    await comeBack(true);
    expect(request).not.toHaveBeenCalled();
    await comeBack();
    expect(request).toHaveBeenCalledWith('/version.json', { cache: 'no-store' });
    expect(result.current).toBe(false);
    answer = published('nowsza');
    later(14);
    await comeBack();
    expect(request).toHaveBeenCalledTimes(1);
    later(2);
    await comeBack();
    expect(result.current).toBe(true);
  });

  it.each([
    ['brak internetu', async () => Promise.reject(new TypeError('offline'))],
    ['brak pliku', async () => new Response('{"version":"x"}', { status: 404 })],
    ['strona zamiast JSON', async () => new Response('<!doctype html>')],
    ['inny JSON', published(5)],
    ['null', async () => new Response('null')],
  ])('pomija po cichu: %s', async (_, respond) => {
    answer = respond;
    const { result } = renderHook(() => useNewVersion());
    await comeBack();
    expect(request).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);
  });

  it('w wersji bez numeru w ogóle nie pyta', async () => {
    renderHook(() => useNewVersion('dev'));
    await comeBack();
    expect(request).not.toHaveBeenCalled();
  });
});

it('menu pokazuje wersję, a po publikacji pasek z „Odśwież”', async () => {
  const memory = createMemoryStores();
  render(<App stores={memory.stores} allowsLocalWork />, { wrapper: StrictMode });
  expect(screen.getByText('Wersja z 29.12.2026, 12:40')).toBeTruthy();
  expect(describeVersion('dev')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Odśwież' })).toBeNull();
  answer = published('nowsza');
  await comeBack();
  expect(document.body.textContent).toContain('Jest nowa wersja aplikacji.');
  expect(reloadPage).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Odśwież' }));
  expect(reloadPage).toHaveBeenCalledTimes(1);
});
