-- Independent entry point. Only manual external rounds, never a booking job.
begin;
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

  -- The existing RPC checks the captain, date, Saturday guard and duplicate rounds.
  perform public.kl_extra_games('create',p_token,p_day,p_title,false,false);
  -- Reserve this date without replacing an existing order, roster or pending job.
  insert into public.kl_weekly_bookings(play_date,manual_only) values (d,true)
    on conflict (play_date) do nothing;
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
revoke all on function public.kl_create_external_round(text,date,text,text,text,text,jsonb) from public;
grant execute on function public.kl_create_external_round(text,date,text,text,text,text,jsonb) to anon,authenticated;
notify pgrst,'reload schema';
commit;
