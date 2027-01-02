-- Isolated PostgreSQL only. Apply booking, manual_booking, saturday_skip,
-- extra_rounds and hole_scores first. All data is synthetic and rolled back.
begin;
insert into kl_users(username,username_lower,password_hash,squad_member_id) values ('demo','demo','x','jmh');
insert into kl_sessions(token,user_id) select 'demo',id from kl_users where username='demo';
do $$
declare
  sec text := (select secret_value from kl_bot_config where key='booking_worker_secret');
  d text := '2027-01-02';
  res jsonb;
  before_replay jsonb;
  slot jsonb := '["Bukit Jalil","07:33","1"]';
begin
  perform kl_bot_report_booking_sync(sec,d,'demo-order','07:45','1');
  assert (select tee_time='07:45' from kl_weekly_bookings where play_date=d);
  perform kl_admin_update_booking_meta('demo',d,'demo-order','07:33','1','Morning','Bukit Jalil',false,false);
  res := kl_bot_report_booking_sync(sec,d,'demo-order','07:45','1');
  assert res->>'skipped'='true';
  perform kl_bot_report_booking_sync(sec,d,'demo-order','07:45','1',p_edit_status=>'synced');
  assert (select tee_time='07:33' and edit_status='synced' from kl_weekly_bookings where play_date=d);
  perform kl_admin_update_booking_meta('demo',d,'','07:33','1','Morning','Bukit Jalil',false,true);
  perform kl_admin_submit_booking_edit('demo',d,'["jmh","adx","lmz","lj"]','',false,true);
  select to_jsonb(b) into before_replay from kl_weekly_bookings b where play_date=d;
  perform kl_bot_report_booking_sync(sec,d,'demo-order','07:45','10');
  perform kl_bot_report_booking_sync(sec,d,'demo-order','07:45','10',p_edit_status=>'synced');
  assert (select to_jsonb(b)=before_replay from kl_weekly_bookings b where play_date=d);
  -- Test clock provided by the isolated harness.
  if current_setting('test.myt',true) is not null then
    perform set_config('test.myt', d||' 06:59:59',true);
    begin
      perform kl_hole_scores_rpc('demo',d::date,slot,'patch','[{"index":0,"before":null,"value":4}]');
      raise exception 'early scoring accepted';
    exception when others then
      if sqlerrm not like '还没到当天%' then raise; end if;
    end;
    perform set_config('test.myt', d||' 07:00:00',true);
    res:=kl_hole_scores_rpc('demo',d::date,slot,'patch','[{"index":0,"before":null,"value":4}]');
    assert res->0->'strokes'->>0='4';
  end if;
end $$;
rollback;
