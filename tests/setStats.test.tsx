// @vitest-environment jsdom
// Statystyki zaawansowane jednego seta (KONCEPCJA, punkt 11.1; docs/ZADANIA.md, etap 12, krok 9).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AdvancedStatsView from '../src/components/AdvancedStatsView';
import ChosenStats from '../src/components/ChosenStats';
import { finishSet } from '../src/domain/setOperations';
import type { GameEvent, Match, MatchSet } from '../src/types';
import type { Id } from '../src/utils/ids';
import { sections } from '../src/utils/statSections';
import { FIRST_VIEW } from '../src/utils/statView';
import type { StatViewState } from '../src/utils/statView';
import { installFakeYouTube, playerReady } from './fakeYouTube';
import { add, matchOf, newSet, P, receive, serve } from './helpers';

const PLACES = [1, 2, 3, 4, 5, 6];
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string | RegExp) => fireEvent.click(button(name));
const tile = (label: string) =>
  within(screen.getByRole('region', { name: 'Wskaźniki' }))
    .getByText(label)
    .closest('div')!
    .querySelector('dd')!.textContent;
const parts = () => within(screen.getByRole('region', { name: 'Set po secie' }));
const row = (name: string) =>
  [...parts().getByRole('button', { name }).closest('tr')!.querySelectorAll('td')].map((cell) => cell.textContent);
const scope = () => within(screen.getByRole('group', { name: 'Mecz albo set' })).getAllByRole('button');

let films = 0;
function filmed(set: MatchSet, number: number): MatchSet {
  films += 1;
  const id = `film-${films}`;
  return {
    ...set,
    number,
    recordings: [{ id, name: id, source: { kind: 'youtube', videoId: 'aaaaaaaaaaa' }, isRemoved: false }],
    timeline: set.timeline.map((entry, index) => ({
      ...(entry as GameEvent), video: { recordingId: id, seconds: 60 + index * 10 },
    })),
  };
}

// Set 1: atak 1/2, atakuje 4. Set 2: atak 0/3, atakuje też 3 i wchodzi osoba 7. Set 3: bez akcji.
function makeMatch(name: string): Match {
  let first = add(receive(newSet(), 5, 'perfect'), 4, 'attack', 'point');
  first = add(serve(first, 2), 4, 'attack', 'blocked');
  let second = add(receive(newSet({ firstServe: 'opponent' }), 5, 'negative'), 4, 'attack', 'error');
  second = add(receive(second, 7, 'negative'), 3, 'attack', 'error');
  second = add(receive(second, 5, 'positive'), 3, 'attack', 'blocked');
  const sets = [
    finishSet(filmed(first, 1), { us: 25, opponent: 20 }),
    finishSet(filmed(second, 2), { us: 18, opponent: 25 }),
    { ...newSet(), number: 3 },
  ];
  return { ...matchOf(sets, [...PLACES, 7]), opponent: name, date: '2026-12-20' };
}

function View({ matches, start = {} }: { matches: Match[]; start?: Partial<StatViewState> }) {
  const [state, setState] = useState<StatViewState>({ ...FIRST_VIEW, ...start });
  return <AdvancedStatsView matches={matches} state={state} onFilm={() => {}} onChange={setState} />;
}

beforeEach(() => {
  installFakeYouTube();
});
afterEach(cleanup);

