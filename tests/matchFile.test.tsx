// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addRecording, createRecording, createVideoMark } from '../src/domain/recordings';
import { addEvent, finishSet } from '../src/domain/setOperations';
import { matchFileName, readMatchFile } from '../src/storage/matchFile';
import { FORMAT_VERSION, serializeMatch } from '../src/storage/matchFormat';
import {
  BACKUP_KEY,
  loadMatch,
  loadPreviousMatch,
  PREVIOUS_KEY,
  saveMatch,
  savePreviousMatch,
  STORAGE_KEY,
  upgradeBackupKey,
} from '../src/storage/matchStorage';
import type { Match } from '../src/types';
import { installFakeYouTube, playerReady } from './fakeYouTube';
import { newId } from '../src/utils/ids';
import { renderMatch, matchOf, newSet, serve } from './helpers';

beforeEach(() => {
  localStorage.clear();
  installFakeYouTube();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const film = createRecording('Cały mecz', { kind: 'youtube', videoId: 'WH3BUlqTc-4' });

// Mecz z nagraniem, timestampem, korektą cofania i zakończonym setem.
function playedMatch(): Match {
  let set = addRecording(serve(newSet(), 1, 'ace'), film);
  set = addEvent(set, {
    kind: 'opponent',
    video: createVideoMark(film.id, 66.3),
    type: 'opponent_point',
  });
  return matchOf([finishSet(set, { us: 25, opponent: 20 })], [1, 2, 3, 4, 5, 6]);
}

const otherMatch = () => matchOf([serve(newSet(), 2)], [1, 2]);

const fileOf = (text: string, name = 'mecz.json') => new File([text], name);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
// Pliki i kopia meczu są na ekranie „Dane meczu”.
function openDetails() {
  if (!screen.queryByRole('button', { name: 'Wróć do rejestrowania' })) {
    click('Dane meczu');
  }
}
function choose(file: File) {
  openDetails();
  fireEvent.change(screen.getByLabelText('Plik z meczem'), { target: { files: [file] } });
}
function restore() {
  openDetails();
  click('Przywróć poprzedni mecz');
  click('Przywróć mecz');
}
const question = () => screen.findByRole('region', { name: 'Wczytać mecz z pliku?' });
const current = () => loadMatch().match;

describe('plik meczu', () => {
  it('ma w nazwie datę i godzinę', () => {
    expect(matchFileName(new Date(2026, 0, 5, 8, 3))).toBe('vbstat-mecz-2026-01-05-0803.json');
  });

  it('odczytuje mecz bez zmian razem z cofaniem i datą zapisu', async () => {
    const match = playedMatch();
    const text = serializeMatch(match, { exportedAt: '2026-12-24T10:00:00.000Z' });
    const result = await readMatchFile(fileOf(text));
    expect(result).toMatchObject({ match, skipped: 0 });
    expect('exportedAt' in result && result.exportedAt).toContain('24.12.2026');
  });

  it('aktualizuje plik ze starszej wersji i niczego nie zapisuje w przeglądarce', async () => {
    const text = JSON.stringify({
      formatVersion: 2,
      match: {
        activePlayers: [1],
        currentSetId: 1,
        sets: [
          {
            id: 1,
            number: 1,
            config: null,
            status: 'in_progress',
            officialScore: null,
            timeline: [
              { kind: 'opponent', id: 1, timeSeconds: 0, type: 'opponent_point', isFavorite: false },
            ],
            undo: [],
          },
        ],
      },
    });
    const result = await readMatchFile(fileOf(text));
    expect('match' in result && result.match.sets[0].timeline[0]).toMatchObject({ video: null });
    expect(localStorage.getItem(upgradeBackupKey(2))).toBeNull();
    await readMatchFile(fileOf('{'));
    expect(localStorage.getItem(BACKUP_KEY)).toBeNull();
  });

  it.each([
    ['zwykły tekst', 'to nie mecz', 'nie zawiera meczu'],
    ['inny plik JSON', '{"name":"vbstat"}', 'nie zawiera meczu'],
    ['pusty plik', '', 'nie zawiera meczu'],
    [
      'nowsza wersja',
      JSON.stringify({ formatVersion: FORMAT_VERSION + 1, match: {} }),
      'z nowszej wersji',
    ],
  ])('odrzuca: %s', async (_name, text, message) => {
    const result = await readMatchFile(fileOf(text));
    expect('problem' in result && result.problem).toContain(message);
  });

  it('nie próbuje czytać ogromnego pliku, np. filmu', async () => {
    const file = fileOf('', 'mecz.mp4');
    Object.defineProperty(file, 'size', { value: 4e9 });
    const read = vi.spyOn(file, 'text');
    expect(await readMatchFile(file)).toHaveProperty('problem');
    expect(read).not.toHaveBeenCalled();
  });

  it('opisuje problem z dyskiem', async () => {
    const file = fileOf('{}');
    vi.spyOn(file, 'text').mockRejectedValue(new Error('NotReadableError'));
    const result = await readMatchFile(file);
    expect('problem' in result && result.problem).toContain('czy dysk jest podłączony');
  });

  it('pomija nagranie z niepoprawnym ID filmu', async () => {
    const text = serializeMatch(playedMatch()).replaceAll('WH3BUlqTc-4', '../../inny?x=1');
    const result = await readMatchFile(fileOf(text));
    expect(result).toMatchObject({ skipped: 1 });
    expect('match' in result && result.match.sets[0].recordings).toEqual([]);
  });
});

describe('eksport i import w aplikacji', () => {
  it('przenosi mecz na inny komputer razem z timestampami', async () => {
    // Komputer A.
    const match = playedMatch();
    saveMatch(match);
    let exported: Blob | null = null;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      exported = blob;
      return 'blob:mecz';
    }) as typeof URL.createObjectURL;
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { unmount } = renderMatch();
    click('Dane meczu');
    click('Eksportuj mecz');
    expect(download).toHaveBeenCalledOnce();
    const text = await exported!.text();
    unmount();

    // Komputer B: pusta przeglądarka.
    localStorage.clear();
    renderMatch();
    choose(fileOf(text));
    expect((await question()).textContent).toContain('sety: 1, zdarzenia: 2');
    click('Wczytaj mecz');
    await screen.findByText('Wczytano mecz z pliku.');
    // Zapis następuje chwilę po pokazaniu komunikatu.
    await waitFor(() => expect(current()).toEqual(match));
    expect(localStorage.getItem(PREVIOUS_KEY)).toBeNull();

    const player = await playerReady();
    expect(player.options.videoId).toBe('WH3BUlqTc-4');
    click('Pokaż moment 01:06 w nagraniu Cały mecz');
    expect([player.time, player.playerState]).toEqual([66.3, 2]);
    click('Otwórz ponownie');
    expect(screen.getByRole('button', { name: 'Zarejestruj akcję' })).toBeTruthy();
  });

  it('zachowuje zastąpiony mecz i pozwala wracać w obie strony', async () => {
    const before = otherMatch();
    const imported = playedMatch();
    saveMatch(before);
    renderMatch();
    click('Dane meczu');
    expect(screen.queryByRole('button', { name: 'Przywróć poprzedni mecz' })).toBeNull();

    choose(fileOf(serializeMatch(imported)));
    expect((await question()).textContent).toMatch(/Bieżący mecz.*zdarzenia: 1.*Zostanie jako poprzedni mecz/);
    click('Wczytaj mecz');
    await screen.findByText(/Wczytano mecz z pliku/);
    await waitFor(() => expect(current()).toEqual(imported));
    expect(loadPreviousMatch()).toEqual(before);

    restore();
    expect(current()).toEqual(before);
    expect(loadPreviousMatch()).toEqual(imported);
    restore();
    expect(current()).toEqual(imported);
  });

  it('kopia jest dostępna także po ponownym uruchomieniu', () => {
    const previous = playedMatch();
    savePreviousMatch(previous);
    renderMatch();
    restore();
    expect(current()).toEqual(previous);
  });

  it('rezygnacja i zły plik niczego nie zmieniają', async () => {
    const before = otherMatch();
    saveMatch(before);
    renderMatch();
    choose(fileOf(serializeMatch(playedMatch())));
    await question();
    click('Anuluj');
    expect(screen.queryByRole('region', { name: 'Wczytać mecz z pliku?' })).toBeNull();
    choose(fileOf('to nie mecz', 'notatki.json'));
    expect((await screen.findByRole('alert')).textContent).toContain('notatki.json');
    expect(current()).toEqual(before);
    expect(loadPreviousMatch()).toBeNull();
    click('Zamknij');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('uprzedza o uszkodzonym pliku', async () => {
    const broken = JSON.parse(serializeMatch(playedMatch()));
    broken.match.sets[0].timeline.push({ kind: 'score', id: newId(), team: 'us', delta: 7 });
    renderMatch();
    choose(fileOf(JSON.stringify(broken)));
    expect((await question()).textContent).toContain('Pominięte elementy: 1');
  });

  it('bez miejsca na kopię nie zastępuje meczu', async () => {
    const before = otherMatch();
    saveMatch(before);
    renderMatch();
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === PREVIOUS_KEY) {
        throw new Error('QuotaExceededError');
      }
      setItem.call(this, key, value);
    });
    choose(fileOf(serializeMatch(playedMatch())));
    await question();
    click('Wczytaj mecz');
    expect((await screen.findByRole('alert')).textContent).toContain('nic nie zmieniono');
    expect(current()).toEqual(before);
  });

  it('gdy zapis jest zablokowany, można eksportować, ale nie importować', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ formatVersion: FORMAT_VERSION + 1, match: {} })
    );
    renderMatch();
    click('Dane meczu');
    const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
    expect(button('Importuj mecz').disabled).toBe(true);
    expect(button('Eksportuj mecz').disabled).toBe(false);
  });

  it('zamyka formularze i edycję dotyczące poprzedniego meczu', async () => {
    saveMatch(otherMatch());
    renderMatch();
    click('Edytuj zdarzenie');
    click('Zakończ set');
    expect(screen.getByRole('button', { name: 'Zapisz wynik i zakończ' })).toBeTruthy();
    choose(fileOf(serializeMatch(otherMatch())));
    await question();
    click('Wczytaj mecz');
    await screen.findByText(/Wczytano mecz/);
    expect(screen.queryByRole('button', { name: 'Zapisz wynik i zakończ' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Zarejestruj akcję' })).toBeTruthy();
  });
});
