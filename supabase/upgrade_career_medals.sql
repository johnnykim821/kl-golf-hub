-- Career medal baseline and one-time historical claims. No scorecard or PB writes.
begin;
create table if not exists public.kl_career_medals (
  member_id text primary key,
  initial_pb int not null check (initial_pb between 55 and 180),
  pars int not null default 0 check (pars between 0 and 18),
  birdies int not null default 0 check (birdies between 0 and 18),
  claimed_on date
);
alter table public.kl_career_medals enable row level security;
revoke all on public.kl_career_medals from public, anon, authenticated;

-- Keep the PB at rollout even when a later round changes the player's profile.
-- These defaults mirror squad.json. The cloud override takes precedence.
insert into public.kl_career_medals(member_id,initial_pb)
select m.id,coalesce(s.pb,m.pb)
from (values ('adx',81),('jhm',86),('jmh',94),('csl',96),('clt',99),('lmz',103),('lj',108)) m(id,pb)
left join public.kl_member_stats s on s.member_id=m.id
on conflict (member_id) do nothing;

create or replace function public.kl_medal_book(
  p_token text default '', p_pars int default null, p_birdies int default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  owner_id text;
begin
  select u.squad_member_id into owner_id from public.kl_sessions s
    join public.kl_users u on u.id=s.user_id where s.token=nullif(p_token,'');
  if p_pars is not null or p_birdies is not null then
    if owner_id is null then
      raise exception '请先用绑定球友档案的账号登录。';
    end if;
    -- Personal best counts can come from two different rounds.
    if p_pars is null or p_birdies is null or p_pars not between 0 and 18 or p_birdies not between 0 and 18 then
      raise exception '请选择两项单场最高数量。';
    end if;
    update public.kl_career_medals set pars=p_pars,birdies=p_birdies,
      claimed_on=(clock_timestamp() at time zone 'Asia/Kuala_Lumpur')::date
      where member_id=owner_id and claimed_on is null;
    if not found then raise exception '历史奖章已经确认，请刷新查看。'; end if;
  end if;
  return jsonb_build_object('me',owner_id,'members',(
    select jsonb_object_agg(member_id,jsonb_build_object(
      'initialPb',initial_pb,'pars',pars,'birdies',birdies,'claimedOn',claimed_on
    )) from public.kl_career_medals
  ));
end;
$$;
revoke all on function public.kl_medal_book(text,int,int) from public;
grant execute on function public.kl_medal_book(text,int,int) to anon,authenticated;
notify pgrst,'reload schema';
commit;
