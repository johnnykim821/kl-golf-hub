-- Isolated database only. Install schema.sql, upgrade_booking.sql, upgrade_cheers.sql,
-- upgrade_extra_rounds.sql, upgrade_saturday_skip.sql, upgrade_club_extras.sql and upgrade_manual_booking.sql first.
begin;
insert into kl_users(username,username_lower,password_hash,squad_member_id)
  values ('jmh_u','jmh_u','x','jmh'),('jhm_u','jhm_u','x','jhm'),('adx_u','adx_u','x','adx');
insert into kl_sessions(token,user_id) select username,id from kl_users;
do $$
declare
  sec text := (select secret_value from kl_bot_config where key='booking_worker_secret');
  d date := date_trunc('week',now() at time zone 'Asia/Kuala_Lumpur')::date + 11;
  d_text text := to_char(d, 'YYYY-MM-DD');
  res jsonb;
begin
  -- Create extra round and simulate failed state
  perform kl_extra_games('create','jmh_u',d,'元旦加场',true);
  update kl_extra_rounds set status='failed' where day=d;
  insert into kl_weekly_bookings(play_date,tee_time,tee_box,edit_status,edit_message,selected_partners)
    values(d_text,'07:51','1','failed','原订单失败','["adx","jhm"]'::jsonb);

  -- Switch to external booking mode with teammate tee time 07:33
  res := kl_admin_update_booking_meta('jmh_u',d_text,'','07:33','1','Morning','Bukit Jalil',false,true);
  assert (res->>'manualOnly')::boolean = true;
  assert (select edit_status='idle' and edit_message='' and manual_only=true from kl_weekly_bookings where play_date=d_text);
  assert (select status='booked' from kl_extra_rounds where day=d);

  -- Submit 4 players WITHOUT JMH -> immediately synced, never enters worker queue
  res := kl_admin_submit_booking_edit('jmh_u',d_text,'["jhm","adx","csl","lmz"]'::jsonb,'',false,true);
  assert res->>'editStatus'='synced';
  assert (res->>'manualOnly')::boolean = true;
  assert kl_bot_pull_booking_tasks(sec)='[]'::jsonb;

  -- Prediction accepts listed player (jhm) and rejects unlisted JMH
  perform kl_club_hub('jmh_u', d, 'jhm', null, null, 85);
  begin
    perform kl_club_hub('jmh_u', d, 'jmh', null, null, 85);
    raise exception 'jmh should not be in manual lineup';
  exception when others then
    if sqlerrm not like '预测已截止或选手不在本场名单中%' then raise; end if;
  end;

  -- JMH is not in lineup and did not sign up 'in', so JMH can cheer for JHM
  res := kl_toggle_event_cheer('jmh_u', 'booking:' || d_text, 'jhm', '加油');
  assert res->>'action'='added';

  -- Switching back to auto mode clears manual lineup and restores normal 1~3 non-JMH rule
  perform kl_admin_update_booking_meta('jmh_u',d_text,'01012027-099','07:51','10','Morning','Bukit Jalil',false,false);
  assert (select manual_only=false and edit_status='idle' and selected_partners='[]'::jsonb from kl_weekly_bookings where play_date=d_text);
  res := kl_admin_submit_booking_edit('jmh_u',d_text,'["adx","jhm"]'::jsonb,'01012027-099',false,false);
  assert res->>'editStatus'='pending';
  assert jsonb_array_length(kl_bot_pull_booking_tasks(sec)) = 1;
end $$;
rollback;
