-- Isolated database only. Install schema.sql, upgrade_booking.sql and upgrade_extra_rounds.sql first.
begin;
insert into kl_users(username,username_lower,password_hash,squad_member_id) values ('demo','demo','demo','jmh'),('user','user','demo','adx');
insert into kl_sessions(token,user_id) select username,id from kl_users;
do $$
declare
  sec text := (select secret_value from kl_bot_config where key='booking_worker_secret');
  d date := date_trunc('week',now() at time zone 'Asia/Kuala_Lumpur')::date+11;
  id1 uuid; id2 uuid;
  r jsonb;
begin
  begin perform kl_extra_games('create','user',d); raise exception 'unauthorized'; exception when others then if sqlerrm not like '仅队长%' then raise; end if; end;
  begin perform kl_extra_games('create','demo',d+1); raise exception 'Saturday'; exception when others then if sqlerrm not like '请选%' then raise; end if; end;
  begin perform kl_extra_worker('wrong','poll'); raise exception 'secret'; exception when others then if sqlerrm<>'无权限' then raise; end if; end;
  perform kl_extra_games('create','demo',d,'demo',true);
  id1 := (kl_extra_games()#>>'{rounds,0,id}')::uuid;
  assert id1 is not null;
  begin perform kl_extra_games('create','demo',d); raise exception 'duplicate'; exception when others then if sqlerrm not like '这一天%' then raise; end if; end;
  assert kl_extra_worker(sec,'claim',id1)='false';
  assert kl_extra_worker(sec,'ack',id1)='true';
  perform kl_extra_games('cancel','demo',p_id=>id1);
  assert kl_extra_worker(sec,'poll')='[]';
  perform kl_extra_games('create','demo',d,'',false);
  assert kl_extra_worker(sec,'poll')='[]';
  perform kl_extra_games('cancel','demo',p_id=>(kl_extra_games()#>>'{rounds,0,id}')::uuid);
  perform kl_extra_games('create','demo',d,'',true);
  id2 := (kl_extra_worker(sec,'poll')#>>'{0,id}')::uuid;
  assert id2<>id1;
  update kl_extra_rounds set opens=(now() at time zone 'Asia/Kuala_Lumpur')-interval '1 minute' where id=id2;
  assert kl_extra_worker(sec,'claim',id1)='false';
  assert kl_extra_worker(sec,'prepare',id2)->>'date'=d::text;
  assert kl_extra_worker(sec,'claim',id2)->>'date'=d::text;
  assert kl_extra_worker(sec,'claim',id2)='false';
  begin perform kl_extra_games('cancel','demo',p_id=>id2); raise exception 'cancel active'; exception when others then if sqlerrm not like '球局已%' then raise; end if; end;
  insert into kl_weekly_bookings(play_date,signups) values(d::text,'{"demo":true}'),((d+1)::text,'{"sat":true}');
  assert kl_extra_worker(sec,'booked',id2,'07:33','10')='true';
  r := kl_extra_games();
  assert r#>>'{rounds,0,teeTime}'='07:33' and r#>>'{rounds,0,status}'='booked';
  assert (select signups ? 'demo' and booking_id='' from kl_weekly_bookings where play_date=d::text);
  assert (select signups ? 'sat' and tee_time='' from kl_weekly_bookings where play_date=(d+1)::text);
  update kl_extra_rounds set status='failed' where id=id2;
  assert (kl_extra_games()#>>'{rounds,0,status}')='booked';
  assert kl_extra_worker(sec,'booked',id2,'07:33','10')='true';
  assert (select status from kl_extra_rounds where id=id2)='booked';
end $$;
set local role anon;
do $$ begin
  perform kl_extra_games();
  begin perform * from kl_extra_rounds; raise exception 'private'; exception when insufficient_privilege then null; end;
end $$;
rollback;
