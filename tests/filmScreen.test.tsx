// @vitest-environment jsdom
// Film i akcje oraz przebieg seta w aplikacji, na ekranie statystyk podstawowych.
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { saveMatch } from '../src/storage/matchStorage';
import type { GameEvent, MatchSet } from '../src/types';
import { installFakeYouTube, playerReady } from './fakeYouTube';
import { matchOf, newSet, renderMatch, serve } from './helpers';

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

function withFilm(set: MatchSet): MatchSet {
  return {
    ...set,
    recordings: [
      { id: 'film', name: 'film', source: { kind: 'youtube', videoId: 'aaaaaaaaaaa' }, isRemoved: false },
    ],
    timeline: set.timeline.map((entry) => ({
      ...(entry as GameEvent),
      video: { recordingId: 'film', seconds: 61 },
    })),
  };
}

function openStats(set: MatchSet) {
  saveMatch(matchOf([set], [1, 2, 3, 4, 5, 6]));
  renderMatch();
  click('Menu');
  click(/Statystyki podstawowe/);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  installFakeYouTube();
});
afterEach(cleanup);

describe('ekran statystyk bieżącego meczu', () => {
  it('z filmem ma przełącznik na film i akcje, a wyjście zamyka odtwarzacz', async () => {
    openStats(withFilm(serve(newSet(), 1, 'ace')));
    expect(screen.queryByRole('region', { name: 'Przebieg seta' })).toBeNull();
    click('Film i akcje');
    const player = await playerReady();
    click(/01:01/);
    expect(player.time).toBe(59);
    expect(screen.getByRole('region', { name: 'Przebieg seta' })).toBeTruthy();
    click('Menu');
    expect(player.isDestroyed).toBe(true);
  });

  it('bez filmu pokazuje przebieg seta nad tabelami', () => {
    openStats(serve(newSet(), 1, 'ace'));
    expect(screen.queryByRole('button', { name: 'Film i akcje' })).toBeNull();
    expect(screen.getByRole('img', { name: /wynik końcowy 1:0/ })).toBeTruthy();
  });
});
