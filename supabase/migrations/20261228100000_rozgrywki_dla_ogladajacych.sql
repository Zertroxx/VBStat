-- Rozgrywki dla oglądających: lista meczów przez link podaje rozgrywki meczu
-- i to, czy mecz jest zakończony. Danych nie zmienia, a starsza strona pomija
-- nowe pola.
create or replace function private.shared_team(link_code text) returns jsonb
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
        ),
        -- Do bilansu rozgrywek. Nazwa z listy rozgrywek, więc po zmianie jest aktualna.
        'competition', (
          select jsonb_build_object('id', competition.id, 'name', competition.name)
          from public.competitions as competition
          where competition.id = match.competition_id
        ),
        'isFinished', coalesce(match.document -> 'match' -> 'isFinished' = 'true', false)
      ) order by match.played_on desc nulls first, match.id), '[]')
      from private.linked_matches(link_code) as match
    )
  )
  from public.team_links as link
  join public.teams as team on team.id = link.team_id
  where link.code = link_code;
$$;
