-- Independent entry point & cancel support for external-course extra rounds.
-- Allows reusing a date whose previous extra round was cancelled (even with idle RSVP rows),
-- and allows captain to cancel website-only external rounds cleanly without touching club orders.
begin;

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
    -- Clean up website-only external registration so the same date can be re-created cleanly.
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

create or replace function public.kl_create_external_round(
  p_token text, p_day date, p_title text, p_course text,
  p_time text, p_tee text, p_players jsonb
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  d text := to_char(p_day,'YYYY-MM-DD');
begin
  if p_course is null or p_course not in (
    'The Mines Resort & Golf Club','Kuala Lumpur Golf & Country Club (West)',
    'Kinrara Golf Club','Kelab Golf Negara Subang (KGNS)','Palm Garden Golf Club',
    'Royal Selangor Golf Club (RSGC)','Glenmarie Golf & Country Club',
    'Saujana Golf & Country Club','Sungai Long Golf & Country Club',
    'Tropicana Golf & Country Resort','Kelab Golf Seri Selangor','Kota Permai Golf & Country Club'
  ) then raise exception '请选择有效的外部球场'; end if;
  if p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or p_tee is null or p_tee not in ('1','10') then raise exception '请核对开球时间和发球台'; end if;
  if jsonb_typeof(p_players) is distinct from 'array' or jsonb_array_length(p_players) not between 1 and 4
    or exists(select from jsonb_array_elements_text(p_players) a(id)
      where id is null or id not in ('adx','jhm','jmh','csl','clt','lmz','lj'))
    then raise exception '请选择 1 至 4 位球友'; end if;

  -- The existing RPC checks the captain, date, Saturday guard and active duplicate rounds.
  perform public.kl_extra_games('create',p_token,p_day,p_title,false,false);
  -- Allow reusing an idle/cancelled booking row (e.g. leftover RSVP only), while still
  -- refusing to overwrite any active order, tee time, or pending/running/synced roster.
  insert into public.kl_weekly_bookings(play_date,manual_only) values (d,true)
    on conflict (play_date) do update
      set manual_only=true,
          updated_at=now()
      where kl_weekly_bookings.booking_id=''
        and kl_weekly_bookings.tee_time=''
        and kl_weekly_bookings.edit_status not in ('running','pending','synced');
  if not found then raise exception '当天已有球局资料，不能覆盖'; end if;
  perform public.kl_admin_update_booking_meta(p_token,d,'',p_time,p_tee,
    case when p_time<'12:00' then 'Morning' else 'Afternoon' end,p_course,false,true);
  perform public.kl_admin_submit_booking_edit(p_token,d,p_players,null,false,true);
  if not exists(select from public.kl_weekly_bookings b join public.kl_extra_rounds g on g.day=p_day
    where b.play_date=d and b.manual_only and b.edit_status='synced' and b.booking_id=''
      and b.selected_partners=p_players and b.course_name=p_course and b.tee_time=p_time
      and b.tee_box=p_tee and g.status='manual') then raise exception '外场资料未能核对，操作已撤回'; end if;
  return public.kl_extra_games();
end $$;

revoke all on function public.kl_extra_games(text,text,date,text,boolean,boolean,uuid),
  public.kl_create_external_round(text,date,text,text,text,text,jsonb) from public;
grant execute on function public.kl_extra_games(text,text,date,text,boolean,boolean,uuid),
  public.kl_create_external_round(text,date,text,text,text,text,jsonb) to anon,authenticated;
notify pgrst,'reload schema';
commit;
