-- Etap 9A: drużyny, zawodnicy, konta i reguły dostępu (docs/BAZA.md, punkty 1 i 2).
--
-- Dostęp ma dwie warstwy: uprawnienia (grant) mówią, co w ogóle można zrobić
-- z tabelą, a reguły (policy) na których wierszach. Bez obu nie ma dostępu.

-- Potrzebne do pilnowania, żeby okresy się nie nakładały.
create extension if not exists btree_gist with schema extensions;

-- Nowe tabele i funkcje są domyślnie zamknięte. Każda kolejna migracja musi
-- świadomie nadać uprawnienia.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- Funkcje pomocnicze. Tego schematu nie widać z internetu.
create schema private;
grant usage on schema private to authenticated;

-- --- Tabele ---

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  is_archived boolean not null default false
);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  is_archived boolean not null default false,
  is_hidden boolean not null default false
);
comment on column public.players.is_hidden is 'Nazwa ukryta przed oglądającymi przez link. Zmienia tylko admin.';

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players on delete cascade,
  team_id uuid not null references public.teams on delete cascade,
  number integer not null check (number >= 0),
  starts_on date, -- puste: początek nieznany
  ends_on date, -- ostatni dzień; puste: nadal w drużynie
  constraint memberships_dates check (starts_on <= ends_on),
  -- Obie daty należą do okresu, a pusta nie ogranicza go z tej strony.
  constraint memberships_no_overlap exclude using gist (
    player_id extensions.gist_uuid_ops with =,
    team_id extensions.gist_uuid_ops with =,
    daterange(starts_on, ends_on, '[]') with &&
  )
);
create index memberships_team on public.memberships (team_id);

-- Wiersz powstaje sam przy zakładaniu konta w panelu i nie daje uprawnień.
-- Adres e-mail zostaje tylko w systemie logowania.
create table public.accounts (
  user_id uuid primary key references auth.users on delete cascade,
  is_admin boolean not null default false
);

create table public.team_statisticians (
  user_id uuid not null references public.accounts on delete cascade,
  team_id uuid not null references public.teams on delete cascade,
  primary key (user_id, team_id)
);
create index team_statisticians_team on public.team_statisticians (team_id);

-- --- Kto co może ---
-- Funkcje czytają tabele z pominięciem reguł (security definer), bo inaczej
-- reguły sprawdzałyby same siebie. Zwracają tylko odpowiedź o zalogowanej osobie.

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.accounts where user_id = auth.uid() and is_admin
  );
$$;

-- Drużyny, które zalogowana osoba może prowadzić.
create function private.my_teams() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.teams where private.is_admin()
  union
  select team_id from public.team_statisticians where user_id = auth.uid();
$$;

-- Zawodnicy, którzy należą lub należeli do tych drużyn.
create function private.my_players() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select player_id from public.memberships
  where team_id in (select private.my_teams());
$$;

-- Nazwa i archiwum są wspólne dla wszystkich drużyn, więc statystyk zmienia je
-- tylko u osoby, która nie należy i nie należała do żadnej innej.
create function private.my_own_players() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select player_id from public.memberships
  group by player_id
  having bool_and(team_id in (select private.my_teams()));
$$;

-- --- Reguły ---

alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.memberships enable row level security;
alter table public.accounts enable row level security;
alter table public.team_statisticians enable row level security;

revoke all on public.teams, public.players, public.memberships, public.accounts,
  public.team_statisticians from anon, authenticated;

grant select, insert, delete on public.teams, public.players, public.memberships,
  public.team_statisticians to authenticated;
grant select on public.accounts to authenticated;
-- Zmiana ID przeniosłaby dane na inną osobę lub drużynę, więc nie jest możliwa.
grant update (name, is_archived) on public.teams to authenticated;
grant update (name, is_archived, is_hidden) on public.players to authenticated;
grant update (number, starts_on, ends_on) on public.memberships to authenticated;
grant update (is_admin) on public.accounts to authenticated;

create policy "Drużyny: odczyt swoich" on public.teams for select to authenticated
  using (id in (select private.my_teams()));
create policy "Drużyny: dodaje admin" on public.teams for insert to authenticated
  with check ((select private.is_admin()));
create policy "Drużyny: zmienia admin" on public.teams for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Drużyny: usuwa admin" on public.teams for delete to authenticated
  using ((select private.is_admin()));

create policy "Zawodnicy: odczyt swoich" on public.players for select to authenticated
  using ((select private.is_admin()) or id in (select private.my_players()));
-- Statystyk dodaje nową osobę przez public.add_player, od razu do drużyny.
create policy "Zawodnicy: dodaje admin" on public.players for insert to authenticated
  with check ((select private.is_admin()));
