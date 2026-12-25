-- Etap 10A: mecze w bazie (docs/BAZA.md, punkty 2 i 3).
--
-- Mecz to jeden dokument, taki sam jak plik meczu. Zapisuje go tylko funkcja
-- save_match: pilnuje numeru zmiany i sama uzupełnia z dokumentu pozostałe
-- kolumny i skład, więc nie mogą się z nim rozjechać.

create table public.matches (
  id uuid primary key,
  team_id uuid not null references public.teams, -- drużyny z meczem nie da się usunąć
  played_on date, -- puste: data nieuzupełniona
  opponent text,
  format_version integer not null,
  rules_version integer not null,
  document jsonb not null check (octet_length(document::text) <= 3000000),
  revision integer not null default 1, -- numer zmiany
  is_shared boolean not null default false, -- widoczny dla osób z linkiem (etap 11A)
  -- Kto edytuje. editor_id to przeglądarka, bo jedna osoba może mieć dwa komputery.
  -- Puste: nikt.
  editor_id uuid,
  editor_user uuid references public.accounts on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.accounts on delete set null
);
create index matches_team on public.matches (team_id, played_on);
create index matches_editor_user on public.matches (editor_user);
create index matches_updated_by on public.matches (updated_by);

-- Nazwa i numer z dnia meczu. Zawodnika ze składu nie da się usunąć.
create table public.match_players (
  match_id uuid not null references public.matches on delete cascade,
  player_id uuid not null references public.players,
  name text not null,
  number integer not null,
  is_active boolean not null, -- false: poza składem, ale wskazują na niego dane meczu
  primary key (match_id, player_id)
);
create index match_players_player on public.match_players (player_id);

-- --- Reguły ---

alter table public.matches enable row level security;
alter table public.match_players enable row level security;
revoke all on public.matches, public.match_players from anon, authenticated;

grant select, delete on public.matches to authenticated;
grant update (is_shared) on public.matches to authenticated;
grant select on public.match_players to authenticated;

create policy "Mecze: odczyt swoich" on public.matches for select to authenticated
  using (team_id in (select private.my_teams()));
create policy "Mecze: udostępnianie swoich" on public.matches for update to authenticated
  using (team_id in (select private.my_teams()))
  with check (team_id in (select private.my_teams()));
create policy "Mecze: usuwa admin" on public.matches for delete to authenticated
  using ((select private.is_admin()));

create policy "Skład meczu: odczyt swoich" on public.match_players for select to authenticated
  using (match_id in (select id from public.matches));

-- --- Zapis ---
-- Kody PT… to odpowiedzi, po których aplikacja rozpoznaje sytuację:
-- PT404 mecz usunięto, PT409 w bazie jest nowsza wersja, PT423 edytuje ktoś inny.

create function private.save_match(document jsonb, editor uuid, base_revision integer)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  match jsonb := document -> 'match';
  v_id uuid := (match ->> 'id')::uuid;
  v_team uuid := (match -> 'team' ->> 'id')::uuid;
  v_document jsonb;
  saved public.matches;
  v_exists boolean;
begin
  if v_team is null or not exists (
    select from private.my_teams() as mine (id) where mine.id = v_team
  ) then
    raise exception 'Brak dostępu do tej drużyny.' using errcode = '42501';
  end if;
  if v_id is null or editor is null or jsonb_typeof(match -> 'sets') is distinct from 'array'
    or jsonb_typeof(match -> 'players') is distinct from 'array' then
    raise exception 'To nie jest poprawny zapis meczu.' using errcode = '22023';
  end if;

  -- Historia cofania zostaje na komputerze, na którym powstała.
  v_document := jsonb_build_object(
    'formatVersion', document -> 'formatVersion',
    'match', match || jsonb_build_object('sets', (
      select coalesce(jsonb_agg(item.value || '{"undo": []}' order by item.ordinality), '[]')
      from jsonb_array_elements(match -> 'sets') with ordinality as item
    ))
  );

  -- Nowy mecz. Gdy ktoś właśnie dodał ten sam, liczy się to, co już jest w bazie.
  if base_revision is null then
    insert into public.matches (
      id, team_id, played_on, opponent, format_version, rules_version, document,
      editor_id, editor_user, updated_by
    ) values (
      v_id, v_team, (match ->> 'date')::date, match ->> 'opponent',
      (document ->> 'formatVersion')::integer, (match ->> 'rulesVersion')::integer, v_document,
      editor, auth.uid(), auth.uid()
    ) on conflict (id) do nothing;
    if found then
      perform private.save_match_players(v_id, match -> 'players');
      return 1;
    end if;
  end if;

  select * into saved from public.matches where id = v_id for update;
  v_exists := found;
  if v_exists and not exists (
    select from private.my_teams() as mine (id) where mine.id = saved.team_id
  ) then
    raise exception 'Brak dostępu do tego meczu.' using errcode = '42501';
  end if;
  if not v_exists then
    raise exception 'Tego meczu nie ma już w bazie.' using errcode = 'PT404';
  end if;
  -- Ten sam zapis wysłany ponownie, np. gdy internet zniknął przed odpowiedzią.
  if saved.document = v_document then
    return saved.revision;
  end if;
  if base_revision is distinct from saved.revision then
    raise exception 'W bazie jest nowsza wersja tego meczu.' using errcode = 'PT409';
  end if;
  if saved.editor_id is not null and saved.editor_id <> editor then
    raise exception 'Ten mecz edytuje ktoś inny.' using errcode = 'PT423';
  end if;

  update public.matches set
    team_id = v_team,
    played_on = (match ->> 'date')::date,
    opponent = match ->> 'opponent',
    format_version = (v_document ->> 'formatVersion')::integer,
    rules_version = (match ->> 'rulesVersion')::integer,
    document = v_document,
    revision = saved.revision + 1,
    -- Osoby z linkiem do nowej drużyny nie mogą zobaczyć meczu przez pomyłkę.
    is_shared = saved.is_shared and saved.team_id = v_team,
    editor_id = editor,
    editor_user = auth.uid(),
    updated_at = now(),
    updated_by = auth.uid()
  where id = v_id;
  perform private.save_match_players(v_id, match -> 'players');
  return saved.revision + 1;
