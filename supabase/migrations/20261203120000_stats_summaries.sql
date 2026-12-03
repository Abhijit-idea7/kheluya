-- Stats summaries and automatic clean-up (3 Dec 2026)
--
-- Why: play_events (one row per open / start / finish / share / visit) had 373,170 rows and 104 MB after
-- five weeks, growing ~3 MB a day, and the Stats page re-read all of it every time.
--
-- What this does:
-- 1. Small summary tables, kept forever:
--      stats_player_days   one row per phone per day it opened a puzzle      (returning players, retention)
--      stats_players       one row per phone: first day, last day, days played
--      stats_daily         one row per day: players, new, returning, solvers, shares, people via links
--      stats_puzzle_day    one row per puzzle per day: opens, shares by app, play time, suggestions
--      stats_puzzle_players one row per phone per puzzle: when it opened / started / finished, solve time
-- 2. stats_rollup() fills them from play_events. It runs when the Stats page opens (today's numbers) and
--    every night at 1:10 am India time (yesterday final + clean-up).
-- 3. Clean-up, once a day:
--      play_events and site_events older than 'stats_keep_days' (Admin setting, default 30 days)
--      shop_leads older than 30 days (as the privacy policy says)
--      push_log older than 400 days; the timer's own run log older than 7 days
--    Orders, invoices, sign-ups, messages, puzzles and the summaries are never deleted.
-- 4. The Stats functions that re-read all history now read the summaries.

-- ---------------------------------------------------------------- tables
create table if not exists public.stats_player_days (
  player_id uuid not null,
  d date not null,
  primary key (player_id, d)
);
create index if not exists stats_player_days_d_idx on public.stats_player_days (d);

create table if not exists public.stats_players (
  player_id uuid primary key,
  first_day date not null,
  last_day date not null,
  days int not null default 1
);

create table if not exists public.stats_daily (
  d date primary key,
  players int not null default 0,
  new_players int not null default 0,
  returning_players int not null default 0,
  solvers int not null default 0,
  shares int not null default 0,
  via_links int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.stats_puzzle_day (
  d date not null,
  puzzle_id uuid not null references public.puzzles(id) on delete cascade,
  opens int not null default 0,
  play_ms bigint not null default 0,
  shares int not null default 0,
  share_whatsapp int not null default 0,
  share_facebook int not null default 0,
  share_instagram int not null default 0,
  share_copy int not null default 0,
  share_native int not null default 0,
  suggested int not null default 0,
  primary key (d, puzzle_id)
);

create table if not exists public.stats_puzzle_players (
  puzzle_id uuid not null references public.puzzles(id) on delete cascade,
  player_id uuid not null,
  opened_day date,
  started_day date,
  completed_day date,
  solve_ms int,
  arrived_day date,
  primary key (puzzle_id, player_id)
);

alter table public.stats_player_days enable row level security;
alter table public.stats_players enable row level security;
alter table public.stats_daily enable row level security;
alter table public.stats_puzzle_day enable row level security;
alter table public.stats_puzzle_players enable row level security;
-- no policies: only the functions below read or write them

alter table public.push_log add column if not exists taps int;   -- kept here so old notification taps survive the clean-up

insert into public.site_settings (key, value) values ('stats_keep_days', '30') on conflict (key) do nothing;

-- ---------------------------------------------------------------- one day
create or replace function public.stats_rollup_day(p_d date)
returns void language plpgsql security definer set search_path = public as $$
declare
  t0 timestamptz := p_d::timestamp at time zone 'Asia/Kolkata';
  t1 timestamptz := (p_d + 1)::timestamp at time zone 'Asia/Kolkata';
begin
  -- phones that opened a puzzle that day
  insert into public.stats_player_days (player_id, d)
  select distinct e.player_id, p_d from public.play_events e
  where e.created_at >= t0 and e.created_at < t1 and e.event = 'opened'
  on conflict do nothing;

  insert into public.stats_players as s (player_id, first_day, last_day, days)
  select pd.player_id, p_d, p_d, 1 from public.stats_player_days pd where pd.d = p_d
  on conflict (player_id) do update set
    first_day = least(s.first_day, excluded.first_day),
    last_day = greatest(s.last_day, excluded.last_day),
    days = (select count(*) from public.stats_player_days x where x.player_id = s.player_id);

  -- per puzzle, per day (things that simply add up)
  delete from public.stats_puzzle_day where d = p_d;
  insert into public.stats_puzzle_day (d, puzzle_id, opens, play_ms, shares, share_whatsapp, share_facebook, share_instagram, share_copy, share_native, suggested)
  select p_d, e.puzzle_id,
    count(*) filter (where e.event = 'opened'),
    coalesce(sum(e.value_ms) filter (where e.event = 'left'), 0),
    count(*) filter (where e.event = 'shared'),
    count(*) filter (where e.event = 'shared' and e.channel = 'whatsapp'),
    count(*) filter (where e.event = 'shared' and e.channel = 'facebook'),
    count(*) filter (where e.event = 'shared' and e.channel = 'instagram'),
    count(*) filter (where e.event = 'shared' and e.channel = 'copy'),
    count(*) filter (where e.event = 'shared' and e.channel = 'native'),
    count(distinct e.session_id) filter (where e.event = 'suggested')
  from public.play_events e
  where e.created_at >= t0 and e.created_at < t1
  group by e.puzzle_id;

  -- per phone, per puzzle (things that must not be double counted)
  insert into public.stats_puzzle_players as s (puzzle_id, player_id, opened_day, started_day, completed_day, solve_ms, arrived_day)
  select e.puzzle_id, e.player_id,
    case when bool_or(e.event = 'opened') then p_d end,
    case when bool_or(e.event in ('started', 'completed')) then p_d end,
    case when bool_or(e.event = 'completed') then p_d end,
    (array_agg(e.value_ms order by e.created_at) filter (where e.event = 'completed' and e.value_ms between 15000 and 10800000))[1],
    case when bool_or(e.event = 'arrived' and e.ref is distinct from 'cm') then p_d end
  from public.play_events e
  where e.created_at >= t0 and e.created_at < t1 and e.event in ('opened', 'started', 'completed', 'arrived')
  group by e.puzzle_id, e.player_id
  on conflict (puzzle_id, player_id) do update set
    opened_day = least(s.opened_day, excluded.opened_day),
    started_day = least(s.started_day, excluded.started_day),
    completed_day = least(s.completed_day, excluded.completed_day),
    solve_ms = coalesce(s.solve_ms, excluded.solve_ms),
    arrived_day = least(s.arrived_day, excluded.arrived_day);

  -- the day's headline numbers
  delete from public.stats_daily where d = p_d;
  insert into public.stats_daily (d, players, new_players, returning_players, solvers, shares, via_links)
  select p_d,
    (select count(*) from public.stats_player_days pd where pd.d = p_d),
    (select count(*) from public.stats_player_days pd join public.stats_players sp using (player_id) where pd.d = p_d and sp.first_day = p_d),
    (select count(*) from public.stats_player_days pd join public.stats_players sp using (player_id) where pd.d = p_d and sp.first_day < p_d),
    (select count(distinct e.player_id) from public.play_events e where e.created_at >= t0 and e.created_at < t1 and e.event = 'completed'),
    (select count(*) from public.play_events e where e.created_at >= t0 and e.created_at < t1 and e.event = 'shared'),
    (select count(distinct e.player_id) from public.play_events e where e.created_at >= t0 and e.created_at < t1 and e.event = 'arrived');

  -- taps on that day's notification
  update public.push_log l set taps = (
    select count(distinct e.player_id) from public.play_events e
    where e.created_at >= t0 and e.created_at < t1 and e.event = 'arrived' and e.ref = 'pn')
  where l.day = p_d;
end $$;
revoke execute on function public.stats_rollup_day(date) from public, anon, authenticated;

-- ---------------------------------------------------------------- catch up + clean up
create or replace function public.stats_rollup()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  keep int := greatest(14, coalesce((select (value #>> '{}')::int from public.site_settings where key = 'stats_keep_days'), 30));
  oldest_raw date := (select (min(created_at) at time zone 'Asia/Kolkata')::date from public.play_events);
  start_d date;
  d date;
  rolled int := 0;
  removed bigint := 0;
  n bigint;
begin
  -- serialise: the timer and an open Stats page should not roll up at the same moment
  perform pg_advisory_xact_lock(424242);

  if oldest_raw is not null then
    -- redo the last summarised day (it may have been part-way), then every day up to today;
    -- never redo a day whose raw events have already been cleaned away
    start_d := greatest(oldest_raw, coalesce((select max(sd.d) from public.stats_daily sd), oldest_raw) - 1);
    d := start_d;
    while d <= today loop
      perform public.stats_rollup_day(d);
      rolled := rolled + 1;
      d := d + 1;
    end loop;
  end if;

  -- clean-up, at most once a day
  if coalesce((select value #>> '{}' from public.site_settings where key = 'stats_last_cleanup'), '') <> today::text then
    -- only remove raw days that are already summarised
    delete from public.play_events
    where created_at < ((today - keep)::timestamp at time zone 'Asia/Kolkata')
      and (created_at at time zone 'Asia/Kolkata')::date <= coalesce((select max(sd.d) from public.stats_daily sd), today - keep - 1);
    get diagnostics n = row_count; removed := removed + n;
    delete from public.site_events where created_at < ((today - keep)::timestamp at time zone 'Asia/Kolkata');
    get diagnostics n = row_count; removed := removed + n;
    delete from public.shop_leads where updated_at < now() - interval '30 days';
    delete from public.push_log where created_at < now() - interval '400 days';
    begin
      execute 'delete from cron.job_run_details where end_time < now() - interval ''7 days''';
    exception when others then null;
    end;
    insert into public.site_settings (key, value) values ('stats_last_cleanup', to_jsonb(today::text))
    on conflict (key) do update set value = excluded.value;
  end if;

  return jsonb_build_object('days_rolled', rolled, 'rows_removed', removed, 'keep_days', keep);
end $$;
revoke execute on function public.stats_rollup() from public, anon, authenticated;

-- Admin: bring the summaries up to the minute (the Stats page calls this when it opens)
create or replace function public.admin_stats_refresh()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return public.stats_rollup();
end $$;
grant execute on function public.admin_stats_refresh() to authenticated;

-- Admin: how much is stored (Settings page)
create or replace function public.admin_storage()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'database', pg_size_pretty(pg_database_size(current_database())),
    'raw_events', (select count(*) from public.play_events),
    'raw_size', pg_size_pretty(pg_total_relation_size('public.play_events')),
    'oldest_raw', (select (min(created_at) at time zone 'Asia/Kolkata')::date from public.play_events),
    'summary_days', (select count(*) from public.stats_daily),
    'players', (select count(*) from public.stats_players),
    'summary_size', pg_size_pretty(pg_total_relation_size('public.stats_player_days') + pg_total_relation_size('public.stats_players')
      + pg_total_relation_size('public.stats_daily') + pg_total_relation_size('public.stats_puzzle_day') + pg_total_relation_size('public.stats_puzzle_players')),
    'keep_days', coalesce((select (value #>> '{}')::int from public.site_settings where key = 'stats_keep_days'), 30),
    'last_cleanup', (select value #>> '{}' from public.site_settings where key = 'stats_last_cleanup')
  );
end $$;
grant execute on function public.admin_storage() to authenticated;

-- ---------------------------------------------------------------- Stats functions read the summaries
create or replace function public.admin_simple_stats(p_from date, p_to date, p_cutoff time default null)
returns table (day date, players bigint, new_players bigint, returning_players bigint, solvers bigint, shares bigint, via_links bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_cutoff is null then
    return query
    select x.d, coalesce(s.players, 0)::bigint, coalesce(s.new_players, 0)::bigint, coalesce(s.returning_players, 0)::bigint,
      coalesce(s.solvers, 0)::bigint, coalesce(s.shares, 0)::bigint, coalesce(s.via_links, 0)::bigint
    from (select generate_series(p_from, p_to, interval '1 day')::date as d) x
    left join public.stats_daily s on s.d = x.d
    order by x.d;
    return;
  end if;
  -- "up to this time of day" (yesterday until now): from the raw events, which are kept for recent days
  return query
  with ev as (
    select e.player_id, e.event, (e.created_at at time zone 'Asia/Kolkata') as ts
    from public.play_events e
    where e.created_at >= (p_from::timestamp at time zone 'Asia/Kolkata')
      and e.created_at < ((p_to + 1)::timestamp at time zone 'Asia/Kolkata')
      and e.event in ('opened', 'completed', 'shared', 'arrived')
  ),
  ev2 as (select ev.player_id, ev.event, ev.ts::date as d from ev where ev.ts::time <= p_cutoff),
  opened as (select distinct a.d, a.player_id from ev2 a where a.event = 'opened'),
  o as (
    select op.d, count(*) as players,
      count(*) filter (where coalesce(sp.first_day, op.d) = op.d) as new_p,
      count(*) filter (where sp.first_day < op.d) as ret
    from opened op left join public.stats_players sp on sp.player_id = op.player_id
    group by op.d
  ),
  other as (
    select a.d,
      count(distinct a.player_id) filter (where a.event = 'completed') as solvers,
      count(*) filter (where a.event = 'shared') as shares,
      count(distinct a.player_id) filter (where a.event = 'arrived') as via
    from ev2 a group by a.d
  ),
  days as (select generate_series(p_from, p_to, interval '1 day')::date as d)
  select x.d, coalesce(o.players, 0)::bigint, coalesce(o.new_p, 0)::bigint, coalesce(o.ret, 0)::bigint,
    coalesce(t.solvers, 0)::bigint, coalesce(t.shares, 0)::bigint, coalesce(t.via, 0)::bigint
  from days x left join o on o.d = x.d left join other t on t.d = x.d
  order by x.d;
end $$;

create or replace function public.admin_retention(p_from date, p_to date)
returns table (day date, active bigint, new_players bigint, returning_players bigint, back_next_day bigint, back_within_7 bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
  with who as (select distinct pd.player_id from public.stats_player_days pd where pd.d between p_from and p_to),
  seq as (
    select pd.player_id, pd.d,
      lead(pd.d) over (partition by pd.player_id order by pd.d) as next_day
    from public.stats_player_days pd join who using (player_id)
    where pd.d <= p_to + 7
  )
  select s.d,
    count(*),
    count(*) filter (where sp.first_day = s.d),
    count(*) filter (where sp.first_day < s.d),
    count(*) filter (where s.next_day = s.d + 1),
    count(*) filter (where s.next_day between s.d + 1 and s.d + 7)
  from seq s join public.stats_players sp using (player_id)
  where s.d between p_from and p_to
  group by s.d
  order by s.d;
end $$;

create or replace function public.admin_retention_summary(p_from date, p_to date)
returns table (players bigint, new_players bigint, came_back bigint, regulars bigint, avg_days numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
  with per as (
    select pd.player_id, count(*) as days
    from public.stats_player_days pd where pd.d between p_from and p_to group by pd.player_id
  )
  select count(*),
    count(*) filter (where sp.first_day between p_from and p_to),
    count(*) filter (where p.days >= 2),
    count(*) filter (where p.days >= 4),
    round(coalesce(avg(p.days), 0)::numeric, 2)
  from per p join public.stats_players sp using (player_id);
end $$;

create or replace function public.admin_puzzle_stats(p_from date default null, p_to date default null)
returns table (
  puzzle_id uuid, number int, name_mr text, type_name text, live_date date,
  opens bigint, players bigint, started bigint, completed bigint,
  median_solve_ms numeric, avg_solve_ms numeric, total_play_ms bigint,
  shares bigint, share_whatsapp bigint, share_facebook bigint, share_instagram bigint,
  share_copy bigint, share_native bigint, arrivals bigint, suggested bigint
)
language plpgsql stable security definer set search_path = public as $$
declare f date := coalesce(p_from, '2000-01-01'); t date := coalesce(p_to, '2999-12-31');
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
  with dd as (
    select s.puzzle_id, sum(s.opens) opens, sum(s.play_ms) play_ms, sum(s.shares) shares,
      sum(s.share_whatsapp) wa, sum(s.share_facebook) fb, sum(s.share_instagram) ig,
      sum(s.share_copy) cp, sum(s.share_native) nt, sum(s.suggested) sg
    from public.stats_puzzle_day s where s.d between f and t group by s.puzzle_id
  ),
  pp as (
    select s.puzzle_id,
      count(*) filter (where s.opened_day between f and t) players,
      count(*) filter (where s.started_day between f and t or s.completed_day between f and t) started,
      count(*) filter (where s.completed_day between f and t) completed,
      (percentile_cont(0.5) within group (order by s.solve_ms) filter (where s.completed_day between f and t and s.solve_ms is not null))::numeric med,
      (avg(s.solve_ms) filter (where s.completed_day between f and t and s.solve_ms is not null))::numeric av,
      count(*) filter (where s.arrived_day between f and t) arrivals
    from public.stats_puzzle_players s group by s.puzzle_id
  )
  select p.id, p.number, p.name_mr, ty.name_mr, p.live_date,
    coalesce(dd.opens, 0)::bigint, coalesce(pp.players, 0)::bigint, coalesce(pp.started, 0)::bigint, coalesce(pp.completed, 0)::bigint,
    pp.med, pp.av, coalesce(dd.play_ms, 0)::bigint,
    coalesce(dd.shares, 0)::bigint, coalesce(dd.wa, 0)::bigint, coalesce(dd.fb, 0)::bigint, coalesce(dd.ig, 0)::bigint,
    coalesce(dd.cp, 0)::bigint, coalesce(dd.nt, 0)::bigint, coalesce(pp.arrivals, 0)::bigint, coalesce(dd.sg, 0)::bigint
  from public.puzzles p
  join public.puzzle_types ty on ty.id = p.type_id
  left join dd on dd.puzzle_id = p.id
  left join pp on pp.puzzle_id = p.id
  order by (p.status = 'live' and p.live_date is not null) desc, p.live_date desc nulls last, p.number desc;
end $$;

-- Notifications page: taps come from the saved count once the raw events are gone
create or replace function public.admin_push_summary()
returns jsonb language plpgsql stable security definer set search_path = public as $$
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
            where e.event = 'arrived' and e.ref = 'pn' and (e.created_at at time zone 'Asia/Kolkata')::date = l.day)) as taps
        from public.push_log l order by l.created_at desc limit 30
      ) x), '[]'::jsonb)
  );
end $$;

-- ---------------------------------------------------------------- fill the summaries now, and start the nightly timer
select public.stats_rollup();

do $$ begin
  begin
    execute 'select cron.unschedule(jobid) from cron.job where jobname = ''ck-stats-nightly''';
    -- 19:40 UTC = 1:10 am India time
    execute 'select cron.schedule(''ck-stats-nightly'', ''40 19 * * *'', ''select public.stats_rollup()'')';
  exception when others then raise notice 'nightly stats timer not set: %', sqlerrm;
  end;
end $$;
