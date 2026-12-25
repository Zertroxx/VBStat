// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { legacyPlayerIds } from '../src/data/legacyPlayerIds';
import { startingPlayers } from '../src/data/startingTeam';
import { findPointWarnings } from '../src/domain/pointWarnings';
import { replaySet } from '../src/domain/replay';
import { RULES_VERSION } from '../src/domain/scoring';
import { findServeHints } from '../src/domain/serveHints';
import { undoLast } from '../src/domain/setOperations';
import { FORMAT_VERSION, readMatch, serializeMatch } from '../src/storage/matchFormat';
import {
  loadMatch,
  parseMatch,
  saveMatch,
  STORAGE_KEY,
  upgradeBackupKey,
} from '../src/storage/matchStorage';
import type { Match, MatchSet } from '../src/types';
import { isId } from '../src/utils/ids';
// Mecz zapisany przez aplikację sprzed zmiany (wersja 3) i to, co wtedy z niego
// wyliczała: dla każdego seta stan końcowy, a potem po każdym cofnięciu.
import fixture from './fixtures/match-v3.json';
import { events, newMatch, P } from './helpers';

const raw = JSON.stringify(fixture.saved);

function migrated(text = raw): Match {
  const result = readMatch(text);
  if (result.kind !== 'match') {
    throw new Error(result.kind);
  }
  expect(result.skipped).toBe(0);
  return result.match;
}

// Ten sam opis, który zapisano starą wersją, z ID zamienionymi na numery.
function summary(set: MatchSet) {
  const replay = replaySet(set);
  const place = (id: unknown) =>
    Number(Object.entries(legacyPlayerIds).find(([, item]) => item === id)?.[0] ?? NaN);
  const player = (id: string | null) => (id === null || id === 'team' ? id : place(id));
  const court = (item: object | null) =>
    item && Object.fromEntries(Object.entries(item).map(([zone, id]) => [zone, place(id)]));

  return {
    score: replay.score,
    rotation: replay.rotation,
    court: court(replay.court),
    rallies: replay.rallies.map((rally) => [
      rally.number,
      rally.servingTeam,
      rally.entries.length,
      `${rally.scoreAfter.us}:${rally.scoreAfter.opponent}`,
    ]),
    events: events(set).map((event) => {
      const context = replay.contexts.get(event.id)!;
      return [
        event.kind === 'event' ? player(event.playerId) : null,
        context.rotation,
        context.isRotationManual,
        court(context.court),
        player(context.lastServerId),
        context.issue,
      ];
    }),
    warnings: findPointWarnings(replay).map((item) => `${item.kind} ${item.rallyNumber}`),
    hints: findServeHints(replay, set.config?.firstServe ?? null).map((hint) => hint.kind),
  };
}

beforeEach(() => localStorage.clear());

describe('aktualizacja z wersji 3', () => {
  it.each([0, 1])('set %i: wynik, rotacje i akcje te same, także po każdym cofnięciu', (index) => {
    let set = migrated().sets[index];
    expect(set.undo.length).toBeGreaterThan(5);
    for (const expected of fixture.steps[index]) {
      expect(summary(set)).toEqual(expected);
      set = undoLast(set);
    }
    expect(set.undo).toEqual([]);
  });

  it('poza ID, systemem gry i rolami niczego nie zmienia', () => {
    const withoutIds = (value: unknown): unknown =>
      JSON.parse(
        JSON.stringify(value, (key, item) =>
          ['id', 'eventId', 'playerId', 'lastServerId', 'lineup', 'libero', 'gameSystem', 'roles'].includes(
            key
          )
            ? undefined
            : item
        )
      );
    expect(withoutIds(migrated().sets)).toEqual(withoutIds(fixture.saved.match.sets));
    expect(migrated().sets.every(({ config }) => config?.gameSystem === 'full_5_1')).toBe(true);
    expect(migrated().sets.map(({ roles }) => roles)).toEqual([{}, {}]);
  });

  it('nadaje unikalne ID i zachowuje powiązanie korekty ze zdarzeniem', () => {
    const match = migrated();
    const timeline = match.sets.flatMap((set) => set.timeline);
    const ids = [match.id, ...match.sets.map((set) => set.id), ...timeline.map(({ id }) => id)];
    expect(ids.every(isId)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(match.currentSetId).toBe(match.sets[1].id);

    const before: { id: number; eventId?: number | null }[] =
      fixture.saved.match.sets[0].timeline;
    match.sets[0].timeline.forEach((entry, index) => {
      if (entry.kind === 'rotation' && entry.eventId) {
        const target = before.findIndex(({ id }) => id === before[index].eventId);
        // Zdarzenie mogło zostać usunięte; korekta wtedy zostaje bez niego.
        expect(match.sets[0].timeline.findIndex(({ id }) => id === entry.eventId)).toBe(target);
      }
    });
  });

  it('daje zawodnikom te same ID na każdym komputerze, a meczom różne', () => {
    const [first, second] = [migrated(), migrated()];
    expect(first.players.filter((item) => item.isActive).map((item) => item.id)).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 9].map(P)
    );
    expect(second.players).toEqual(first.players);
    expect(second.id).not.toBe(first.id);
    expect(startingPlayers.map((player) => player.id)).toEqual(Object.values(legacyPlayerIds));
    // Zmiana tej tabeli podmieniłaby zawodników w starych meczach.
    expect([legacyPlayerIds[1], legacyPlayerIds[14]]).toMatchInlineSnapshot(`
      [
        "72f0d19c-fca9-48ca-8297-056f2d206e54",
        "c46137e6-347e-43c9-b97e-00db42b2f798",
      ]
    `);
  });

  it('nie gubi zdarzeń zawodnika spoza listy', () => {
    const text = raw.replaceAll('"playerId":9,', '"playerId":99,');
    expect(text).not.toBe(raw);
    const players = () =>
      events(migrated(text).sets[0]).map((event) => event.kind === 'event' && event.playerId);
    expect(players()).toContain('00000000-0000-4000-8000-000000000099');
    expect(players()).toEqual(players());
  });

  it('zostawia kopię, a po zapisie ID już się nie zmieniają', () => {
    localStorage.setItem(STORAGE_KEY, raw);
    const { match, notice } = loadMatch();
    expect(notice).toBeNull();
    expect(localStorage.getItem(upgradeBackupKey(3))).toBe(raw);
    saveMatch(match!);
    expect(loadMatch().match).toEqual(match);
  });
});

describe('wersja reguł', () => {
  const text = (changes: object) =>
    JSON.stringify({ formatVersion: FORMAT_VERSION, match: { ...newMatch([1]), ...changes } });

  it('jest zapisana w meczu', () => {
    expect(migrated().rulesVersion).toBe(RULES_VERSION);
    expect(migrated(serializeMatch(newMatch([]))).rulesVersion).toBe(RULES_VERSION);
  });

  it('mecz według nowszych reguł jest odrzucany i nie jest nadpisywany', () => {
    const newer = text({ rulesVersion: RULES_VERSION + 1 });
    expect(readMatch(newer)).toEqual({ kind: 'newer' });
    expect(parseMatch(newer)).toMatchObject({ match: null, canSave: false });
  });

  it('uszkodzone ID meczu lub wersja reguł nie blokują odczytu', () => {
    const result = readMatch(text({ id: 5, rulesVersion: 'x' }));
    expect(result).toMatchObject({ kind: 'match', skipped: 2 });
    expect(result.kind === 'match' && isId(result.match.id)).toBe(true);
  });
});
