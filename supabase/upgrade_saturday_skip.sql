-- Additive migration: allow admin (jmh) to skip or resume specific Saturday rounds.
-- Only pauses future auto-booking and withdraws pending roster edits; never cancels club bookings.
begin;

create table if not exists public.kl_skipped_saturdays (
  day date primary key check (extract(isodow from day) = 6),
  created_at timestamptz not null default now()
);

alter table public.kl_skipped_saturdays enable row level security;
revoke all on public.kl_skipped_saturdays from public, anon, authenticated;

create or replace function public.kl_saturday_skips(
  p_action text default 'list',
  p_token text default '',
  p_day date default null
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  today_myt date := (clock_timestamp() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  if p_action is distinct from 'list' and not exists (
    select 1
    from public.kl_sessions s
    join public.kl_users u on u.id = s.user_id
    where s.token = nullif(p_token, '') and u.squad_member_id = 'jmh'
  ) then
    raise exception '仅队长可管理周六休战';
  end if;

  if p_action = 'skip' then
    if p_day is null or not isfinite(p_day) or extract(isodow from p_day) <> 6 then
      raise exception '请选择有效的周六日期';
    end if;
    if p_day < today_myt - 1 then
      raise exception '不能修改已过去的周六';
    end if;
    insert into public.kl_skipped_saturdays(day)
      values (p_day)
    on conflict (day) do nothing;

    -- Withdraw pending roster edit for this Saturday; never delete bookings or scores.
    update public.kl_weekly_bookings
      set edit_status = 'idle',
          edit_message = '',
          updated_at = now()
    where play_date = to_char(p_day, 'YYYY-MM-DD')
      and edit_status = 'pending';
  elsif p_action = 'resume' then
    if p_day is null or not isfinite(p_day) or extract(isodow from p_day) <> 6 then
      raise exception '请选择有效的周六日期';
    end if;
    delete from public.kl_skipped_saturdays where day = p_day;
  elsif p_action is distinct from 'list' then
    raise exception '无效操作';
  end if;

  return coalesce(
    (
      select jsonb_agg(to_char(day, 'YYYY-MM-DD') order by day)
      from public.kl_skipped_saturdays
      where day >= today_myt - 1
    ),
    '[]'::jsonb
  );
end $$;

revoke all on function public.kl_saturday_skips(text, text, date) from public;
grant execute on function public.kl_saturday_skips(text, text, date) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
