-- Stats page: the "From the WhatsApp community" card timed out (14 Dec 2026).
-- admin_community read every raw visit ever recorded to find each player's first day. It now uses the
-- summary tables (stats_players.first_day, stats_player_days) and reads raw events only for the chosen dates.
-- Also: admin_daily_stats and the push-taps fallback in admin_push_summary now filter by time in a way
-- that uses the created_at index, instead of converting every row's date.

create or replace function public.admin_community(p_from date, p_to date)
returns table (day date, players bigint, new_players bigint, back_next_day bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
  with cm as (
    select distinct e.player_id, (e.created_at at time zone 'Asia/Kolkata')::date as d
    from public.play_events e
    where e.event = 'arrived' and e.ref = 'cm'
      and e.created_at >= (p_from::timestamp at time zone 'Asia/Kolkata')
      and e.created_at < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
  )
  select c.d,
    count(*)::bigint,
    count(*) filter (where sp.first_day = c.d)::bigint,
    count(*) filter (where exists (select 1 from public.stats_player_days b where b.player_id = c.player_id and b.d = c.d + 1))::bigint
  from cm c left join public.stats_players sp on sp.player_id = c.player_id
  group by c.d
  order by c.d;
end $$;
grant execute on function public.admin_community(date, date) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_daily_stats(p_from date, p_to date, p_puzzle uuid DEFAULT NULL::uuid)
 RETURNS TABLE(day date, opens bigint, players bigint, started bigint, completed bigint, median_solve_ms numeric, play_ms bigint, shares bigint, share_whatsapp bigint, share_facebook bigint, share_instagram bigint, share_copy bigint, share_native bigint, arrivals bigint, suggested bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
  with ev as (
    select e.*, (e.created_at at time zone 'Asia/Kolkata')::date as d
    from public.play_events e
    where e.created_at >= (p_from::timestamp at time zone 'Asia/Kolkata')
      and e.created_at < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
      and (p_puzzle is null or e.puzzle_id = p_puzzle)
  ),
  firsts as (
    -- each player's first finish of each puzzle, dated on the day it happened
    select distinct on (ev.puzzle_id, ev.player_id) ev.d, ev.value_ms as ms
    from ev where ev.event = 'completed' and ev.value_ms between 15000 and 10800000
    order by ev.puzzle_id, ev.player_id, ev.created_at
  )
  select g.d,
    g.opens, g.players, g.started, g.completed,
    case when g.d is null
      then (select percentile_cont(0.5) within group (order by f.ms) from firsts f)::numeric
      else (select percentile_cont(0.5) within group (order by f.ms) from firsts f where f.d = g.d)::numeric
    end,
    g.play_ms, g.shares, g.wa, g.fb, g.ig, g.cp, g.nat, g.arr, g.sug
  from (
    select ev.d,
      count(*) filter (where ev.event = 'opened') as opens,
      count(distinct ev.player_id) filter (where ev.event = 'opened') as players,
      count(distinct ev.player_id::text || ev.puzzle_id::text) filter (where ev.event in ('started', 'completed')) as started,
      count(distinct ev.player_id::text || ev.puzzle_id::text) filter (where ev.event = 'completed') as completed,
      coalesce(sum(ev.value_ms) filter (where ev.event = 'left'), 0)::bigint as play_ms,
      count(*) filter (where ev.event = 'shared') as shares,
      count(*) filter (where ev.event = 'shared' and ev.channel = 'whatsapp') as wa,
      count(*) filter (where ev.event = 'shared' and ev.channel = 'facebook') as fb,
      count(*) filter (where ev.event = 'shared' and ev.channel = 'instagram') as ig,
      count(*) filter (where ev.event = 'shared' and ev.channel = 'copy') as cp,
      count(*) filter (where ev.event = 'shared' and ev.channel = 'native') as nat,
      count(distinct ev.player_id) filter (where ev.event = 'arrived' and ev.ref is distinct from 'cm') as arr,
      count(distinct ev.session_id) filter (where ev.event = 'suggested') as sug
    from ev
    group by grouping sets ((ev.d), ())
  ) g
  order by g.d nulls first;
end $function$;

CREATE OR REPLACE FUNCTION public.admin_push_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare timer boolean := false;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  begin
    execute 'select exists (select 1 from cron.job where jobname = ''ck-push-tick'')' into timer;
  exception when others then timer := false;
  end;
  return jsonb_build_object(
    'keys', exists (select 1 from public.push_keys),
    'timer', timer,
    'cron_available', exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net'),
    'active', (select count(*) from public.push_subscriptions where active),
    'stopped', (select count(*) from public.push_subscriptions where not active),
    'new_7d', (select count(*) from public.push_subscriptions where active and created_at > now() - interval '7 days'),
    'log', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select l.created_at, l.day, l.kind, l.title, l.body, l.sent, l.failed, l.removed,
          coalesce(l.taps, (select count(distinct e.player_id) from public.play_events e
            where e.event = 'arrived' and e.ref = 'pn'
              and e.created_at >= (l.day::timestamp at time zone 'Asia/Kolkata')
              and e.created_at < ((l.day + 1)::timestamp at time zone 'Asia/Kolkata'))) as taps
        from public.push_log l order by l.created_at desc limit 30
      ) x), '[]'::jsonb)
  );
end $function$;
