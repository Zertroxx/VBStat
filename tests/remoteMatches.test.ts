// Pytania o mecze wysyłane do Supabase i rozpoznawanie odpowiedzi.
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { createRemoteMatches } from '../src/database/remoteMatches';
import { newId } from '../src/utils/ids';

const [ID, EDITOR] = [newId(), newId()];
const TEXT = JSON.stringify({ formatVersion: 11, match: { id: ID } });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const refusal = (code: string, status: number) => () => json({ code, message: 'x' }, status);
const noInternet = (): Response => {
  throw new TypeError('Failed to fetch');
};

function connect(answer: () => Response) {
  const requests: { method: string; path: string; body: unknown }[] = [];
  const remote = createRemoteMatches(() =>
    createClient('https://test.supabase.co', 'sb_publishable_test', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: {
        fetch: async (input, init) => {
          const url = new URL(String(input));
          requests.push({
            method: init?.method ?? 'GET',
            path: url.pathname.replace('/rest/v1/', '') + decodeURIComponent(url.search),
            body: init?.body ? (JSON.parse(String(init.body)) as unknown) : null,
          });
          return answer();
        },
      },
    })
  );
  return { remote, requests };
}

describe('zapis', () => {
  it('wysyła dokument, oznaczenie przeglądarki i numer zmiany', async () => {
    const { remote, requests } = connect(() => json(4));
    expect(await remote.save(TEXT, EDITOR, 3)).toEqual({ kind: 'ok', revision: 4 });
    expect(requests).toEqual([
      {
        method: 'POST',
        path: 'rpc/save_match',
        body: { document: JSON.parse(TEXT) as unknown, editor: EDITOR, base_revision: 3 },
      },
    ]);
  });

  it.each([
    ['nowsza wersja', refusal('PT409', 409), { kind: 'conflict' }],
    ['edytuje ktoś inny', refusal('PT423', 423), { kind: 'locked' }],
    ['usunięty mecz', refusal('PT404', 404), { kind: 'missing' }],
    ['brak internetu', noInternet, { kind: 'offline' }],
    // Też odpowiedź 409, ale to nie jest konflikt wersji.
    ['obca osoba w składzie', refusal('23503', 409), { kind: 'failed', text: expect.stringContaining('W składzie jest osoba') }],
    ['obca drużyna', refusal('42501', 403), { kind: 'failed', text: expect.stringContaining('Drużyny tego meczu nie ma w bazie') }],
    ['inny błąd', refusal('XX000', 500), { kind: 'failed', text: expect.stringContaining('spróbuje ponownie') }],
  ])('odpowiedź: %s', async (_, answer, expected) => {
    expect(await connect(answer).remote.save(TEXT, EDITOR, null)).toEqual(expected);
  });
});

describe('lista i usuwanie', () => {
  it('lista pobiera same nagłówki', async () => {
    const team = newId();
    const { remote, requests } = connect(() =>
      json([{ id: ID, team_id: team, team_name: 'A', played_on: null, opponent: 'B', competition_id: null, sets: [], editor_id: EDITOR, updated_at: 'x' }])
    );
    expect(await remote.list()).toEqual({
      kind: 'ok',
      matches: [{ id: ID, team: { id: team, name: 'A' }, date: null, opponent: 'B', competitionId: null, sets: [], editorId: EDITOR, updatedAt: 'x' }],
    });
    expect(requests[0].path).toBe(
      'match_list?select=id,team_id,team_name,played_on,opponent,competition_id,sets,editor_id,updated_at'
    );
    expect(await connect(noInternet).remote.list()).toEqual({ kind: 'offline' });
  });

  it('usunięcie sprawdza, czy baza naprawdę usunęła mecz', async () => {
    const { remote, requests } = connect(() => json([{ id: ID }]));
    expect(await remote.remove(ID)).toEqual({ kind: 'ok' });
    expect(requests).toMatchObject([{ method: 'DELETE', path: `matches?id=eq.${ID}&select=id` }]);
    expect(await connect(() => json([])).remote.remove(ID)).toEqual({ kind: 'missing' });
    expect(await connect(noInternet).remote.remove(ID)).toEqual({ kind: 'offline' });
    expect(await connect(refusal('42501', 403)).remote.remove(ID)).toMatchObject({ kind: 'failed' });
    // Bez uprawnień baza nie zgłasza błędu, tylko niczego nie usuwa.
    let asked = 0;
    const row = { revision: 1, editor_id: null, editor_user: null, updated_at: 'x' };
    const denied = connect(() => json((asked += 1) === 1 ? [] : [row]));
    expect(await denied.remote.remove(ID)).toMatchObject({ kind: 'failed' });
  });
});

describe('odczyt i edycja', () => {
  const row = { document: JSON.parse(TEXT) as unknown, revision: 2, updated_at: '2026-12-25T12:00:00Z' };

  it('ostatnio zmieniony mecz i mecz o podanym ID', async () => {
    const { remote, requests } = connect(() => json([row]));
    const match = { text: TEXT, revision: 2, updatedAt: row.updated_at };
    expect(await remote.findLatest()).toEqual({ kind: 'ok', match });
    expect(await remote.load(ID)).toEqual({ kind: 'ok', match });
    expect(requests.map(({ path }) => path)).toEqual([
      'matches?select=document,revision,updated_at&order=updated_at.desc&limit=1',
      `matches?select=document,revision,updated_at&id=eq.${ID}`,
    ]);
    expect(await connect(() => json([])).remote.load(ID)).toEqual({ kind: 'missing' });
  });

  it('brak internetu widać od razu, bez ponawiania', async () => {
    const { remote, requests } = connect(noInternet);
    expect(await remote.readHeader(ID)).toEqual({ kind: 'offline' });
    expect(await remote.findLatest()).toEqual({ kind: 'offline' });
    expect(requests).toHaveLength(2);
  });

  it('nagłówek mówi, kto edytuje', async () => {
    const answer = () => json([{ revision: 7, editor_id: EDITOR, editor_user: newId(), updated_at: 'x' }]);
    expect(await connect(answer).remote.readHeader(ID)).toEqual({
      kind: 'ok',
      header: { revision: 7, editorId: EDITOR, isEditorMe: false, updatedAt: 'x' },
    });
  });

  it('zajęcie i zwolnienie meczu', async () => {
    const { remote, requests } = connect(() => json(true));
    expect(await remote.claim(ID, EDITOR, true)).toEqual({ kind: 'ok' });
    await remote.release(ID, EDITOR);
    expect(requests.map(({ path, body }) => [path, body])).toEqual([
      ['rpc/claim_match', { match_id: ID, editor: EDITOR, take_over: true }],
      ['rpc/release_match', { match_id: ID, editor: EDITOR }],
    ]);
    expect(await connect(() => json(false)).remote.claim(ID, EDITOR, false)).toEqual({ kind: 'locked' });
    expect(await connect(refusal('PT404', 404)).remote.claim(ID, EDITOR, false)).toEqual({ kind: 'missing' });
  });
});
