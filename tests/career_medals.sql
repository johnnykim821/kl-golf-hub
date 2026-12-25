-- Disposable test database only.
begin;
insert into public.kl_users(username,username_lower,password_hash,squad_member_id)
 values('A','a','invalid','adx'),('B','b','invalid','lj'),('C','c','invalid',null);
insert into public.kl_sessions(token,user_id) select username,id from public.kl_users;
set local role anon;
do $check$
declare j jsonb;
begin
  if has_table_privilege('anon','public.kl_career_medals','select') or
     has_table_privilege('authenticated','public.kl_career_medals','update') then
    raise exception 'direct access';
  end if;
  if public.kl_medal_book()#>>'{members,adx,initialPb}' is distinct from '79' then raise exception 'PB baseline'; end if;
  begin perform public.kl_medal_book('',3,1); raise exception 'guest';
  exception when raise_exception then if sqlerrm='guest' then raise; end if; end;
  begin perform public.kl_medal_book('C',3,1); raise exception 'unlinked';
  exception when raise_exception then if sqlerrm='unlinked' then raise; end if; end;
  begin perform public.kl_medal_book('A',19,2); raise exception 'range';
  exception when raise_exception then if sqlerrm='range' then raise; end if; end;
  begin perform public.kl_medal_book('A',1,null); raise exception 'partial';
  exception when raise_exception then if sqlerrm='partial' then raise; end if; end;
  j:=public.kl_medal_book('A',16,3);
  if j->>'me' is distinct from 'adx' or j#>>'{members,adx,claimedOn}' is null then raise exception 'owner'; end if;
  begin perform public.kl_medal_book('A',4,1); raise exception 'overwrite';
  exception when raise_exception then if sqlerrm='overwrite' then raise; end if; end;
  j:=public.kl_medal_book('B',0,0);
  if j#>>'{members,adx,pars}' is distinct from '16' or j#>>'{members,adx,birdies}' is distinct from '3'
     or j#>>'{members,lj,claimedOn}' is null then raise exception 'cross account'; end if;
end;
$check$;
rollback;
