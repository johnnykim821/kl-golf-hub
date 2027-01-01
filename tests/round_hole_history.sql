-- Isolated database only. Install schema.sql, upgrade_booking.sql, upgrade_extra_rounds.sql,
-- upgrade_manual_booking.sql, upgrade_saturday_skip.sql, upgrade_hole_scores.sql and upgrade_round_hole_history.sql first.
begin;
insert into kl_users(username,username_lower,password_hash,squad_member_id)
  values ('jmh_u','jmh_u','x','jmh'),('fan_u','fan_u','x',null);
insert into kl_sessions(token,user_id) select username,id from kl_users;
do $$
declare
  res jsonb;
  rid text := 'r-hist-1';
  strokes int[] := array[4,4,5,3,4,4,4,3,5, 4,5,4,3,4,4,3,5,4];
begin
  -- Unauthenticated caller rejected (D23)
  begin
    perform kl_round_hole_scores('', null);
    raise exception 'unauthenticated should fail';
  exception when others then
    if sqlerrm <> '请先登录' then raise; end if;
  end;

  insert into kl_rounds(id, player_id, date, course, front9, back9, score, pars, birdies, putts, note)
    values (rid, 'jmh', '2027-01-01', 'Bukit Jalil', 36, 36, 72, 18, 0, 34, '');
  -- One formally submitted card + one unsubmitted draft
  insert into kl_hole_scores(day, slot, player, strokes, revision, submitted, round_id)
    values
      ('2027-01-01', '["Bukit Jalil","07:33","1"]'::jsonb, 'jmh', strokes, 1, strokes, rid),
      ('2027-01-02', '["Bukit Jalil","07:33","1"]'::jsonb, 'jmh', strokes, 1, null, null);

  -- Any logged-in account (including non-core fan) can read formally submitted 18-hole history; draft excluded
  res := kl_round_hole_scores('fan_u', array[rid]);
  assert jsonb_array_length(res) = 1;
  assert res->0->>'roundId' = rid;
  assert jsonb_array_length(res->0->'strokes') = 18;
end $$;
rollback;
