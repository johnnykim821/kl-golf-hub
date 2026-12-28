-- Synthetic database only. The runner sets the clock to 2026-12-25 MYT.
begin;
insert into public.kl_users(username,username_lower,password_hash) values('Test','test','fixture');
insert into public.kl_sessions(token,user_id) select 'test',id from public.kl_users where username_lower='test';
set local role anon;
do $test$
declare j jsonb;
begin
  if has_table_privilege('anon','public.kl_fun_picks','select') or has_table_privilege('authenticated','public.kl_weekly_game','insert') then raise exception 'direct access'; end if;
  begin
    perform public.kl_club_hub('bad',p_course=>'klgcc',p_holes=>9,p_score=>36);
    raise exception 'bad session accepted';
  exception when raise_exception then if sqlerrm='bad session accepted' then raise; end if; end;
  perform public.kl_club_hub('test',p_course=>'klgcc',p_holes=>9,p_score=>40);
  perform public.kl_club_hub('test',p_course=>'klgcc',p_holes=>9,p_score=>34);
  j:=public.kl_club_hub('test',p_course=>'klgcc',p_holes=>9,p_score=>39);
  if j#>>'{games,0,total}' <> '34' or j#>>'{games,0,me}' <> 'true' then raise exception 'wrong score'; end if;
  j:=public.kl_club_hub('test',p_course=>'klgcc',p_holes=>18,p_score=>75);
  if jsonb_array_length(j->'games') <> 2 then raise exception 'combined flights'; end if;
  perform public.kl_club_hub('test','2026-12-26','adx',p_score=>88);
  j:=public.kl_club_hub('test','2026-12-26','lmz',p_score=>99);
  if jsonb_array_length(j->'picks') <> 1 or j#>>'{picks,0,pick}' <> 'lmz' then raise exception 'pick update'; end if;
  if public.kl_club_hub()->'picks' <> '[]'::jsonb then raise exception 'unsealed pick'; end if;
end;
$test$;
rollback;

-- Same clock. Different days must not share a roster, prediction or cutoff.
begin;
insert into public.kl_users(username,username_lower,password_hash) values('Test','test','fixture');
insert into public.kl_sessions(token,user_id) select 'test',id from public.kl_users where username_lower='test';
insert into public.kl_extra_rounds(day,title,status,opens,stops)
select d::date,'临时友谊赛',s,now(),now()+interval '1 day'
from (values ('2026-12-27','booked'),('2026-12-28','manual'),('2026-12-29','cancelled'),
             ('2026-12-30','failed'),('2026-12-31','uncertain'),('2027-01-01','scheduled')) r(d,s);
insert into public.kl_weekly_bookings(play_date,tee_time,edit_status,selected_partners)
select day::text,'07:42','synced','["adx"]'::jsonb from public.kl_extra_rounds;
insert into public.kl_weekly_bookings(play_date,tee_time,edit_status,selected_partners)
values ('2027-01-02','07:45','synced','["adx"]');
set local role anon;
do $test$
declare j jsonb; d date;
begin
  perform public.kl_club_hub('test','2026-12-27','adx',p_score=>88);
  perform public.kl_club_hub('test','2026-12-28','jmh',p_score=>92);
  j:=public.kl_club_hub('test','2026-12-27','adx',p_score=>89);
  if j->>'predictionVersion' is distinct from '2' or jsonb_array_length(j->'picks')<>2
     or not (j->'picks' @> '[{"day":"2026-12-27","total":89,"title":"临时友谊赛"}]') then
    raise exception 'wrong schedule or overwrote round';
  end if;
  if public.kl_club_hub()->'picks' <> '[]'::jsonb then raise exception 'revealed early'; end if;
  foreach d in array array['2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02']::date[] loop
    begin
      perform public.kl_club_hub('test',d,'adx',p_score=>81);
      raise exception 'accepted invalid day';
    exception when raise_exception then if sqlerrm not like '加场已取消%' then raise; end if; end;
  end loop;
  begin
    perform public.kl_club_hub('test','2026-12-27','lmz',p_score=>81);
    raise exception 'accepted outsider';
  exception when raise_exception then if sqlerrm not like '预测已截止%' then raise; end if; end;
  perform public.kl_club_hub('test','2026-12-26','adx',p_score=>90);
end $test$;
reset role;
insert into public.kl_skipped_saturdays(day) values ('2026-12-26');
update public.kl_extra_rounds set status='cancelled' where day='2026-12-28';
set local role anon;
do $test$
begin
  if jsonb_array_length(public.kl_club_hub('test')->'picks')<>1 then raise exception 'exposed cancelled picks'; end if;
  begin
    perform public.kl_club_hub('test','2026-12-26','adx',p_score=>91);
    raise exception 'accepted skipped game';
  exception when raise_exception then if sqlerrm not like '本周六休战%' then raise; end if; end;
end $test$;
rollback;
