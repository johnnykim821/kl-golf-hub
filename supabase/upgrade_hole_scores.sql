-- Live scorecards. Apply after upgrade_manual_booking.sql and upgrade_saturday_skip.sql.
begin;
create table if not exists public.kl_hole_scores (
  day date not null,
  slot jsonb not null,
  player text not null,
  strokes int[] not null default array_fill(null::int, array[18]),
  revision bigint not null default 0,
  submitted int[],
  round_id text,
  primary key (day,slot,player),
  check (cardinality(strokes)=18)
);
alter table public.kl_hole_scores enable row level security;
revoke all on public.kl_hole_scores from public, anon, authenticated;

-- The site uses its own session tokens. No live data goes into kl_get_state.
create or replace function public.kl_hole_scores_rpc(
  p_token text, p_day date, p_slot jsonb, p_action text default 'list', p_data jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  me text;
  b public.kl_weekly_bookings%rowtype;
  h public.kl_hole_scores%rowtype;
  layout text;
  change jsonb;
  i int;
  par int;
  val int;
  prior int;
  result jsonb;
  f int := 0;
  a int := 0;
  pars int := 0;
  birds int := 0;
  eagles int := 0;
  aces int := 0;
  t timestamp := clock_timestamp() at time zone 'Asia/Kuala_Lumpur';
  d text := to_char(p_day,'YYYY-MM-DD');
  rid text := nullif(p_data->>'id','');
begin
  select u.squad_member_id into me from public.kl_sessions s join public.kl_users u on s.user_id=u.id
    where s.token=nullif(p_token,'');
  if not found then raise exception '请先登录'; end if;
  if p_action='list' then
    return coalesce((select jsonb_agg(jsonb_build_object(
      'player',player,'strokes',strokes,'revision',revision,'submitted',submitted,'roundId',round_id))
      from public.kl_hole_scores where day=p_day and slot=p_slot),'[]'::jsonb);
  end if;
  if me is null or p_action is null or p_action not in ('patch','submit') then
    raise exception '仅限本人记分';
  end if;
  select * into b from public.kl_weekly_bookings where play_date=d for share;
  if not found or p_slot is distinct from jsonb_build_array(b.course_name,b.tee_time,b.tee_box)
    or exists(select from public.kl_skipped_saturdays where day=p_day)
    or (extract(isodow from p_day)<>6 and not exists (
      select from public.kl_extra_rounds where day=p_day and status<>'cancelled'
        and (status in ('manual','booked') or b.tee_time<>'')))
    then raise exception '球局已变更，请刷新'; end if;
  if t < p_day + (case when btrim(b.tee_time) ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$'
      then b.tee_time::time else time '15:00' end) then raise exception '还没到开球时间'; end if;
  if not coalesce(
    (b.edit_status='synced' and (b.selected_partners ? me or (me='jmh' and not b.manual_only)))
    or ((b.edit_status<>'synced' or b.selected_partners='[]') and
      (b.signups->me->>'status'='in' or (me='jmh' and not b.manual_only and coalesce(b.signups->me->>'status','')<>'out'))),
    false) then raise exception '仅限本场球友记分'; end if;
  layout := case lower(btrim(b.course_name))
    when 'bukit jalil' then '445344435454344354'
    when 'bukit jalil golf & country resort' then '445344435454344354'
    when 'kuala lumpur golf & country club (west)' then '445354434534443445'
    when 'the mines resort & golf club' then '453443454434544344'
    else null end;
  if layout is null then raise exception '该球场请使用快速录入'; end if;
  insert into public.kl_hole_scores(day,slot,player) values (p_day,p_slot,me) on conflict do nothing;
  select * into strict h from public.kl_hole_scores where day=p_day and slot=p_slot and player=me for update;
  if p_action='patch' then
    if jsonb_typeof(p_data) is distinct from 'array' or jsonb_array_length(p_data) not between 1 and 18
      then raise exception '无效记分'; end if;
    for change in select * from jsonb_array_elements(p_data) loop
      i := (change->>'index')::int + 1;
      if i is null or i not between 1 and 18 or not (change ?& array['before','value'])
        then raise exception '无效洞号'; end if;
      par := substr(layout,i,1)::int;
      val := (change->>'value')::int;
      prior := (change->>'before')::int;
      if val is not null and val not between par-2 and par*2 then raise exception '超出该洞杆数范围'; end if;
      if h.strokes[i] is distinct from prior and h.strokes[i] is distinct from val then
        raise exception 'HOLE_CONFLICT';
      end if;
      h.strokes[i] := val;
    end loop;
    update public.kl_hole_scores set strokes=h.strokes, revision=revision+1
      where day=p_day and slot=p_slot and player=me;
    return public.kl_hole_scores_rpc(p_token,p_day,p_slot);
  end if;

  -- Lock, validate and publish the complete snapshot together with the official round.
  if to_jsonb(h.strokes) is distinct from p_data->'strokes' or array_position(h.strokes,null) is not null
    then raise exception '逐洞成绩有更新，请核对后提交'; end if;
  if (h.round_id is not null and h.round_id is distinct from rid and
       exists(select from public.kl_rounds where id=h.round_id))
    or (rid is not null and not exists(select from public.kl_rounds where id=rid and player_id=me
       and date=d and lower(btrim(course))=lower(btrim(b.course_name)))) then
    raise exception '本场已交卡或成绩已变更，请刷新';
  end if;
  for i in 1..18 loop
    val := h.strokes[i];
    par := substr(layout,i,1)::int;
    if i<=9 then f:=f+val; else a:=a+val; end if;
    if val=1 then aces:=aces+1;
    elsif val=par-2 then eagles:=eagles+1;
    elsif val=par-1 then birds:=birds+1;
    elsif val=par then pars:=pars+1; end if;
  end loop;
  if f is distinct from (p_data->>'front9')::int or a is distinct from (p_data->>'back9')::int
    then raise exception '小计已变更，请核对'; end if;
  result := public.kl_upsert_round(p_token,coalesce(rid,''),d,b.course_name,f,a,pars,birds,
    coalesce((p_data->>'putts')::int,34),concat_ws(' · ',
      case when eagles>0 then '老鹰×'||eagles end,case when aces>0 then '一杆进洞×'||aces end,
      nullif(p_data->>'note','')),me);
  update public.kl_hole_scores set submitted=h.strokes,round_id=result->>'id',revision=revision+1
    where day=p_day and slot=p_slot and player=me;
  return result;
end $$;
revoke all on function public.kl_hole_scores_rpc(text,date,jsonb,text,jsonb) from public;
grant execute on function public.kl_hole_scores_rpc(text,date,jsonb,text,jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
