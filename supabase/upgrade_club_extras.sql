-- Shared weekly game and just-for-fun predictions. No writes to bookings or scorecards.
begin;
create table if not exists public.kl_weekly_game (
  week date not null, player uuid references public.kl_users(id) on delete cascade,
  course text not null, holes int not null check (holes in (9,18)),
  total int not null check (total between holes and 200),
  primary key (week,player,course,holes)
);
create table if not exists public.kl_fun_picks (
  day date not null, player uuid references public.kl_users(id) on delete cascade,
  pick text not null, total int not null check (total between 50 and 190),
  cutoff timestamp not null, primary key(day,player)
);
alter table public.kl_weekly_game enable row level security;
alter table public.kl_fun_picks enable row level security;
revoke all on public.kl_weekly_game, public.kl_fun_picks from public, anon, authenticated;

create or replace function public.kl_club_hub(
  p_token text default '', p_day date default null, p_pick text default null,
  p_course text default null, p_holes int default null, p_score int default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  actor uuid;
  local_now timestamp := clock_timestamp() at time zone 'Asia/Kuala_Lumpur';
  monday date := date_trunc('week',local_now)::date;
  closing timestamp;
  lineup jsonb;
  tee text;
begin
  select user_id into actor from public.kl_sessions where token = nullif(p_token,'');
  if actor is null and (p_day is not null or p_course is not null or p_score is not null) then
    raise exception '请先登录后再参加。';
  end if;
  if p_day is not null then
    if p_day <> monday+5 or p_pick is null or p_course is not null then
      raise exception '请选择本周六的比赛。';
    end if;
    if p_day = date '2026-12-26' then
      lineup := '["adx","jhm","jmh","clt","csl","lmz"]'::jsonb;
      closing := p_day + time '07:33';
    else
      select selected_partners, tee_time into lineup, tee from public.kl_weekly_bookings
        where play_date=to_char(p_day,'YYYY-MM-DD') and edit_status='synced';
      if lineup is null or jsonb_array_length(lineup)=0 then
        raise exception '等待本周阵容确认。';
      end if;
      lineup := lineup || '["jmh"]'::jsonb;
      closing := p_day + case when tee ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$' then tee::time else time '00:00' end;
    end if;
    if not (lineup ? p_pick) or local_now >= closing then
      raise exception '预测已截止或选手不在本场名单中。';
    end if;
    insert into public.kl_fun_picks values(p_day,actor,p_pick,p_score,closing)
      on conflict(day,player) do update set pick=excluded.pick,total=excluded.total,cutoff=excluded.cutoff;
  elsif p_course is not null then
    if p_course not in ('bukit-jalil','klgcc','the-mines') then raise exception '无效球场'; end if;
    insert into public.kl_weekly_game values(monday,actor,p_course,p_holes,p_score)
      on conflict(week,player,course,holes) do update set total=least(kl_weekly_game.total,excluded.total);
  end if;
  return jsonb_build_object(
    'week',monday,'now',local_now,
    'games',coalesce((select jsonb_agg(jsonb_build_object(
      'week',g.week,'course',g.course,'holes',g.holes,'total',g.total,
      'name',coalesce(upper(u.squad_member_id),'@'||u.username),'me',coalesce(g.player=actor,false)))
      from public.kl_weekly_game g join public.kl_users u on g.player=u.id where g.week>=monday-77),'[]'::jsonb),
    'picks',coalesce((select jsonb_agg(jsonb_build_object(
      'day',p.day,'pick',p.pick,'total',p.total,
      'name',coalesce(upper(u.squad_member_id),'@'||u.username),'me',coalesce(p.player=actor,false)))
      from public.kl_fun_picks p join public.kl_users u on p.player=u.id
      where p.day>=monday-77 and (p.player=actor or local_now>=p.cutoff)),'[]'::jsonb)
  );
end;
$$;
revoke all on function public.kl_club_hub(text,date,text,text,int,int) from public;
grant execute on function public.kl_club_hub(text,date,text,text,int,int) to anon,authenticated;
notify pgrst, 'reload schema';
commit;
