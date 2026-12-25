-- Etap 11, krok 2: link do drużyny i odczyt bez konta (docs/BAZA.md, punkt 1).
--
-- Osoba z linkiem nie ma dostępu do żadnej tabeli. Czyta tylko przez dwie funkcje,
-- shared_team i shared_match, które bez poprawnego kodu nie zwracają niczego.

-- Jeden wiersz na drużynę, więc aktywny link jest najwyżej jeden.
create table public.team_links (
  team_id uuid primary key references public.teams on delete cascade,
  code text unique, -- puste: link wyłączony
  is_active boolean not null generated always as (code is not null) stored,
  code_created_at timestamptz not null default now(),
  starts_on date, -- zakres dat meczów, razem z pierwszym i ostatnim dniem
  ends_on date,
  shows_recordings boolean not null default false, -- film i lista akcji (etap 11B)
  constraint team_links_dates check (starts_on <= ends_on)
);

alter table public.team_links enable row level security;
revoke all on public.team_links from anon, authenticated;

-- Bez kolumny code: kod dostaje tylko admin, z funkcji team_link_code. Statystyk
-- widzi zakres, bo udostępnia mecze i musi wiedzieć, których link nie obejmuje.
grant select (team_id, is_active, code_created_at, starts_on, ends_on, shows_recordings)
  on public.team_links to authenticated;
grant update (starts_on, ends_on, shows_recordings) on public.team_links to authenticated;

create policy "Linki: odczyt swoich" on public.team_links for select to authenticated
  using (team_id in (select private.my_teams()));
create policy "Linki: zmienia admin" on public.team_links for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- --- Zarządzanie linkiem (tylko admin) ---

create function private.team_link_code(target uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Link do drużyny widzi tylko admin.' using errcode = '42501';
  end if;
  return (select code from public.team_links where team_id = target);
end;
$$;

-- Tworzy pierwszy link albo zastępuje obecny. Zakres dat i nagrania zostają.
-- Kod ma 122 losowe bity, więc nie da się go odgadnąć.
create function private.renew_team_link(target uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := replace(gen_random_uuid()::text, '-', '');
begin
  if not private.is_admin() then
    raise exception 'Link do drużyny tworzy tylko admin.' using errcode = '42501';
  end if;
  insert into public.team_links (team_id, code) values (target, v_code)
  on conflict (team_id) do update set code = excluded.code, code_created_at = now();
  return v_code;
end;
$$;

create function private.disable_team_link(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Link do drużyny wyłącza tylko admin.' using errcode = '42501';
  end if;
  update public.team_links set code = null where team_id = target;
end;
$$;

-- --- Odczyt przez link ---

-- Jedyne miejsce, które decyduje, co widać przez link. Mecz bez daty jest widoczny
-- tylko wtedy, gdy link nie ma zakresu.
create function private.linked_matches(link_code text) returns setof public.matches
language sql stable security definer set search_path = '' as $$
  select match.*
  from public.team_links as link
  join public.matches as match on match.team_id = link.team_id
  where link.code = link_code
    and match.is_shared
    and (link.starts_on is null or match.played_on >= link.starts_on)
    and (link.ends_on is null or match.played_on <= link.ends_on);
$$;

-- Ukryte osoby ze składu meczu.
create function private.hidden_players(target uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(player.id order by player.id), '{}')
  from public.match_players as member
  join public.players as player on player.id = member.player_id
  where member.match_id = target and player.is_hidden;
$$;

-- Zmienia się razem z tym, co widzi oglądający: także po ukryciu zawodnika
-- i przełączeniu nagrań, które nie zmieniają numeru zmiany meczu.
create function private.viewer_version(target uuid, revision integer, with_recordings boolean)
returns text
language sql stable security definer set search_path = '' as $$
  select md5(concat_ws(':', revision, with_recordings, private.hidden_players(target)::text));
$$;

-- Mecz dla oglądających. Pola meczu i seta są wymienione z nazwy, więc nowe pole
-- nie wyjdzie z bazy przez przypadek. Bez nagrań nie ma też czasów i wyróżnień.
create function private.viewer_document(document jsonb, hidden uuid[], with_recordings boolean)
returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'formatVersion', document -> 'formatVersion',
    'match', jsonb_build_object(
      'id', match -> 'id',
      'rulesVersion', match -> 'rulesVersion',
      'team', match -> 'team',
      'date', match -> 'date',
      'opponent', match -> 'opponent',
      'gameSystem', match -> 'gameSystem',
      'currentSetId', match -> 'currentSetId',
      'players', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', player.value -> 'id',
          'name', case when is_hidden then '"Zawodnik ukryty"' else player.value -> 'name' end,
          'number', case when is_hidden then '0' else player.value -> 'number' end,
          'isActive', player.value -> 'isActive'
        ) order by player.ordinality), '[]')
        from jsonb_array_elements(match -> 'players') with ordinality as player
        cross join lateral (
          select (player.value ->> 'id')::uuid = any (hidden) as is_hidden
        ) as visibility
      ),
      'sets', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', item.value -> 'id',
          'number', item.value -> 'number',
          'config', item.value -> 'config',
          'status', item.value -> 'status',
          'officialScore', item.value -> 'officialScore',
          'roles', item.value -> 'roles',
          'undo', '[]'::jsonb,
          'recordings', case when with_recordings then (
            -- Adres usuniętego nagrania nie wychodzi z bazy.
            select coalesce(jsonb_agg(
              case when recording.value -> 'isRemoved' = 'false'
                then recording.value
                else recording.value || '{"source": {"kind": "local"}}' end
              order by recording.ordinality
            ), '[]')
            from jsonb_array_elements(item.value -> 'recordings') with ordinality as recording
          ) else '[]' end,
          'timeline', (
            select coalesce(jsonb_agg(
              case when with_recordings or entry.value ->> 'kind' not in ('event', 'opponent')
                then entry.value
                else entry.value || '{"video": null, "isFavorite": false}' end
              order by entry.ordinality
            ), '[]')
            from jsonb_array_elements(item.value -> 'timeline') with ordinality as entry
          )
        ) order by item.ordinality), '[]')
        from jsonb_array_elements(match -> 'sets') with ordinality as item
      )
    )
  )
  from (select document -> 'match' as match) as source;
