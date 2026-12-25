-- Etap 10D: nagłówki do listy meczów (docs/BAZA.md, punkty 2 i 7).
--
-- Widok tylko do odczytu, bez dokumentu meczu, żeby lista nie pobierała całej
-- historii. Niczego nie przechowuje: wszystko pochodzi z tabeli meczów.

-- security_invoker: obowiązują reguły dostępu osoby, która pyta.
create view public.match_list with (security_invoker = true) as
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
  updated_at
from public.matches;

revoke all on public.match_list from public, anon, authenticated;
grant select on public.match_list to authenticated;