create policy "Zawodnicy: zmiana swoich" on public.players for update to authenticated
  using ((select private.is_admin()) or id in (select private.my_own_players()))
  with check ((select private.is_admin()) or id in (select private.my_own_players()));
create policy "Zawodnicy: usuwa admin" on public.players for delete to authenticated
  using ((select private.is_admin()));

create policy "Przynależność: odczyt swoich" on public.memberships for select to authenticated
  using (team_id in (select private.my_teams()));
-- Statystyk nie przypisze osoby, której nie widzi, więc nie pozna jej nazwy.
create policy "Przynależność: dodawanie w swoich" on public.memberships for insert to authenticated
  with check (
    team_id in (select private.my_teams())
    and ((select private.is_admin()) or player_id in (select private.my_players()))
  );
create policy "Przynależność: zmiana w swoich" on public.memberships for update to authenticated
  using (team_id in (select private.my_teams()))
  with check (team_id in (select private.my_teams()));
create policy "Przynależność: usuwanie w swoich" on public.memberships for delete to authenticated
  using (team_id in (select private.my_teams()));

create policy "Konta: odczyt swojego" on public.accounts for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "Konta: zmienia admin" on public.accounts for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "Statystycy: odczyt swoich" on public.team_statisticians for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "Statystycy: przypisuje admin" on public.team_statisticians for insert to authenticated
  with check ((select private.is_admin()));
create policy "Statystycy: odbiera admin" on public.team_statisticians for delete to authenticated
  using ((select private.is_admin()));

-- --- Zasady, których nie da się zapisać regułą ---
-- Puste auth.uid() oznacza pracę w panelu Supabase, czyli właściciela projektu.

create function private.protect_hidden_flag() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not private.is_admin() then
    raise exception 'Zawodnika przed oglądającymi ukrywa tylko admin.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger protect_hidden_flag before update on public.players
  for each row when (old.is_hidden is distinct from new.is_hidden)
  execute function private.protect_hidden_flag();

-- Statystyk poprawia okresy, ale nie usuwa osoby z drużyny. Odejście to data końca.
create function private.protect_last_period() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not private.is_admin() and not exists (
    select from public.memberships
    where player_id = old.player_id and team_id = old.team_id
  ) then
    raise exception 'Zawodnika z drużyny usuwa tylko admin.' using errcode = '42501';
  end if;
  return null;
end;
$$;
create trigger protect_last_period after delete on public.memberships
  for each row execute function private.protect_last_period();

-- Zawsze zostaje choć jeden admin, także przy zmianach w panelu.
create function private.protect_last_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Dwie takie zmiany naraz wykonują się po kolei.
  perform pg_advisory_xact_lock(hashtext('vbstat:last_admin'));
  if not exists (select from public.accounts where is_admin) then
    raise exception 'Nie można odebrać uprawnień ostatniemu adminowi.' using errcode = '23514';
  end if;
  return null;
end;
$$;
create trigger protect_last_admin_update after update on public.accounts
  for each row when (old.is_admin and not new.is_admin)
  execute function private.protect_last_admin();
create trigger protect_last_admin_delete after delete on public.accounts
  for each row when (old.is_admin)
  execute function private.protect_last_admin();

create function private.create_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.accounts (user_id) values (new.id);
  return new;
end;
$$;
create trigger create_account after insert on auth.users
  for each row execute function private.create_account();

-- Konta założone przed tą migracją.
insert into public.accounts (user_id) select id from auth.users;

-- --- Nowy zawodnik ---
-- Osoba i jej pierwszy okres powstają razem, więc nikt nie zostaje bez drużyny.

create function private.add_player(
  player_id uuid, team_id uuid, name text, number integer, starts_on date
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select from private.my_teams() as mine (id) where mine.id = add_player.team_id
  ) then
    raise exception 'Brak dostępu do tej drużyny.' using errcode = '42501';
  end if;
  insert into public.players (id, name) values (add_player.player_id, add_player.name);
  insert into public.memberships (player_id, team_id, number, starts_on)
  values (add_player.player_id, add_player.team_id, add_player.number, add_player.starts_on);
end;
$$;

create function public.add_player(
  player_id uuid, team_id uuid, name text, number integer, starts_on date default null
) returns void
language sql set search_path = '' as $$
  select private.add_player(player_id, team_id, name, number, starts_on);
$$;

-- Funkcje wyzwalaczy nie są na liście: baza uruchamia je sama.
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin(), private.my_teams(), private.my_players(),
  private.my_own_players(), private.add_player(uuid, uuid, text, integer, date)
  to authenticated;
revoke execute on function public.add_player(uuid, uuid, text, integer, date) from public, anon;
grant execute on function public.add_player(uuid, uuid, text, integer, date) to authenticated;
