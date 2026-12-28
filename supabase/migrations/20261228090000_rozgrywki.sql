-- Rozgrywki (ligi i turnieje) drużyny i przypisanie do nich meczów
-- (docs/BAZA.md, punkty 1, 2 i 5).
--
-- Tylko dodaje, więc aplikacja sprzed tej zmiany działa jak dotąd. Mecz wskazuje
-- rozgrywki w swoim dokumencie: match.competition = {"id": …, "name": …} albo nic.

create table public.competitions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  name text not null check (btrim(name) <> ''),
  is_finished boolean not null default false, -- nie podpowiada się przy nowym meczu
  unique (id, team_id) -- dla klucza w tabeli meczów
);
create index competitions_team on public.competitions (team_id);

alter table public.competitions enable row level security;
revoke all on public.competitions from anon, authenticated;

grant select, insert, delete on public.competitions to authenticated;
-- Bez zmiany drużyny i ID.
grant update (name, is_finished) on public.competitions to authenticated;

create policy "Rozgrywki: odczyt swoich" on public.competitions for select to authenticated
  using (team_id in (select private.my_teams()));
create policy "Rozgrywki: dodawanie w swoich" on public.competitions for insert to authenticated
  with check (team_id in (select private.my_teams()));
create policy "Rozgrywki: zmiana w swoich" on public.competitions for update to authenticated
  using (team_id in (select private.my_teams()))
  with check (team_id in (select private.my_teams()));
create policy "Rozgrywki: usuwa admin" on public.competitions for delete to authenticated
  using ((select private.is_admin()));

-- Kolumna wynika z dokumentu, więc nie może się z nim rozjechać. Klucz pilnuje,
-- żeby rozgrywki istniały, należały do drużyny meczu i nie zniknęły spod meczów.
alter table public.matches
  add column competition_id uuid
    generated always as ((document -> 'match' -> 'competition' ->> 'id')::uuid) stored,
  add constraint matches_competition foreign key (competition_id, team_id)
    references public.competitions (id, team_id);
create index matches_competition on public.matches (competition_id, team_id);

-- --- Lista meczów: dochodzi ID rozgrywek ---

create or replace view public.match_list with (security_invoker = true) as
select
  id,
  team_id,
  document -> 'match' -> 'team' ->> 'name' as team_name, -- nazwa z dnia meczu
  played_on,
  opponent,
  -- Stan i wynik rzeczywisty każdego seta, po kolei. Wynik seta w toku liczy
  -- tylko aplikacja (domain/replay.ts), więc tutaj go nie ma.
  (
    select coalesce(jsonb_agg(jsonb_build_object(
      'status', item.value -> 'status',
      'officialScore', item.value -> 'officialScore'
    ) order by item.ordinality), '[]')
    from jsonb_array_elements(document -> 'match' -> 'sets') with ordinality as item
  ) as sets,
  revision,
  is_shared,
  editor_id,
  editor_user,
  updated_at,
  competition_id
from public.matches;

-- --- Odczyt przez link ---

create or replace function private.viewer_document(document jsonb, hidden uuid[], with_recordings boolean)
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
    -- Tylko gdy zapis ma to pole, więc starsze mecze wyglądają jak dotąd.
    || case when match ? 'competition'
      then jsonb_build_object('competition', match -> 'competition')
      else '{}' end
  )
  from (select document -> 'match' as match) as source;
$$;

-- --- Kopia zapasowa ---
-- Numer wersji kopii zostaje, bo stare kopie nadal da się odtworzyć.

create or replace function private.export_backup() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Kopię zapasową pobiera tylko admin.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'kind', 'vbstat-backup',
    'backupVersion', 1,
    'exportedAt', now(),
    'teams', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'is_archived', is_archived
      ) order by id), '[]') from public.teams
    ),
    'competitions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'team_id', team_id, 'name', name, 'is_finished', is_finished
      ) order by id), '[]') from public.competitions
    ),
    'players', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'is_archived', is_archived, 'is_hidden', is_hidden
      ) order by id), '[]') from public.players
    ),
    'memberships', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'player_id', player_id, 'team_id', team_id, 'number', number,
        'starts_on', starts_on, 'ends_on', ends_on
      ) order by id), '[]') from public.memberships
    ),
    'matches', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'document', document, 'revision', revision, 'is_shared', is_shared,
        'updated_at', updated_at
      ) order by id), '[]') from public.matches
    ),
    'statisticians', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', user_id, 'team_id', team_id
      ) order by user_id, team_id), '[]') from public.team_statisticians
    )
  );
