-- Use an isolated database with the project schema and upgrade_range.sql.
begin;
insert into public.kl_users(id, username, username_lower, password_hash) values
 ('00000000-0000-4000-8000-000000000001','demo1','demo1','test'),
 ('00000000-0000-4000-8000-000000000002','demo2','demo2','test');
insert into public.kl_sessions(token,user_id) values
 ('sample-a','00000000-0000-4000-8000-000000000001'),
 ('sample-other-device','00000000-0000-4000-8000-000000000001'),
 ('sample-b','00000000-0000-4000-8000-000000000002');
set local role anon;
do $$
declare
  a uuid := '00000000-0000-4000-8000-000000000001';
  b uuid := '00000000-0000-4000-8000-000000000002';
  taps jsonb := '[{"id":"10000000-0000-4000-8000-000000000001","balls":250},
                  {"id":"10000000-0000-4000-8000-000000000002","balls":50}]';
  legacy jsonb := '[{"id":"20000000-0000-4000-8000-000000000001","date":"2025-01-02","balls":100},
                    {"id":"20000000-0000-4000-8000-000000000002","date":"2025-01-02","balls":300}]';
  rows jsonb;
begin
  assert public.kl_my_range('sample-a',a) = '[]'::jsonb;
  rows := public.kl_my_range('sample-a',a,taps);
  assert rows->0->>'date' = ((now() at time zone 'Asia/Kuala_Lumpur')::date)::text;
  assert public.kl_my_range('sample-other-device',a,taps) = rows;
  rows := public.kl_my_range('sample-a',a,legacy);
  assert jsonb_array_length(rows) = 4;
  assert public.kl_my_range('sample-other-device',a,legacy) = rows;
  assert public.kl_my_range('sample-b',b) = '[]'::jsonb;
  begin perform public.kl_my_range('sample-b',a,taps); assert false; exception when raise_exception then null; end;
  begin perform public.kl_my_range('sample-b',b,legacy); assert false; exception when raise_exception then null; end;
  begin perform public.kl_my_range('',a); assert false; exception when raise_exception then null; end;
  begin perform public.kl_my_range('sample-a',a,'[{"id":"30000000-0000-4000-8000-000000000001","balls":50},{"id":"30000000-0000-4000-8000-000000000002","balls":75}]');
    assert false; exception when raise_exception then null; end;
  begin perform public.kl_my_range('sample-a',a,'[{"id":"30000000-0000-4000-8000-000000000001","balls":350}]');
    assert false; exception when raise_exception then null; end;
  begin perform public.kl_my_range('sample-a',a,'[{"id":"30000000-0000-4000-8000-000000000001","balls":50,"date":"2999-12-31"}]');
    assert false; exception when raise_exception then null; end;
  assert public.kl_my_range('sample-a',a) = rows;
  -- Cross-user delete must fail and leave owner's rows intact
  begin perform public.kl_delete_my_range('sample-b',a,'10000000-0000-4000-8000-000000000001'); assert false; exception when raise_exception then null; end;
  assert public.kl_delete_my_range('sample-b',b,'10000000-0000-4000-8000-000000000001') = '[]'::jsonb;
  assert jsonb_array_length(public.kl_my_range('sample-a',a)) = 4;
  -- Owner deletes 250-ball record cleanly
  rows := public.kl_delete_my_range('sample-a',a,'10000000-0000-4000-8000-000000000001');
  assert jsonb_array_length(rows) = 3;
  assert public.kl_my_range('sample-other-device',a) = rows;
  begin perform 1 from public.kl_range_logs; assert false; exception when insufficient_privilege then null; end;
end $$;
rollback;
