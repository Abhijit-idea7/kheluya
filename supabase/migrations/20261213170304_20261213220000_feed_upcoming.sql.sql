create table if not exists public.feed_keys (
  name text primary key,
  key text not null,
  created_at timestamptz not null default now()
);
alter table public.feed_keys enable row level security;
revoke all on public.feed_keys from anon, authenticated;
insert into public.feed_keys (name, key)
values ('post_manager', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (name) do nothing;
create or replace function public.upcoming_puzzles(p_key text)
returns table (
  number int,
  live_date date,
  name_mr text,
  name_en text,
  about_mr text,
  about_en text,
  difficulty text,
  time_mr text,
  time_en text,
  type_mr text,
  type_en text,
  type_about_mr text,
  type_about_en text
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if p_key is null or length(p_key) < 32
     or not exists (select 1 from public.feed_keys k where k.key = p_key) then
    raise exception 'wrong feed key';
  end if;
  return query
    select p.number, p.live_date, p.name_mr, p.name_en, p.about_mr, p.about_en,
           p.difficulty, p.time_mr, p.time_en,
           t.name_mr, t.name_en, t.about_mr, t.about_en
    from public.puzzles p
    join public.puzzle_types t on t.id = p.type_id
    where p.status = 'live'
      and p.live_date >= public.ist_today()
      and p.live_date <= public.ist_today() + 21
    order by p.live_date, p.number;
end;
$$;
revoke all on function public.upcoming_puzzles(text) from public;
grant execute on function public.upcoming_puzzles(text) to anon, authenticated;
