-- Etap 10E: kopia zapasowa całej bazy i jej odtworzenie (docs/BAZA.md, punkt 5).
--
-- Dwie funkcje tylko dla admina. Nie zmieniają tabel ani obecnych funkcji.

-- Całość w jednym zapytaniu, więc zmiana zapisana w trakcie nie rozjedzie danych
-- (stable: wszystko z tej samej chwili). Nie ma tu kont, adresów e-mail i tego,
-- kto edytuje. Skład meczu jest w dokumencie.
create function private.export_backup() returns jsonb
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

-- Dodaje z kopii to, czego brakuje w bazie. Niczego nie usuwa i nie zmienia.
-- apply = false: tylko sprawdza, co by się stało. Zwraca dla każdego rodzaju danych:
--   added      ID do dodania (albo dodane)
--   same       ile już jest w bazie
--   different  ID, które mają w bazie inne dane; zostają bez zmian
--   skipped    (tylko statystycy) przypisania kont, których nie ma w bazie
-- Funkcja to jedna operacja: każdy błąd cofa całe odtworzenie.
create function private.restore_backup(backup jsonb, apply boolean) returns jsonb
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
    ) then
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
  from unnest(array['teams', 'players', 'memberships', 'matches', 'statisticians']) as parts (part);

  if not apply then
    return plan;
  end if;

  insert into public.teams (id, name, is_archived)
  select id, name, is_archived
  from jsonb_to_recordset(backup -> 'teams') as copy (id uuid, name text, is_archived boolean)
  where plan -> 'teams' -> 'added' @> to_jsonb(id);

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

-- --- Funkcje dla aplikacji ---

create function public.export_backup() returns jsonb
language sql stable set search_path = '' as $$
  select private.export_backup();
$$;

create function public.restore_backup(backup jsonb, apply boolean default false) returns jsonb
language sql set search_path = '' as $$
  select private.restore_backup(backup, apply);
$$;

revoke execute on function private.export_backup(), private.restore_backup(jsonb, boolean),
  public.export_backup(), public.restore_backup(jsonb, boolean)
  from public, anon, authenticated;
grant execute on function private.export_backup(), private.restore_backup(jsonb, boolean),
  public.export_backup(), public.restore_backup(jsonb, boolean)
  to authenticated;
