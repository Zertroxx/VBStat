// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../src/app/App';
import { replaySet } from '../src/domain/replay';
import { findServeHints } from '../src/domain/serveHints';
import {
  correctRotation,
  correctScore,
  finishSet,
  removeEntry,
  undoLast,
  updateEvent,
} from '../src/domain/setOperations';
import { loadMatch, saveMatch } from '../src/storage/matchStorage';
import type { MatchSet } from '../src/types';
import { installFakeYouTube, playerReady } from './fakeYouTube';
import {
  add,
  config,
  contexts,
  events,
  newMatch,
  newSet,
  opponent,
  P,
  receive,
  rotations,
  scoreOf,
  serve,
} from './helpers';

// Np. "3 server_changed": numer akcji i rodzaj podpowiedzi.
function hints(set: MatchSet) {
  const replay = replaySet(set);
  return findServeHints(replay, set.config?.firstServe ?? null).map(
    (hint) => `${replay.rallies.find((rally) => rally.id === hint.rallyId)?.number} ${hint.kind}`
  );
}

const ourPoint = (set: MatchSet) => add(set, 2, 'attack', 'point');
const won = (set: MatchSet, playerId: number) => ourPoint(serve(set, playerId));
const lost = (set: MatchSet, playerId: number) => serve(set, playerId, 'error');
const sideOut = (set: MatchSet) => ourPoint(receive(set));

describe('poprawny przebieg', () => {
  it('utrzymana zagrywka, strata i odzyskanie z kolejnym zawodnikiem', () => {
    let set = won(won(newSet(), 1), 1);
    set = sideOut(receive(lost(set, 1), 5, 'error'));
    set = lost(won(set, 2), 2);
    expect(hints(sideOut(set))).toEqual([]);
  });

  it('po pełnym obrocie znów zagrywa pierwszy zawodnik', () => {
    let set = newSet();
    for (const playerId of [1, 2, 3, 4, 5, 6]) {
      set = sideOut(lost(set, playerId));
    }
    expect(hints(serve(set, 1))).toEqual([]);
  });

  it('start przyjęciem', () => {
    expect(hints(serve(sideOut(newSet({ firstServe: 'opponent' })), 2))).toEqual([]);
  });
});

describe('niewłaściwa drużyna', () => {
  it('nasza zagrywka po punkcie przeciwnika i przyjęcie po naszym punkcie', () => {
    expect(hints(serve(lost(newSet(), 1), 2))).toEqual(['2 wrong_team']);
    expect(hints(serve(lost(newSet(), 1), 1))).toEqual(['2 wrong_team']);
    expect(hints(receive(won(newSet(), 1)))).toEqual(['2 wrong_team']);
  });

  it('pierwsza akcja niezgodna z konfiguracją', () => {
    expect(hints(receive(newSet()))).toEqual(['1 wrong_team']);
    expect(hints(serve(newSet({ firstServe: 'opponent' }), 1))).toEqual(['1 wrong_team']);
  });

  it('nie zgaduje, gdy akcja nie zaczyna się zagrywką ani przyjęciem', () => {
    expect(hints(opponent(won(newSet(), 1), 'opponent_point'))).toEqual([]);
    expect(hints(ourPoint(newSet({ firstServe: 'opponent' })))).toEqual([]);
  });

  it('po podejrzanej akcji nie ocenia zagrywającego na podstawie luki', () => {
    // Zagrywa 1, strata, (brak akcji), zagrywa 2, a dalej wszystko się zgadza.
    expect(hints(won(won(lost(newSet(), 1), 2), 2))).toEqual(['2 wrong_team']);
    // Przyjęcie zamiast zagrywki, potem odzyskana zagrywka.
    expect(hints(serve(sideOut(won(newSet(), 1)), 1))).toEqual(['2 wrong_team']);
  });
});

describe('niewłaściwy zawodnik', () => {
  it('inny zagrywający po utrzymanej zagrywce', () => {
    expect(hints(serve(won(newSet(), 1), 2))).toEqual(['2 server_changed']);
    expect(hints(serve(serve(newSet(), 1, 'ace'), 2))).toEqual(['2 server_changed']);
  });

  it('ten sam zagrywający po odzyskaniu zagrywki', () => {
    expect(hints(serve(sideOut(lost(newSet(), 1)), 1))).toEqual(['3 server_repeated']);
  });

  it('uwzględnia akcje zapisane bez szczegółów', () => {
    // Punkt przy naszej zagrywce bez szczegółów: nadal zagrywa ten sam.
    const kept = opponent(won(newSet(), 1), 'opponent_error');
    expect(hints(serve(kept, 1))).toEqual([]);
    expect(hints(serve(kept, 2))).toEqual(['3 server_changed']);
    // Strata i odzyskanie bez szczegółów.
    const regained = opponent(opponent(won(newSet(), 1), 'opponent_point'), 'opponent_error');
    expect(hints(serve(regained, 2))).toEqual([]);
    expect(hints(serve(regained, 1))).toEqual(['4 server_repeated']);
  });

  it('po pełnym obrocie zagrywa ktoś inny niż pierwszy', () => {
    let set = serve(newSet(), 1, 'error');
    for (let turn = 1; turn < 6; turn += 1) {
      set = opponent(opponent(set, 'opponent_error'), 'opponent_point');
    }
    set = opponent(set, 'opponent_error');
    expect(hints(serve(set, 1))).toEqual([]);
    expect(hints(serve(set, 2))).toEqual(['13 server_changed']);
  });

  it('przeskoczenie zawodnika pokazuje dotychczasowe ostrzeżenie o P1', () => {
    const set = serve(sideOut(lost(newSet(), 1)), 3);
    expect(hints(set)).toEqual([]);
    expect(contexts(set).at(-1)?.issue).toBe('server_not_in_zone_1');
  });
});