describe('wybór seta', () => {
  it('przy jednym meczu pokazuje rozegrane sety z wynikami', () => {
    render(<View matches={[makeMatch('AZS')]} />);
    expect(scope().map((item) => item.textContent)).toEqual(['Cały mecz1:1', 'Set 125:20', 'Set 218:25']);
    expect(scope()[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('nie ma go przy kilku meczach ani w meczu z jednym setem', () => {
    const { unmount } = render(<View matches={[makeMatch('AZS'), makeMatch('KS')]} />);
    expect(screen.queryByRole('group', { name: 'Mecz albo set' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Mecz po meczu' })).toBeTruthy();
    unmount();
    const match = makeMatch('AZS');
    render(<View matches={[{ ...match, sets: match.sets.slice(0, 1) }]} />);
    expect(screen.queryByRole('group', { name: 'Mecz albo set' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Mecz po meczu' })).toBeTruthy();
  });

  it('zawęża wszystkie liczby, ukrywa średnie i zostaje w innych zakładkach', () => {
    render(<View matches={[makeMatch('AZS')]} start={{ sectionId: 'attack', mode: 'per_set' }} />);
    expect(tile('Skuteczność')).toBe('20%1/5');
    expect(tile('Ataki')).toBe('2,5');
    fireEvent.click(scope()[2]);
    expect(tile('Skuteczność')).toBe('0%0/3');
    expect(tile('Ataki')).toBe('3');
    expect(screen.queryByRole('group', { name: 'Liczby' })).toBeNull();
    expect(screen.getByText(/tylko set 2/)).toBeTruthy();
    click('Przyjęcie');
    expect(tile('Przyjęcia')).toBe('3');
    fireEvent.click(scope()[0]);
    click('Atak');
    expect(tile('Ataki')).toBe('2,5'); // wraca wybrany układ
  });

  it('zawodnik zostaje wybrany także w secie, w którym nie grał', () => {
    render(<View matches={[makeMatch('AZS')]} start={{ view: 'player', playerId: P(7), sectionId: 'reception' }} />);
    expect(row('Set 1')).toEqual(['nie grał']);
    expect(row('Set 2').slice(0, 2)).toEqual(['1', '0%0/1']);
    fireEvent.click(scope()[1]);
    expect((screen.getByLabelText('Zawodnik') as HTMLSelectElement).value).toBe(P(7));
    expect(screen.getByText(/nie grał w tym secie/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Strefy przyjęcia' })).toBeNull();
    click('Porównanie');
    expect(screen.queryByRole('button', { name: /^#11 Adam R\.$/ })).toBeNull();
    fireEvent.click(scope()[2]);
    expect(button(/^#11 Adam R\.$/)).toBeTruthy();
  });
});

describe('set po secie', () => {
  it.each(sections.map(({ id, label }) => [label, id] as const))('jest w zakładce %s i sumuje się do meczu', (_, sectionId) => {
    render(<View matches={[makeMatch('AZS')]} start={{ sectionId }} />);
    const [{ id, label }] = sections.find((section) => section.id === sectionId)!.metrics;
    expect(id).toBeTruthy();
    const sum = ['Set 1', 'Set 2'].reduce((total, name) => total + Number(row(name)[0]), 0);
    expect(String(sum)).toBe(tile(label)!.match(/^\d+/)![0]);
    click('Porównanie');
    expect(screen.queryByRole('region', { name: 'Set po secie' })).toBeNull();
  });

  it('numer seta wybiera go i odznacza, a tabela zawsze ma wszystkie sety', () => {
    render(<View matches={[makeMatch('AZS')]} start={{ sectionId: 'attack' }} />);
    fireEvent.click(parts().getByRole('button', { name: 'Set 2' }));
    expect(scope()[2].getAttribute('aria-pressed')).toBe('true');
    expect(parts().getAllByRole('rowheader')).toHaveLength(2);
    expect(row('Set 1')[2]).toBe('50%1/2');
    fireEvent.click(parts().getByRole('button', { name: 'Set 2' }));
    expect(scope()[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('w podsumowaniu drużyny ma side-out i własną zagrywkę', () => {
    render(<View matches={[makeMatch('AZS')]} />);
    expect(row('Set 1').slice(-2)).toEqual(['100%1/1', '0%0/1']);
    expect(row('Set 2').slice(-2)).toEqual(['0%0/3', '–']);
    click('Zawodnik');
    expect(parts().queryByRole('columnheader', { name: 'Side-out' })).toBeNull();
  });
});

describe('film i zmiana meczu', () => {
  function Page() {
    const all = [makeMatch('AZS'), makeMatch('KS')];
    const [matches] = useState(all);
    const [ids, setIds] = useState<Id[] | null>([matches[0].id]);
    const [state, setState] = useState<StatViewState>({ ...FIRST_VIEW, sectionId: 'attack' });
    const shown = matches.filter(({ id }) => ids?.includes(id) ?? true);
    return (
      <ChosenStats
        entries={matches} shown={shown} canPick state={state}
        loaded={{ matches: shown, problems: [], waiting: 0, retry: () => {} }}
        onPick={setIds} onRetry={() => {}} onChange={setState}
      />
    );
  }

  it('„Zobacz akcje” pokazuje tylko akcje z wybranego seta', async () => {
    render(<Page />);
    fireEvent.click(scope()[2]);
    click('Zaznacz: Ataki, cała drużyna, 3');
    const bar = () => screen.queryByRole('region', { name: 'Zaznaczona liczba' });
    expect(bar()!.textContent).toContain('3 akcje · AZS · set 2');
    fireEvent.click(scope()[1]);
    expect(bar()).toBeNull();
    click('Zaznacz: Ataki, cała drużyna, Set 2, 3'); // wiersz innego seta
    expect(bar()!.textContent).toContain('set 2');
    click('Zobacz akcje');
    await playerReady();
    expect(document.querySelectorAll('.film-event')).toHaveLength(3);
  });

  it('inny wybór meczów kasuje wybór seta', () => {
    render(<Page />);
    fireEvent.click(scope()[2]);
    for (const [from, to] of [['AZS', 'KS'], ['KS', 'AZS']]) {
      click(`Mecze: ${from}, 20.12.2026`);
      fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(from) }));
      fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(to) }));
      click(/^Pokaż/);
    }
    expect(scope()[0].getAttribute('aria-pressed')).toBe('true');
  });
});
