-- Personal practice history. Run once in the project's Supabase SQL Editor.
begin;

create table if not exists public.kl_range_logs (
  id uuid primary key,
  user_id uuid not null references public.kl_users(id) on delete cascade,
  practice_date date not null,
  balls integer not null check (balls in (50, 100, 150, 200, 250, 300)),
  created_at timestamptz not null default now()
);
-- Idempotently widen existing check constraint to support multi-select totals (50..300 in steps of 50).
alter table public.kl_range_logs drop constraint if exists kl_range_logs_balls_check;
alter table public.kl_range_logs
  add constraint kl_range_logs_balls_check check (balls in (50, 100, 150, 200, 250, 300));

create index if not exists kl_range_by_user
  on public.kl_range_logs (user_id, practice_date desc, created_at desc);
alter table public.kl_range_logs enable row level security;
revoke all on public.kl_range_logs from public, anon, authenticated;

-- Empty input reads history. New taps use the server's MYT date. Only
-- confirmed legacy imports supply dates. UUIDs make retrying a batch safe.
create or replace function public.kl_my_range(
  p_token text, p_account uuid, p_entries jsonb default '[]'::jsonb
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  owner_id uuid;
  today_myt date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  item record;
begin
  select s.user_id into owner_id from public.kl_sessions s
    where s.token = nullif(p_token, '');
  if owner_id is null or owner_id is distinct from p_account then
    raise exception '请重新登录后再打卡';
  end if;
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) > 1000 then
    raise exception '练习记录格式或数量有误';
  end if;
  for item in select * from jsonb_to_recordset(p_entries)
    as r(id uuid, date date, balls integer) order by id
  loop
    if item.id is null or item.balls is null or item.balls not in (50, 100, 150, 200, 250, 300)
       or item.date > today_myt or item.date < date '2000-01-01' then
      raise exception '练习日期或球数有误';
    end if;
    insert into public.kl_range_logs (id, user_id, practice_date, balls)
      values (item.id, owner_id, coalesce(item.date, today_myt), item.balls)
      on conflict (id) do nothing;
    if not found and not exists (
      select 1 from public.kl_range_logs l where l.id = item.id and l.user_id = owner_id
        and l.balls = item.balls and (item.date is null or l.practice_date = item.date)
    ) then
      raise exception '记录已被使用，请刷新后核对';
    end if;
  end loop;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'date', l.practice_date, 'balls', l.balls)
      order by l.practice_date desc, l.created_at desc, l.id)
    from public.kl_range_logs l where l.user_id = owner_id
  ), '[]'::jsonb);
end $$;

create or replace function public.kl_delete_my_range(
  p_token text, p_account uuid, p_id uuid
) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  owner_id uuid;
begin
  select s.user_id into owner_id from public.kl_sessions s
    where s.token = nullif(p_token, '');
  if owner_id is null or owner_id is distinct from p_account then
    raise exception '请重新登录后再打卡';
  end if;
  if p_id is null then
    raise exception '练习记录编号有误';
  end if;
  delete from public.kl_range_logs l
    where l.id = p_id and l.user_id = owner_id;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'date', l.practice_date, 'balls', l.balls)
      order by l.practice_date desc, l.created_at desc, l.id)
    from public.kl_range_logs l where l.user_id = owner_id
  ), '[]'::jsonb);
end $$;

revoke all on function public.kl_my_range(text, uuid, jsonb) from public;
grant execute on function public.kl_my_range(text, uuid, jsonb) to anon, authenticated;
revoke all on function public.kl_delete_my_range(text, uuid, uuid) from public;
grant execute on function public.kl_delete_my_range(text, uuid, uuid) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