end;
$$;

create or replace function private.restore_backup(backup jsonb, apply boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  plan jsonb;
  item record;
begin
  if not private.is_admin() then
    raise exception 'Kopię zapasową odtwarza tylko admin.' using errcode = '42501';
  end if;
  if backup ->> 'kind' is distinct from 'vbstat-backup'
    or backup -> 'backupVersion' is distinct from '1'::jsonb
    or exists (
      select from unnest(array['teams', 'players', 'memberships', 'matches', 'statisticians']) as part
      where jsonb_typeof(backup -> part) is distinct from 'array'
    )
    -- Kopie sprzed rozgrywek i drużyny z przeglądarki nie mają tej listy.
    or jsonb_typeof(coalesce(backup -> 'competitions', '[]')) is distinct from 'array' then
    raise exception 'To nie jest kopia zapasowa, którą można odtworzyć.' using errcode = '22023';
  end if;

  with states as (
    select 'teams' as part, to_jsonb(copy.id) as id, case
      when saved.id is null then 'added'
      when (saved.name, saved.is_archived) = (copy.name, copy.is_archived) then 'same'
      else 'different' end as state
    from jsonb_to_recordset(backup -> 'teams') as copy (id uuid, name text, is_archived boolean)
    left join public.teams as saved on saved.id = copy.id

    union all
    select 'competitions', to_jsonb(copy.id), case
      when saved.id is null then 'added'
      when (saved.team_id, saved.name, saved.is_finished)
        = (copy.team_id, copy.name, copy.is_finished) then 'same'
      else 'different' end
    from jsonb_to_recordset(coalesce(backup -> 'competitions', '[]'))
      as copy (id uuid, team_id uuid, name text, is_finished boolean)
    left join public.competitions as saved on saved.id = copy.id

    union all
    select 'players', to_jsonb(copy.id), case
      when saved.id is null then 'added'
      when (saved.name, saved.is_archived, saved.is_hidden)
        = (copy.name, copy.is_archived, copy.is_hidden) then 'same'
      else 'different' end
    from jsonb_to_recordset(backup -> 'players')
      as copy (id uuid, name text, is_archived boolean, is_hidden boolean)
    left join public.players as saved on saved.id = copy.id

    -- Ten sam okres mógł zostać usunięty i wpisany od nowa, już z innym ID. Okres,
    -- który nakłada się na inny okres tej osoby w drużynie, nie może być dodany.
    union all
    select 'memberships', to_jsonb(copy.id), case
      when exists (
        select from public.memberships as saved
        where (saved.player_id, saved.team_id, saved.number)
            = (copy.player_id, copy.team_id, copy.number)
          and saved.starts_on is not distinct from copy.starts_on
          and saved.ends_on is not distinct from copy.ends_on
      ) then 'same'
      when exists (
        select from public.memberships as saved
        where saved.id = copy.id or (
          saved.player_id = copy.player_id and saved.team_id = copy.team_id
          and daterange(saved.starts_on, saved.ends_on, '[]')
            && daterange(copy.starts_on, copy.ends_on, '[]')
        )
      ) then 'different'
      else 'added' end
    from jsonb_to_recordset(backup -> 'memberships') as copy (
      id uuid, player_id uuid, team_id uuid, number integer, starts_on date, ends_on date
    )

    union all
    select 'matches', to_jsonb(copy.id), case
      when saved.id is null then 'added'
      when saved.document = copy.document and saved.is_shared = copy.is_shared then 'same'
      else 'different' end
    from jsonb_to_recordset(backup -> 'matches')
      as copy (id uuid, document jsonb, is_shared boolean)
    left join public.matches as saved on saved.id = copy.id

    union all
    select 'statisticians', to_jsonb(copy), case
      when saved.user_id is not null then 'same'
      when account.user_id is null then 'skipped'
      else 'added' end
    from jsonb_to_recordset(backup -> 'statisticians') as copy (user_id uuid, team_id uuid)
    left join public.team_statisticians as saved
      on saved.user_id = copy.user_id and saved.team_id = copy.team_id
    left join public.accounts as account on account.user_id = copy.user_id
  )
  select jsonb_object_agg(parts.part, (
    select jsonb_build_object(
      'added', coalesce(jsonb_agg(id) filter (where state = 'added'), '[]'),
      'same', count(*) filter (where state = 'same'),
      'different', coalesce(jsonb_agg(id) filter (where state = 'different'), '[]'),
      'skipped', coalesce(jsonb_agg(id) filter (where state = 'skipped'), '[]')
    ) from states where states.part = parts.part
  )) into plan
  from unnest(array[
    'teams', 'competitions', 'players', 'memberships', 'matches', 'statisticians'
  ]) as parts (part);

  if not apply then
    return plan;
  end if;

  insert into public.teams (id, name, is_archived)
  select id, name, is_archived
  from jsonb_to_recordset(backup -> 'teams') as copy (id uuid, name text, is_archived boolean)
  where plan -> 'teams' -> 'added' @> to_jsonb(id);

  -- Przed meczami, bo mecz może wskazywać na rozgrywki.
  insert into public.competitions (id, team_id, name, is_finished)
  select id, team_id, name, is_finished
  from jsonb_to_recordset(coalesce(backup -> 'competitions', '[]'))
    as copy (id uuid, team_id uuid, name text, is_finished boolean)
  where plan -> 'competitions' -> 'added' @> to_jsonb(id);

  insert into public.players (id, name, is_archived, is_hidden)
  select id, name, is_archived, is_hidden
  from jsonb_to_recordset(backup -> 'players')
    as copy (id uuid, name text, is_archived boolean, is_hidden boolean)
  where plan -> 'players' -> 'added' @> to_jsonb(id);

  insert into public.memberships (id, player_id, team_id, number, starts_on, ends_on)
  select id, player_id, team_id, number, starts_on, ends_on
  from jsonb_to_recordset(backup -> 'memberships') as copy (
    id uuid, player_id uuid, team_id uuid, number integer, starts_on date, ends_on date
  )
  where plan -> 'memberships' -> 'added' @> to_jsonb(id);

  insert into public.team_statisticians (user_id, team_id)
  select user_id, team_id
  from jsonb_to_recordset(backup -> 'statisticians') as copy (user_id uuid, team_id uuid)
  where plan -> 'statisticians' -> 'added' @> jsonb_build_array(to_jsonb(copy));

  -- Mecz zapisuje ta sama funkcja co zawsze, więc skład i pozostałe kolumny
  -- pochodzą z dokumentu.
  for item in
    select id, document, revision, is_shared, updated_at
    from jsonb_to_recordset(backup -> 'matches') as copy (
      id uuid, document jsonb, revision integer, is_shared boolean, updated_at timestamptz
    )
    where plan -> 'matches' -> 'added' @> to_jsonb(id)
  loop
    if item.id is distinct from (item.document -> 'match' ->> 'id')::uuid then
      raise exception 'Mecz w kopii ma niezgodne ID.' using errcode = '22023';
    end if;
    perform private.save_match(item.document, gen_random_uuid(), null);
    update public.matches set
      -- Inna przeglądarka może mieć ten mecz z numerem wyższym niż w kopii. Gdyby
      -- numery się zrównały, nadpisałaby go bez pytania. Liczba sekund od 2020 r.
      -- jest większa niż każdy numer nadany wcześniej.
      revision = greatest(
        item.revision + 1,
        extract(epoch from clock_timestamp() - timestamptz '2020-01-01 00:00+00')::integer
      ),
      is_shared = item.is_shared,
      updated_at = item.updated_at,
      updated_by = null, -- kopia nie mówi, kto zmienił mecz ostatnio
      editor_id = null,
      editor_user = null
    where id = item.id;
  end loop;

  return plan;
end;
$$;
