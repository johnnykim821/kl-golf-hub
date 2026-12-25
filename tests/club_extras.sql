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
