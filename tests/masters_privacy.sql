-- Disposable test database only, loaded with the project schema and privacy migration.
BEGIN;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.kl_users) OR EXISTS (SELECT 1 FROM public.kl_masters_scores) THEN
    RAISE EXCEPTION 'Requires an empty, isolated test database';
  END IF;
END $$;
INSERT INTO public.kl_users(username,username_lower,password_hash,squad_member_id)
  SELECT 'fixture-' || id,'fixture-' || id,'unused',id FROM unnest(ARRAY['lj','jmh','adx','clt','csl','jhm','lmz']) x(id);
INSERT INTO public.kl_sessions(token,user_id) SELECT username,id FROM public.kl_users;
SET LOCAL ROLE anon;
DO $test$
DECLARE
  data jsonb;
  card jsonb;
  player text;
  ids text[] := ARRAY['lj','jmh','adx','clt','csl','jhm'];
  counter int := 0;
BEGIN
  ASSERT NOT has_schema_privilege(current_user,'kl_masters_private','usage');
  ASSERT NOT has_table_privilege(current_user,'public.kl_masters_scores','select');
  ASSERT public.kl_masters_my_score('invalid') IS NULL;
  FOREACH player IN ARRAY ids LOOP
    counter := counter + 1;
    data := public.kl_masters_upsert_score('fixture-' || player, 48-counter, 41, 3, 1, 0, 'private text');
    ASSERT data->'scores' = '[]'::jsonb AND NOT data::text LIKE '%private text%';
    ASSERT data->>'scorePrivacy' = 'sealed-v1';
    ASSERT jsonb_array_length(data->'submittedIds') = counter;
    ASSERT data->'submittedIds' ? player;
    ASSERT (public.kl_get_state()->'masters2026'->'scores') = '[]'::jsonb;
    ASSERT (public.kl_build_masters_public_state()->'scores') = '[]'::jsonb;
    card := public.kl_masters_my_score('fixture-' || player);
    ASSERT (card->>'memberId') = player AND (card->>'front9')::int = 48-counter;
    ASSERT public.kl_masters_my_score('fixture-lmz') IS NULL;
  END LOOP;
  ASSERT data->'submittedIds' = '["adx","clt","csl","jhm","jmh","lj"]'::jsonb;
  ASSERT public.kl_masters_my_score('fixture-jmh')->>'memberId' = 'jmh';
  BEGIN
    PERFORM public.kl_masters_upsert_score('fixture-jmh',31,31,p_target_member_id=>'adx');
    ASSERT false, 'proxy overwrite leaked';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN
    PERFORM public.kl_masters_delete_score('fixture-jmh','adx');
    ASSERT false, 'proxy withdrawal';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN
    PERFORM public.kl_masters_upsert_score('fixture-clt',31,31,p_target_member_id=>'lmz');
    ASSERT false, 'wrong owner';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN
    PERFORM public.kl_masters_upsert_score('fixture-lmz',null,42);
    ASSERT false, 'invalid card';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  data := public.kl_masters_upsert_score('fixture-adx',39,40);
  ASSERT data->'scores' = '[]'::jsonb;
  ASSERT public.kl_masters_my_score('fixture-adx')->>'gross' = '79';
  data := public.kl_masters_delete_score('fixture-adx');
  ASSERT data->'scores' = '[]'::jsonb AND NOT (data->'submittedIds' ? 'adx');
  data := public.kl_masters_upsert_score('fixture-jmh',39,40,p_target_member_id=>'adx');
  ASSERT data->'scores' = '[]'::jsonb AND data->'submittedIds' ? 'adx';
  data := public.kl_masters_upsert_score('fixture-lmz',45,49);
  ASSERT jsonb_array_length(data->'scores') = 7;
  ASSERT jsonb_array_length(public.kl_get_state()->'masters2026'->'scores') = 7;
  BEGIN
    PERFORM public.kl_masters_upsert_score('fixture-lmz',35,34);
    ASSERT false, 'last player changed score after reveal';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN
    PERFORM public.kl_masters_delete_score('fixture-lmz');
    ASSERT false, 'last player reopened field';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  BEGIN
    PERFORM public.kl_masters_delete_score('fixture-jmh','adx');
    ASSERT false, 'admin reopened field';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  data := public.kl_masters_upsert_score('fixture-jmh',42,43,p_target_member_id=>'lmz');
  ASSERT jsonb_array_length(data->'scores') = 7;
  ASSERT public.kl_masters_my_score('fixture-lmz')->>'gross' = '85';
END;
$test$;
ROLLBACK;
