-- Isolated database only. Install schema.sql, upgrade_booking.sql, upgrade_extra_rounds.sql,
-- upgrade_manual_booking.sql, upgrade_saturday_skip.sql, upgrade_hole_scores.sql and upgrade_external_round.sql first.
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
  -- Invalid course rejected
  begin
    perform kl_create_external_round('jmh_u', d, '外场测试', 'Unknown Club', '08:00', '1', '["jhm","adx"]'::jsonb);
    raise exception 'invalid course should fail';
  exception when others then
    if sqlerrm not like '请选择有效的外部球场%' then raise; end if;
  end;

  -- Saturday rejected
  begin
    perform kl_create_external_round('jmh_u', d + 1, '周六外场', 'The Mines Resort & Golf Club', '08:00', '1', '["jhm","adx"]'::jsonb);
    raise exception 'Saturday should fail';
  exception when others then
    if sqlerrm not like '请选今天或之后的非周六日期%' then raise; end if;
  end;

  -- Valid external round (The Mines, without JMH) creates manual extra round + synced manual_only booking atomically
  res := kl_create_external_round('jmh_u', d, '矿湖约战', 'The Mines Resort & Golf Club', '08:15', '10', '["jhm","adx"]'::jsonb);
  assert exists(select 1 from jsonb_array_elements(res->'rounds') r
    where r->>'date'=d_text and r->>'status'='manual' and r->>'teeTime'='08:15' and r->>'teeBox'='10');
  assert (select manual_only=true and edit_status='synced' and booking_id=''
    and course_name='The Mines Resort & Golf Club' and tee_time='08:15' and tee_box='10'
    and selected_partners='["jhm","adx"]'::jsonb
    from kl_weekly_bookings where play_date=d_text);
  -- Never enters auto-booking worker or auto-edit queue
  assert kl_extra_worker(sec, 'poll') = '[]'::jsonb;
  assert kl_bot_pull_booking_tasks(sec) = '[]'::jsonb;

  -- Duplicate creation on same date rejected without overwriting
  begin
    perform kl_create_external_round('jmh_u', d, '重复', 'Kinrara Golf Club', '09:00', '1', '["jmh"]'::jsonb);
    raise exception 'duplicate date should fail';
  exception when others then
    null;
  end;
  assert (select course_name='The Mines Resort & Golf Club' and tee_time='08:15'
    from kl_weekly_bookings where play_date=d_text);

  -- Captain can cancel an external round, resetting website booking fields so same date can be re-created cleanly
  perform kl_extra_games('cancel', 'jmh_u', p_id => (select id from kl_extra_rounds where day=d));
  assert (select status='cancelled' from kl_extra_rounds where day=d);
  assert (select tee_time='' and edit_status='idle' and manual_only=false from kl_weekly_bookings where play_date=d_text);

  -- Leftover idle RSVP row on a cancelled date does NOT block creating a new external round
  update kl_weekly_bookings set signups='{"jmh":{"status":"in"}}'::jsonb where play_date=d_text;
  res := kl_create_external_round('jmh_u', d, '重建外场', 'Kinrara Golf Club', '09:00', '1', '["jmh","adx"]'::jsonb);
  assert (select course_name='Kinrara Golf Club' and tee_time='09:00' and edit_status='synced' and manual_only=true
    from kl_weekly_bookings where play_date=d_text);
end $$;
rollback;
