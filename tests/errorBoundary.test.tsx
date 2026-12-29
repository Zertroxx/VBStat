// @vitest-environment jsdom
// Ekran awaryjny aplikacji i strony dla oglądających.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_KEY } from '../src/account/supabaseAccounts';
import ErrorBoundary from '../src/components/ErrorBoundary';
import { readMatchFile } from '../src/storage/matchFile';
import { serializeMatch } from '../src/storage/matchFormat';
import { STORAGE_KEY } from '../src/storage/matchStorage';
import { readRawMatch } from '../src/storage/rawMatch';
import { removeSecrets } from '../src/utils/errorReport';
import { matchOf, newSet, serve } from './helpers';

const CODE = 'b'.repeat(32);
const MATCH = matchOf([serve(newSet(), 1)], [1, 2, 3, 4, 5, 6]);

const button = (name: string) => screen.queryByRole('button', { name });
const click = (name: string) => act(async () => void fireEvent.click(button(name)!));

function Broken({ message }: { message: string }): never {
  throw new Error(message);
}

let files: Blob[];
let copied: string[];

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  files = [];
  URL.createObjectURL = vi.fn((blob: Blob) => {
    files.push(blob);
    return 'blob:x';
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  copied = [];
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text: string) => void copied.push(text) },
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function crash(isViewer = false, message = 'Zepsute') {
  const reload = vi.fn();
  render(
    <ErrorBoundary isViewer={isViewer} readMatch={isViewer ? undefined : readRawMatch} reload={reload}>
      <Broken message={message} />
    </ErrorBoundary>
  );
  return reload;
}

describe('aplikacja', () => {
  it('wraca do menu i kopiuje opis bez adresu e-mail', async () => {
    window.history.replaceState(null, '', '/#statystyki');
    const reload = crash(false, 'Zepsute u a@przyklad.pl');
    expect(screen.getByRole('heading').textContent).toBe('Coś poszło nie tak');
    expect(document.body.textContent).toContain('są w tej przeglądarce');
    await click('Kopiuj opis błędu');
    expect(copied[0]).toContain('Komunikat: Zepsute u …');
    expect(copied[0]).toContain('Wersja aplikacji: dev');
    expect(copied[0]).not.toContain('przyklad');
    expect(screen.getByRole('status').textContent).toContain('Skopiowano');
    await click('Wróć do menu');
    expect(window.location.hash).toBe('');
    expect(reload).toHaveBeenCalled();
  });

  it('nieudane kopiowanie podpowiada, co zrobić', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    crash();
    await click('Kopiuj opis błędu');
    expect(screen.getByRole('status').textContent).toContain('Nie udało się skopiować');
  });

  it('bez meczu nie ma przycisku pobierania', () => {
    crash();
    expect(button('Pobierz mecz do pliku')).toBeNull();
  });

  it.each([
    ['bez logowania', () => localStorage.setItem(STORAGE_KEY, serializeMatch(MATCH))],
    [
      'po zalogowaniu',
      () => {
        localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ id: 'u', email: 'a@przyklad.pl' }));
        localStorage.setItem('vbstat:database:u:current', MATCH.id);
        localStorage.setItem(`vbstat:database:u:match:${MATCH.id}`, serializeMatch(MATCH));
      },
    ],
  ])('pobiera mecz do pliku, który da się wczytać (%s)', async (_, prepare) => {
    prepare();
    crash();
    await click('Pobierz mecz do pliku');
    const result = await readMatchFile(new File([await files[0].text()], 'mecz.json'));
    expect(result).toMatchObject({ match: { id: MATCH.id }, skipped: 0 });
  });

  it('uszkodzony zapis pobiera tak, jak jest', async () => {
    localStorage.setItem(STORAGE_KEY, '{uszkodzony');
    crash();
    await click('Pobierz mecz do pliku');
    expect(await files[0].text()).toBe('{uszkodzony');
  });
});

describe('strona dla oglądających', () => {
  it('nie pokazuje kodu linku, a „Spróbuj ponownie” zostawia go w adresie', async () => {
    window.history.replaceState({ matchId: 'x' }, '', `/ogladaj#${CODE}`);
    const reload = crash(true, `Błąd ${CODE} na http://localhost/ogladaj#${CODE}`);
    expect(document.body.textContent).toContain('Tej strony nie udało się pokazać.');
    expect(document.body.textContent).not.toContain('przeglądarce. Ostatnie');
    expect(document.body.textContent).not.toContain(CODE);
    expect(button('Pobierz mecz do pliku')).toBeNull();
    await click('Kopiuj opis błędu');
    expect(copied[0]).not.toContain(CODE);
    await click('Spróbuj ponownie');
    expect(window.history.state).toBeNull();
    expect(window.location.hash).toBe(`#${CODE}`);
    expect(reload).toHaveBeenCalled();
  });

  it('usuwa też krótki fragment adresu po „#”', () => {
    expect(removeSecrets('at https://x.pl/ogladaj#abc:1:2)', '#abc')).toBe('at https://x.pl/ogladaj#…)');
  });
});