describe('kiedy nie podpowiadać', () => {
  it('po akcji bez punktu', () => {
    expect(hints(serve(serve(newSet(), 1), 2))).toEqual([]);
    expect(hints(receive(serve(newSet(), 1)))).toEqual([]);
    // Luka po drodze: nie wiadomo, ile razy zmieniła się zagrywka.
    expect(hints(serve(sideOut(receive(lost(newSet(), 1))), 1))).toEqual([]);
  });

  it('po akcji z kilkoma punktami', () => {
    const double = add(won(newSet(), 1), 5, 'defense', 'error');
    expect(hints(serve(double, 2))).toEqual([]);
    expect(hints(receive(double))).toEqual([]);
  });

  it('po ręcznej korekcie wyniku lub rotacji', () => {
    const set = won(newSet(), 1);
    for (const corrected of [
      correctScore(set, 'opponent', 1),
      correctRotation(set, () => 6),
    ]) {
      expect(hints(serve(corrected, 2))).toEqual([]);
      expect(hints(receive(corrected))).toEqual([]);
    }
    expect(hints(receive(correctScore(newSet(), 'us', 1)))).toEqual([]);
  });

  it('gdy rotację poprawiono ręcznie przy tej zagrywce', () => {
    const set = serve(won(newSet(), 1), 2);
    expect(hints(set)).toEqual(['2 server_changed']);
    expect(hints(correctRotation(set, () => 1))).toEqual([]);
  });
});

describe('historia', () => {
  it('podpowiedź znika po edycji, usunięciu i cofnięciu, a wynik i rotacje są bez zmian', () => {
    const set = serve(won(newSet(), 1), 2);
    const last = events(set).at(-1)!;
    expect(rotations(set)).toEqual([1, 1, 6]);
    expect(scoreOf(set)).toEqual({ us: 1, opponent: 0 });
    const fixed = updateEvent(set, last.id, {
      playerId: P(1),
      actionId: 'serve',
      resultId: 'in_play',
      attackTypeId: null,
      defenseTypeId: null,
    });
    expect(hints(fixed)).toEqual([]);
    expect(hints(removeEntry(set, last.id))).toEqual([]);
    expect(hints(undoLast(set))).toEqual([]);
    expect(hints(undoLast(fixed))).toEqual(['2 server_changed']);
  });

  it('działa bez ustawienia zawodników', () => {
    expect(hints(serve(won(newSet(config({ lineup: null })), 1), 2))).toEqual(['2 server_changed']);
  });
});

describe('podpowiedzi w aplikacji', () => {
  beforeEach(() => {
    localStorage.clear();
    installFakeYouTube();
  });
  afterEach(cleanup);

  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  it('nie zatrzymują filmu, nie pokazują paska i nie zmieniają danych', async () => {
    saveMatch(newMatch([1, 2, 3, 4, 5, 6, 7, 8]));
    render(<App />);
    click('P1');
    click('Nasza zagrywka');
    click('Zapisz konfigurację');
    fireEvent.change(screen.getByLabelText('Link do nagrania z YouTube'), {
      target: { value: 'https://youtu.be/WH3BUlqTc-4' },
    });
    click('Dodaj');
    const player = await playerReady();
    click('Odtwórz');
    player.time = 10;
    for (const name of [/Marek S\./, /Tomek K\./]) {
      click(name);
      click('Zagrywka');
      click('As');
      click('Zarejestruj akcję');
      player.time = 40;
    }
    const hint = screen.getByText(/Sprawdź zagrywkę/);
    expect(hint.closest('button')?.textContent).toContain('Akcja 2');
    expect(hint.title).toContain('Utrzymaliśmy zagrywkę, więc powinien zagrywać Marek S., chyba że');
    expect(player.playerState).toBe(1);
    expect(document.querySelector('.point-warnings')).toBeNull();
    const [set] = loadMatch().match!.sets;
    expect(events(set)).toHaveLength(2);
    expect(JSON.stringify(set)).not.toContain('server_changed');

    // Widać je także po zwinięciu akcji.
    click(/^Akcja 2/);
    expect(screen.getByText(/Sprawdź zagrywkę/)).toBeTruthy();
  });

  it('opisują każdy przypadek i są widoczne w zakończonym secie', () => {
    let set = receive(newSet(), 5, 'error');
    set = serve(sideOut(lost(serve(set, 1, 'ace'), 1)), 1);
    const match = newMatch([1, 2, 3, 4, 5, 6, 7, 8]);
    saveMatch({ ...match, sets: [finishSet(set, { us: 25, opponent: 20 })] });
    render(<App />);
    expect(screen.getAllByText(/Sprawdź zagrywkę/).map((item) => item.title)).toEqual([
      expect.stringContaining('znów zagrywa Marek S., a powinien kolejny zawodnik.'),
      expect.stringContaining('Według poprzedniego punktu powinien zagrywać przeciwnik'),
      expect.stringContaining('na początku seta powinniśmy zagrywać my'),
    ]);
  });
});