end;
$$;

-- Zastępuje skład. Nowa osoba musi być w bazie i należeć do drużyn zapisującego,
-- a kto już był w tym meczu, może w nim zostać.
create function private.save_match_players(target uuid, players jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select from jsonb_array_elements(players) as item
    where not exists (
      select from public.match_players as known
      where known.match_id = target and known.player_id = (item ->> 'id')::uuid
    ) and not exists (
      select from public.players as player
      where player.id = (item ->> 'id')::uuid
        and (private.is_admin() or player.id in (select private.my_players()))
    )
  ) then
    raise exception 'W składzie jest osoba, której nie ma w Twoich drużynach w bazie.'
      using errcode = '23503';
  end if;
  delete from public.match_players where match_id = target;
  insert into public.match_players (match_id, player_id, name, number, is_active)
  select target, (item ->> 'id')::uuid, item ->> 'name', (item ->> 'number')::integer,
    (item ->> 'isActive')::boolean
  from jsonb_array_elements(players) as item;
end;
$$;

-- --- Kto edytuje ---

-- true: można edytować. false: robi to ktoś inny, a przejęcie wymaga zgody.
create function private.claim_match(target uuid, editor uuid, take_over boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if editor is null then
    raise exception 'Brak oznaczenia przeglądarki.' using errcode = '22023';
  end if;
  perform from public.matches
    where id = target and team_id in (select private.my_teams()) for update;
  if not found then
    raise exception 'Tego meczu nie ma już w bazie.' using errcode = 'PT404';
  end if;
  update public.matches set editor_id = editor, editor_user = auth.uid()
    where id = target and (editor_id is null or editor_id = editor or take_over);
  return found;
end;
$$;

create function private.release_match(target uuid, editor uuid) returns void
language sql security definer set search_path = '' as $$
  update public.matches set editor_id = null, editor_user = null
  where id = target and editor_id = editor and team_id in (select private.my_teams());
$$;

-- --- Funkcje dla aplikacji ---

-- Zwraca nowy numer zmiany. base_revision: numer, na którym powstał ten zapis,
-- a dla nowego meczu nic.
create function public.save_match(document jsonb, editor uuid, base_revision integer default null)
returns integer
language sql set search_path = '' as $$
  select private.save_match(document, editor, base_revision);
$$;

create function public.claim_match(match_id uuid, editor uuid, take_over boolean default false)
returns boolean
language sql set search_path = '' as $$
  select private.claim_match(match_id, editor, take_over);
$$;

create function public.release_match(match_id uuid, editor uuid) returns void
language sql set search_path = '' as $$
  select private.release_match(match_id, editor);
$$;

revoke execute on function private.save_match(jsonb, uuid, integer),
  private.save_match_players(uuid, jsonb), private.claim_match(uuid, uuid, boolean),
  private.release_match(uuid, uuid), public.save_match(jsonb, uuid, integer),
  public.claim_match(uuid, uuid, boolean), public.release_match(uuid, uuid)
  from public, anon, authenticated;
grant execute on function private.save_match(jsonb, uuid, integer),
  private.claim_match(uuid, uuid, boolean), private.release_match(uuid, uuid),
  public.save_match(jsonb, uuid, integer), public.claim_match(uuid, uuid, boolean),
  public.release_match(uuid, uuid)
  to authenticated;
