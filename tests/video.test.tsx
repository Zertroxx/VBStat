// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadMatch } from '../src/storage/matchStorage';
import type { VideoState } from '../src/video/videoController';
import { createYouTubeController } from '../src/video/youtubeController';
import { parseYouTubeLink } from '../src/video/youtubeLink';
import { currentPlayer, FakePlayer, installFakeYouTube, playerReady } from './fakeYouTube';
import { renderMatch, events, P } from './helpers';

const LINK_1 = 'https://youtu.be/WH3BUlqTc-4?is=xGIt_I-uOEz0PuI3';
const LINK_2 = 'https://www.youtube.com/watch?v=abcdefghijk&t=30s';

beforeEach(() => {
  localStorage.clear();
  installFakeYouTube();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe('link z YouTube', () => {
  it.each([
    LINK_1,
    'youtu.be/WH3BUlqTc-4',
    ' https://www.youtube.com/watch?app=desktop&v=WH3BUlqTc-4&list=abc ',
    'https://m.youtube.com/watch?v=WH3BUlqTc-4',
    'https://www.youtube.com/live/WH3BUlqTc-4?feature=share',
    'https://www.youtube.com/embed/WH3BUlqTc-4',
    'https://youtube.com/shorts/WH3BUlqTc-4',
  ])('rozpoznaje %s', (link) => {
    expect(parseYouTubeLink(link)).toBe('WH3BUlqTc-4');
  });

  it.each([
    '',
    'mecz z soboty',
    'https://youtu.be/',
    'https://youtu.be/za-krotkie',
    'https://www.youtube.com/@PilkaNaHali',
    'https://example.com/watch?v=WH3BUlqTc-4',
    'https://youtube.com.example.com/watch?v=WH3BUlqTc-4',
  ])('odrzuca „%s”', (link) => {
    expect(parseYouTubeLink(link)).toBeNull();
  });
});

describe('sterowanie filmem', () => {
  async function createController() {
    const container = document.createElement('div');
    const states: VideoState[] = [];
    const controller = createYouTubeController(container, 'WH3BUlqTc-4', (state) =>
      states.push(state)
    );
    await Promise.resolve();
    const player = currentPlayer();
    return { container, controller, player, ready: () => player.options.events.onReady(), states };
  }

  it('nie podaje czasu, dopóki film nie ruszy', async () => {
    const { controller, player, ready, states } = await createController();
    expect(controller.getTime()).toBeNull();
    ready();
    expect(controller.getTime()).toBeNull();
    controller.play();
    player.time = 12.34;
    expect(controller.getTime()).toBe(12.34);
    expect(states.at(-1)).toMatchObject({ isPlaying: true, hasTime: true });
  });

  it('skok zatrzymuje film dokładnie w zapisanym momencie', async () => {
    const { controller, player, ready } = await createController();
    ready();
    controller.play();
    controller.showAt(66.3);
    expect([player.time, player.playerState]).toEqual([66.3, 2]);
    controller.showAt(10);
    expect([player.time, player.playerState]).toEqual([10, 2]);
  });

  it('skok przed uruchomieniem filmu pokazuje kadr bez dźwięku i oddaje dźwięk', async () => {
    const { controller, player, ready } = await createController();
    const mute = vi.spyOn(player, 'mute');
    controller.showAt(66.3); // film jeszcze się wczytuje
    ready();
    expect(mute).toHaveBeenCalled();
    expect([player.time, player.playerState, player.muted]).toEqual([66.3, 2, false]);
    expect(controller.getTime()).toBe(66.3);
    // Późniejsze włączenie przez użytkownika nie jest zatrzymywane.
    player.playVideo();
    expect(player.playerState).toBe(1);
  });

  it('gdy przeglądarka blokuje autoodtwarzanie, film można włączyć ręcznie', async () => {
    const { controller, player, ready } = await createController();
    ready();
    player.autoplayBlocked = true;
    controller.showAt(66.3);
    expect(player.muted).toBe(false);
    expect(controller.getTime()).toBeNull();
    player.autoplayBlocked = false;
    controller.play();
    expect([player.time, player.playerState]).toEqual([66.3, 1]);
  });

  it('początek od podanego momentu nie włącza filmu i nie podaje czasu', async () => {
    const container = document.createElement('div');
    const controller = createYouTubeController(container, 'WH3BUlqTc-4', () => {});
    controller.startAt(61.3);
    await Promise.resolve();
    const player = currentPlayer();
    expect(player.options.playerVars.start).toBe(61);
    player.options.events.onReady();
    expect([player.playerState, controller.getTime()]).toEqual([5, null]);
    controller.play();
    expect([player.time, player.playerState]).toEqual([61, 1]);
  });

  it('gdy YouTube pominie podany początek, film sam do niego przeskakuje, ale tylko raz', async () => {
    const { controller, player, ready } = await createController();
    controller.startAt(61.3); // za późno na ustawienie przy tworzeniu odtwarzacza
    ready();
    player.playVideo(); // kliknięcie w sam film
    expect([player.time, player.playerState]).toEqual([61, 1]);
    controller.seek(20);
    controller.pause();
    controller.play();
    expect(player.time).toBe(20);
  });

  it('kliknięty czas jest ważniejszy niż podany początek', async () => {
    const { controller, player, ready } = await createController();
    controller.startAt(61);
    ready();
    controller.showAt(30);
    controller.play();
    expect(player.time).toBe(30);
  });

  it('przewija od nowej pozycji, nawet gdy YouTube podaje jeszcze starą', async () => {
    const { controller, player, ready } = await createController();
    ready();
    controller.play();
    player.time = 100;
    const seek = vi.spyOn(player, 'seekTo').mockImplementation(() => {});
    controller.seek(controller.getTime()! - 5);
    controller.seek(controller.getTime()! - 5);
    expect(seek.mock.calls.map(([seconds]) => seconds)).toEqual([95, 90]);
    controller.seek(-3);
    controller.seek(9999);
    expect(seek.mock.calls.slice(2).map(([seconds]) => seconds)).toEqual([0, 6000]);
  });

  it('szybkie kroki po 1 s sumują się, choć YouTube podaje jeszcze starą pozycję', async () => {
    const { controller, player, ready } = await createController();
    ready();
    controller.play();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    player.time = 100;
    const seek = vi.spyOn(player, 'seekTo').mockImplementation(() => {});
    const step = (seconds: number) => controller.seek(controller.getTime()! + seconds);
    step(-1);
    step(-1);
    step(-1);
    expect(seek.mock.calls.map(([seconds]) => seconds)).toEqual([99, 98, 97]);

    // Film dotarł do celu i gra dalej: liczy się jego prawdziwy czas.
    clock.mockReturnValue(1_000_400);
    player.time = 97.4;
    expect(controller.getTime()).toBe(97.4);
    step(1);
    step(1);
    expect(seek.mock.calls.slice(3).map(([seconds]) => seconds)).toEqual([98.4, 99.4]);

    // Po chwili zawsze obowiązuje czas podany przez YouTube.
    clock.mockReturnValue(1_002_000);
    player.time = 60;
    expect(controller.getTime()).toBe(60);
    clock.mockRestore();
  });

  it('opisuje błąd filmu i nie podaje wtedy czasu', async () => {
    const { controller, player, ready, states } = await createController();
    ready();
    controller.play();
    player.options.events.onError({ data: 150 });
    expect(controller.getTime()).toBeNull();
    expect(states.at(-1)?.error).toContain('nie pozwala');
  });

  it('po usunięciu z ekranu sprząta i nic już nie zgłasza', async () => {
    const { container, controller, player, ready, states } = await createController();
    controller.destroy();
    const count = states.length;
    ready();
    expect(player.isDestroyed).toBe(true);
    expect(container.childElementCount).toBe(0);
    expect(states).toHaveLength(count);
  });
});

describe('nagrania i timestampy w aplikacji', () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const saved = () => loadMatch().match!;
  const marks = () => events(saved().sets[0]).map((event) => event.video?.seconds ?? null);

  function configure() {
    click('P1');
    click('Nasza zagrywka');
    click('Zapisz konfigurację');
  }

  function register(player: RegExp, action: string, result: string) {
    click(player);
    click(action);
    click(result);
    click('Zarejestruj akcję');
  }

  // Sekcja nagrań jest zwinięta, gdy set ma już nagranie.
  function openRecordings() {
    const toggle = screen.getByRole('button', { name: /Nagrania seta/ });
    if (toggle.getAttribute('aria-expanded') === 'false') {
      fireEvent.click(toggle);
    }
  }

  function addRecording(link: string, name = '') {
    openRecordings();
    if (!screen.queryByLabelText('Link do nagrania z YouTube')) {
      click('Dodaj nagranie');
    }
    fireEvent.change(screen.getByLabelText('Link do nagrania z YouTube'), {
      target: { value: link },
    });
    fireEvent.change(screen.getByLabelText('Nazwa nagrania'), { target: { value: name } });
    click('Dodaj');
    openRecordings();
  }

  function finish() {
    click('Zakończ set');
    fireEvent.change(screen.getByLabelText('My'), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText('Przeciwnik'), { target: { value: '20' } });
    click('Zapisz wynik i zakończ');
  }

  // Film gra i pokazuje podaną sekundę.
  async function playAt(seconds: number) {
    const player = await playerReady();
    click('Odtwórz');
    player.time = seconds;
    return player;
  }

  it('bez nagrania i przed włączeniem filmu zdarzenia zapisują się bez czasu', async () => {
    renderMatch();
    configure();
    register(/Igor T\./, 'Zagrywka', 'As');
    expect(screen.queryByText(/Bez czasu nagrania/)).toBeNull();

    addRecording(LINK_1);
    await playerReady();
    expect(screen.getByText(/Bez czasu nagrania/)).toBeTruthy();
    register(/Igor T\./, 'Zagrywka', 'As');
    expect(marks()).toEqual([null, null]);
  });

  it('zapisuje czas z chwili kliknięcia i nie zatrzymuje filmu', async () => {
    renderMatch({ wrapper: StrictMode });
    configure();
    addRecording(LINK_1, 'Cały mecz');
    const player = await playAt(60);
    expect(player.options.videoId).toBe('WH3BUlqTc-4');

    click(/Igor T\./);
    click('Zagrywka');
    player.time = 66.26;
    click('Udana');
    player.time = 67.44;
    click('Zarejestruj akcję');
    player.time = 70;
    click('Punkt przeciwnika');
    player.time = 80;
    click('Błąd przeciwnika');

    expect(marks()).toEqual([67.4, 70, 80]);
    expect(player.playerState).toBe(1);
    const [recording] = saved().sets[0].recordings;
    expect(recording.name).toBe('Cały mecz');
    expect(events(saved().sets[0])[0].video?.recordingId).toBe(recording.id);
  });

  it('kliknięcie czasu skacze 5 s przed moment i nie czyści formularza', async () => {
    renderMatch();
    configure();
    addRecording(LINK_1);
    const player = await playAt(66.3);
    register(/Igor T\./, 'Zagrywka', 'As');
    player.time = 300;
    click(/Tomek K\./);
    click('Atak');
    click(/Pokaż moment 01:06/);
    expect([player.time, player.playerState]).toEqual([61.3, 2]);
    expect(screen.getByRole('button', { name: 'Atak' }).className).toContain('selected');
    expect(screen.getByRole('button', { name: 'Odtwórz' })).toBeTruthy();
  });

  it('czas z pierwszych sekund filmu przenosi na jego początek i sam się nie zmienia', async () => {
    renderMatch();
    configure();
    addRecording(LINK_1);
    const player = await playAt(3);
    register(/Igor T\./, 'Zagrywka', 'As');
    player.time = 300;
    click(/Pokaż moment 00:03/);
    expect([player.time, player.playerState]).toEqual([0, 2]);
    expect(marks()).toEqual([3]);
  });

  it('edycja zdarzeń nie zmienia timestampów', async () => {
    renderMatch();
    configure();
    addRecording(LINK_1);
    const player = await playAt(10);
    register(/Igor T\./, 'Zagrywka', 'As');
    player.time = 20;
    click('Punkt przeciwnika');
    player.time = 500;
    fireEvent.click(screen.getAllByRole('button', { name: 'Edytuj zdarzenie' }).toReversed()[0]);
    click(/Tomek K\./);
    click('Zapisz zmiany');
    fireEvent.click(screen.getAllByRole('button', { name: 'Edytuj zdarzenie' }).toReversed()[1]);
    click('Błąd przeciwnika');
    expect(marks()).toEqual([10, 20]);
    expect(events(saved().sets[0])[0]).toMatchObject({ playerId: P(2) });
  });

  it('przełącza nagrania: zdarzenia, skoki i zapamiętana pozycja', async () => {
    renderMatch();
    configure();
    addRecording(LINK_1, 'Część 1');
    const first = await playAt(100);
    register(/Igor T\./, 'Zagrywka', 'As');

    // Dodanie drugiego nagrania nie przerywa pierwszego.
    addRecording(LINK_2, 'Część 2');
    expect(currentPlayer()).toBe(first);
    first.time = 150;

    click('2. Część 2');
    expect(first.isDestroyed).toBe(true);
    await playAt(5);
    register(/Igor T\./, 'Zagrywka', 'As');
    const [one, two] = saved().sets[0].recordings;
    expect(events(saved().sets[0]).map((event) => event.video)).toEqual([
      { recordingId: one.id, seconds: 100 },
      { recordingId: two.id, seconds: 5 },
    ]);

    // Timestamp z pierwszego nagrania przełącza film i skacze.
    click(/Pokaż moment 01:40 w nagraniu Część 1/);
    const again = await playerReady();
    expect(again.options.videoId).toBe('WH3BUlqTc-4');
    expect([again.time, again.playerState]).toEqual([95, 2]);

    // Powrót do drugiego: film stoi tam, gdzie był.
    click('2. Część 2');
    const second = await playerReady();
    expect([second.time, second.playerState]).toEqual([5, 2]);
  });

  it('po usunięciu nagrania czas jest widoczny, ale nieaktywny; ten sam link go przywraca', async () => {
    renderMatch();
    configure();
    addRecording(LINK_1, 'Mecz');
    await playAt(66);
    register(/Igor T\./, 'Zagrywka', 'As');
    click('Usuń nagranie Mecz');
    expect(screen.queryByRole('button', { name: /Pokaż moment/ })).toBeNull();
    expect(screen.getByText('01:06')).toBeTruthy();
    expect(screen.getByText('1. Mecz (usunięte)')).toBeTruthy();
    expect(marks()).toEqual([66]);
    expect(FakePlayer.all.every((player) => player.isDestroyed)).toBe(true);

    addRecording(LINK_1);
    click(/Pokaż moment 01:06 w nagraniu Mecz/);
    expect(saved().sets[0].recordings).toHaveLength(1);
  });

  it('odrzuca zły i powtórzony link, a nazwę można zmienić', async () => {
    renderMatch();
    addRecording('https://example.com/film');
    expect(screen.getByText(/nie wygląda na link/)).toBeTruthy();
    addRecording(LINK_1);
    addRecording('youtu.be/WH3BUlqTc-4');
    expect(screen.getByText(/już jest w tym secie: „Nagranie 1”/)).toBeTruthy();
    click('Zmień nazwę nagrania Nagranie 1');
    fireEvent.change(screen.getByLabelText('Nowa nazwa nagrania'), {
      target: { value: 'Pierwsza połowa' },
    });
    click('Zapisz');
    expect(saved().sets[0].recordings.map((item) => item.name)).toEqual(['Pierwsza połowa']);
  });

  it('w zakończonym secie timestampy działają, a set można otworzyć i edytować', async () => {
    renderMatch();
    configure();
    addRecording(LINK_1);
    const player = await playAt(30);
    register(/Igor T\./, 'Zagrywka', 'As');
    player.time = 90;
    finish();
    click(/Pokaż moment 00:30/);
    expect([player.time, player.playerState]).toEqual([25, 2]);
    addRecording(LINK_2);
    expect(saved().sets[0].recordings).toHaveLength(2);

    click('Otwórz ponownie');
    // Tuż po skoku liczy się jego cel, więc film musi chwilę pograć.
    const later = Date.now() + 5000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    player.time = 95;
    register(/Igor T\./, 'Zagrywka', 'As');
    expect(marks()).toEqual([30, 95]);
    clock.mockRestore();
  });

  it('każdy set ma swoje nagrania, a mecz listę zbiorczą', async () => {
    renderMatch();
    configure();
    addRecording(LINK_1, 'Set pierwszy');
    await playerReady();
    finish();
    click('Nowy set');
    expect(screen.getByText('Brak nagrania w tym secie')).toBeTruthy();
    expect(screen.queryByText(/Wszystkie nagrania meczu/)).toBeNull();
    addRecording(LINK_2, 'Set drugi');
    expect(screen.getByText('Wszystkie nagrania meczu (2)')).toBeTruthy();

    fireEvent.click(screen.getByText('Set pierwszy'));
    openRecordings();
    expect(screen.getByRole('button', { name: '1. Set pierwszy' })).toBeTruthy();
    expect((await playerReady()).options.videoId).toBe('WH3BUlqTc-4');
  });

  it('po ponownym uruchomieniu wybiera nagranie z ostatniego zdarzenia', async () => {
    const { unmount } = renderMatch();
    configure();
    addRecording(LINK_1);
    addRecording(LINK_2);
    click('2. Nagranie 2');
    await playAt(8);
    register(/Igor T\./, 'Zagrywka', 'As');
    unmount();
    renderMatch();
    expect((await playerReady()).options.videoId).toBe('abcdefghijk');
  });

  it('po ponownym uruchomieniu film rusza 5 s przed ostatnią zapisaną akcją', async () => {
    const { unmount } = renderMatch();
    configure();
    addRecording(LINK_1);
    await playAt(100);
    register(/Igor T\./, 'Zagrywka', 'As');
    unmount();
    renderMatch();

    // Dopóki filmu nikt nie włączy, zdarzenia nie dostają zgadywanego czasu.
    const player = await playerReady();
    expect(player.playerState).toBe(5);
    register(/Igor T\./, 'Zagrywka', 'As');
    expect(marks()).toEqual([100, null]);
    click('Odtwórz');
    expect([player.time, player.playerState]).toEqual([95, 1]);
  });

  it('w nowym secie ten sam film rusza tam, gdzie skończył się poprzedni, a inny od początku', async () => {
    renderMatch();
    configure();
    addRecording(LINK_1);
    await playAt(100);
    register(/Igor T\./, 'Zagrywka', 'As');
    finish();
    click('Nowy set');
    click(/Użyj nagrania z seta 1/);
    expect((await playerReady()).options.playerVars.start).toBe(95);

    addRecording(LINK_2);
    click('2. Nagranie 2');
    expect((await playerReady()).options.playerVars.start).toBeUndefined();
  });

  it('błąd filmu nie blokuje rejestrowania i pozwala spróbować ponownie', async () => {
    renderMatch();
    configure();
    addRecording(LINK_1);
    const player = await playAt(40);
    act(() => player.options.events.onError({ data: 100 }));
    expect(screen.getByRole('alert').textContent).toContain('nie istnieje albo jest prywatny');
    register(/Igor T\./, 'Zagrywka', 'As');
    expect(marks()).toEqual([null]);
    click('Spróbuj ponownie');
    await playAt(41);
    register(/Igor T\./, 'Zagrywka', 'As');
    expect(marks()).toEqual([null, 41]);
  });

  it('sekcja nagrań zwija się po dodaniu pierwszego i pokazuje nazwę aktywnego', () => {
    renderMatch();
    const toggle = () => screen.getByRole('button', { name: /Nagrania seta/ });
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    fireEvent.change(screen.getByLabelText('Link do nagrania z YouTube'), {
      target: { value: LINK_1 },
    });
    click('Dodaj');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().textContent).toContain('Nagranie 1');
    expect(screen.queryByRole('button', { name: 'Dodaj nagranie' })).toBeNull();
    fireEvent.click(toggle());
    expect(screen.getByRole('button', { name: 'Dodaj nagranie' })).toBeTruthy();
  });

  it('historia pokazuje najnowsze zdarzenia na górze, a zapis zostaje chronologiczny', () => {
    const { container } = renderMatch();
    configure();
    register(/Igor T\./, 'Zagrywka', 'Udana');
    click('Punkt przeciwnika');
    register(/Tomek K\./, 'Przyjęcie', 'Błąd');
    const texts = (selector: string) =>
      [...container.querySelectorAll(selector)].map((item) => item.textContent);
    expect(texts('.action-group-header strong')).toEqual(['Akcja 2', 'Akcja 1']);
    expect(texts('.event-player')).toEqual(['Tomek K.', 'Przeciwnik', 'Igor T.']);
    expect(events(saved().sets[0]).map((event) => event.kind)).toEqual([
      'event',
      'opponent',
      'event',
    ]);
  });
});