$$;

-- Drużyna i lista jej widocznych meczów. Zły, wyłączony i zastąpiony kod dają to
-- samo: nic.
create function private.shared_team(link_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', team.name,
    'showsRecordings', link.shows_recordings,
    'matches', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', match.id,
        'date', match.played_on,
        'opponent', match.opponent,
        'version', private.viewer_version(match.id, match.revision, link.shows_recordings),
        'sets', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'status', item.value -> 'status',
            'officialScore', item.value -> 'officialScore'
          ) order by item.ordinality), '[]')
          from jsonb_array_elements(match.document -> 'match' -> 'sets') with ordinality as item
        )
      ) order by match.played_on desc nulls first, match.id), '[]')
      from private.linked_matches(link_code) as match
    )
  )
  from public.team_links as link
  join public.teams as team on team.id = link.team_id
  where link.code = link_code;
$$;

-- Jeden mecz. Gdy oglądający ma już tę wersję, dokumentu nie ma w odpowiedzi.
create function private.shared_match(link_code text, match_id uuid, known_version text)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when current.version = known_version
    then jsonb_build_object('version', current.version)
    else jsonb_build_object(
      'version', current.version,
      'hiddenPlayers', to_jsonb(private.hidden_players(match.id)),
      'document', private.viewer_document(
        match.document, private.hidden_players(match.id), link.shows_recordings
      )
    ) end
  from private.linked_matches(link_code) as match
  join public.team_links as link on link.team_id = match.team_id
  cross join lateral (
    select private.viewer_version(match.id, match.revision, link.shows_recordings) as version
  ) as current
  where match.id = shared_match.match_id;
$$;

-- --- Funkcje dla aplikacji ---

create function public.team_link_code(team_id uuid) returns text
language sql stable set search_path = '' as $$
  select private.team_link_code(team_id);
$$;

create function public.renew_team_link(team_id uuid) returns text
language sql set search_path = '' as $$
  select private.renew_team_link(team_id);
$$;

create function public.disable_team_link(team_id uuid) returns void
language sql set search_path = '' as $$
  select private.disable_team_link(team_id);
$$;

create function public.shared_team(code text) returns jsonb
language sql stable set search_path = '' as $$
  select private.shared_team(code);
$$;

create function public.shared_match(code text, match_id uuid, known_version text default null)
returns jsonb
language sql stable set search_path = '' as $$
  select private.shared_match(code, match_id, known_version);
$$;

revoke execute on function private.team_link_code(uuid), private.renew_team_link(uuid),
  private.disable_team_link(uuid), private.linked_matches(text), private.hidden_players(uuid),
  private.viewer_version(uuid, integer, boolean), private.viewer_document(jsonb, uuid[], boolean),
  private.shared_team(text), private.shared_match(text, uuid, text),
  public.team_link_code(uuid), public.renew_team_link(uuid), public.disable_team_link(uuid),
  public.shared_team(text), public.shared_match(text, uuid, text)
  from public, anon, authenticated;
grant execute on function private.team_link_code(uuid), private.renew_team_link(uuid),
  private.disable_team_link(uuid), public.team_link_code(uuid), public.renew_team_link(uuid),
  public.disable_team_link(uuid)
  to authenticated;

-- Jedyne, co można zrobić bez logowania. Zalogowany też może otworzyć link.
grant usage on schema private to anon;
grant execute on function private.shared_team(text), private.shared_match(text, uuid, text),
  public.shared_team(text), public.shared_match(text, uuid, text)
  to anon, authenticated;
