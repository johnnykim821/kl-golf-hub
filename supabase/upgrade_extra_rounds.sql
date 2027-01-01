-- Additive migration. The site can schedule dates, never supply code, credentials or URLs.
begin;
create table if not exists public.kl_extra_rounds (
  day date primary key check (extract(isodow from day) <> 6),
  id uuid not null unique default gen_random_uuid(),
  title text not null check (length(title) between 1 and 24),
  status text not null check (status in
    ('manual','pending','scheduled','running','booked','failed','uncertain','cancelled')),
  opens timestamp not null,
  stops timestamp not null,
  updated timestamptz not null default now()
);
create table if not exists public.kl_extra_heartbeat (
  singleton boolean primary key default true check(singleton),
  seen timestamptz not null
);
alter table public.kl_extra_rounds enable row level security;
alter table public.kl_extra_heartbeat enable row level security;
revoke all on public.kl_extra_rounds, public.kl_extra_heartbeat from public, anon, authenticated;

create or replace function public.kl_extra_games(
  p_action text default 'list', p_token text default '', p_day date default null,
  p_title text default '', p_auto boolean default false, p_late boolean default false,
  p_id uuid default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  t timestamp := clock_timestamp() at time zone 'Asia/Kuala_Lumpur';
  opening timestamp := (p_day - 3)::timestamp;
  label text := coalesce(nullif(btrim(p_title),''),case when p_day=date '2027-01-01' then '新赛季揭幕战' else '临时球局' end);
  cancelled_day date;
begin
  if p_action is distinct from 'list' and not exists (
    select 1 from public.kl_sessions s join public.kl_users u on u.id=s.user_id
    where s.token=nullif(p_token,'') and u.squad_member_id='jmh'
  ) then raise exception '仅队长可管理临时球局'; end if;
  if p_action='create' then
    if p_day is null or not isfinite(p_day) or p_day<t::date or extract(isodow from p_day)=6 then
      raise exception '请选今天或之后的非周六日期'; end if;
    if length(label)>24 then raise exception '球局名称不能超过24字'; end if;
    if p_auto and t>=p_day+time '12:00' then raise exception '当天早场已结束'; end if;
    if p_auto and t>=opening and p_late is not true then raise exception '已到开抢时间，请重新确认立即抢位'; end if;
    if exists(select 1 from public.kl_weekly_bookings where play_date=to_char(p_day,'YYYY-MM-DD')
        and (booking_id<>'' or tee_time<>'' or edit_status in ('running','pending','synced'))) then
      raise exception '当天已有订单或待处理阵容，不能重复加场'; end if;
    insert into public.kl_extra_rounds(day,title,status,opens,stops)
      values(p_day,label,case when p_auto then 'pending' else 'manual' end,opening,
        least(p_day+time '12:00',greatest(opening,t)+interval '23 hours 58 minutes'))
    on conflict(day) do update set id=excluded.id,title=excluded.title,status=excluded.status,
      opens=excluded.opens,stops=excluded.stops,updated=now()
      where kl_extra_rounds.status='cancelled';
    if not found then raise exception '这一天已有球局'; end if;
  elsif p_action='cancel' then
    update public.kl_extra_rounds g set status='cancelled',updated=now()
      where g.id=p_id and status in ('manual','pending','scheduled','failed')
      and not exists (
        select 1 from public.kl_weekly_bookings b
        where b.play_date=to_char(g.day,'YYYY-MM-DD')
          and (
            b.booking_id<>''
            or (not (g.status='manual' and coalesce(b.manual_only,false))
                and (b.tee_time<>'' or b.edit_status in ('pending','running','synced')))
          )
      )
      returning g.day into cancelled_day;
    if not found then raise exception '球局已变更、开始抢位或已有订单及阵容，请刷新核对'; end if;
    update public.kl_weekly_bookings
      set course_name='Bukit Jalil',
          tee_time='',
          tee_box='',
          session_name='Morning',
          pax=3,
          manual_only=false,
          selected_partners='[]'::jsonb,
          synced_players='[]'::jsonb,
          edit_status='idle',
          edit_requested_at=null,
          edit_completed_at=null,
          edit_message='',
          updated_at=now()
      where play_date=to_char(cancelled_day,'YYYY-MM-DD')
        and booking_id=''
        and coalesce(manual_only,false);
  elsif p_action is distinct from 'list' then raise exception '无效操作'; end if;
  return jsonb_build_object(
    'online',exists(select from public.kl_extra_heartbeat where seen>now()-interval '95 seconds'),
    'rounds',coalesce((select jsonb_agg(jsonb_build_object(
      'date',g.day,'id',g.id,'title',g.title,'status',case
        when g.status<>'manual' and coalesce(b.tee_time,'')<>'' then 'booked'
        when g.status in ('pending','scheduled') and g.stops<=t then 'failed'
        when g.status='running' and g.stops<=t then 'uncertain' else g.status end,
      'teeTime',b.tee_time,'teeBox',b.tee_box
    ) order by g.day) from public.kl_extra_rounds g left join public.kl_weekly_bookings b
      on b.play_date=to_char(g.day,'YYYY-MM-DD')
      where g.status<>'cancelled' and t < g.day+1+time '23:59'), '[]'::jsonb));
end $$;

create or replace function public.kl_extra_worker(
  p_bot_secret text, p_action text, p_id uuid default null, p_time text default '', p_box text default ''
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  t timestamp := clock_timestamp() at time zone 'Asia/Kuala_Lumpur';
  g public.kl_extra_rounds%rowtype;
begin
  if not exists(select from public.kl_bot_config where key='booking_worker_secret'
      and secret_value=nullif(p_bot_secret,'')) then raise exception '无权限'; end if;
  if p_action='poll' then
    insert into public.kl_extra_heartbeat(seen) values(now())
      on conflict(singleton) do update set seen=now();
    update public.kl_extra_rounds set status='failed',updated=now()
      where status in ('pending','scheduled') and stops<=t;
    return coalesce((select jsonb_agg(jsonb_build_object('id',id,'date',day,'status',status,
      'stop',stops) order by day) from public.kl_extra_rounds where
      status in ('pending','scheduled') or (status='running' and day>=t::date-1)),'[]'::jsonb);
  end if;
  select * into g from public.kl_extra_rounds where id=p_id for update;
  if not found then return 'false'::jsonb; end if;
  if p_action='ack' and g.status='pending' and t<g.stops then
    update public.kl_extra_rounds set status='scheduled',updated=now() where id=p_id;
  elsif p_action in ('prepare','claim') and g.status in ('pending','scheduled')
        and t>=g.opens-(case when p_action='prepare' then interval '2 minutes' else interval '0' end)
        and t<g.stops then
    if exists(select from public.kl_weekly_bookings where play_date=to_char(g.day,'YYYY-MM-DD')
        and (booking_id<>'' or tee_time<>'' or edit_status in ('running','synced'))) then
      update public.kl_extra_rounds set status='uncertain',updated=now() where id=p_id;
      return 'false'::jsonb;
    end if;
    if p_action='claim' then
      update public.kl_extra_rounds set status='running',updated=now() where id=p_id;
    end if;
    return jsonb_build_object('date',g.day,'stop',g.stops);
  elsif (p_action in ('booked','failed','uncertain') and g.status='running')
        or (p_action='booked' and g.status in ('failed','uncertain')) then
    if p_action='booked' then
      if p_time is null or p_time!~'^(0[0-9]|1[01]):[0-5][0-9]$' or p_box is null or p_box not in ('1','10')
        then raise exception '无效开球信息'; end if;
      insert into public.kl_weekly_bookings(play_date,tee_time,tee_box,pax)
        values(to_char(g.day,'YYYY-MM-DD'),p_time,p_box,3)
      on conflict(play_date) do update set tee_time=excluded.tee_time,tee_box=excluded.tee_box,updated_at=now()
        where kl_weekly_bookings.booking_id='' and kl_weekly_bookings.tee_time in ('',excluded.tee_time);
      if not found then p_action:='uncertain'; end if;
    end if;
    update public.kl_extra_rounds set status=p_action,updated=now() where id=p_id;
  else return 'false'::jsonb;
  end if;
  return 'true'::jsonb;
end $$;
revoke all on function public.kl_extra_games(text,text,date,text,boolean,boolean,uuid),
  public.kl_extra_worker(text,text,uuid,text,text) from public;
grant execute on function public.kl_extra_games(text,text,date,text,boolean,boolean,uuid),
  public.kl_extra_worker(text,text,uuid,text,text) to anon,authenticated;
update public.kl_extra_rounds g set status='booked',updated=now()
  from public.kl_weekly_bookings b
  where b.play_date=to_char(g.day,'YYYY-MM-DD') and b.tee_time<>''
    and g.status in ('failed','uncertain');
notify pgrst,'reload schema';
commit;
