-- Apply last, after the Masters and cheers upgrades. Re-running preserves all scorecards.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kl_masters_private;
REVOKE ALL ON SCHEMA kl_masters_private FROM PUBLIC, anon, authenticated;
ALTER TABLE public.kl_masters_scores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kl_masters_scores FROM PUBLIC, anon, authenticated;

-- Keep the installed signups, ballots and bets aggregation without exposing its raw scores as an RPC.
DO $move$
BEGIN
  IF to_regprocedure('kl_masters_private.kl_build_masters_public_state(text)') IS NULL THEN
    ALTER FUNCTION public.kl_build_masters_public_state(text) SET SCHEMA kl_masters_private;
  END IF;
END
$move$;
REVOKE ALL ON FUNCTION kl_masters_private.kl_build_masters_public_state(text) FROM PUBLIC, anon, authenticated;

-- One snapshot determines the public roster and the released scores. Never leak the old gross ordering.
CREATE OR REPLACE FUNCTION public.kl_build_masters_public_state(p_event_id text DEFAULT 'masters-2026')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  base jsonb := kl_masters_private.kl_build_masters_public_state(p_event_id);
  submitted jsonb;
  ready boolean;
BEGIN
  SELECT coalesce(jsonb_agg(member_id ORDER BY member_id), '[]'::jsonb),
         count(*) FILTER (WHERE member_id IN ('adx','jhm','jmh','csl','clt','lmz')) = 6
  INTO submitted, ready
  FROM (
    SELECT card->>'memberId' AS member_id
    FROM jsonb_array_elements(base->'scores') AS cards(card)
    WHERE (card->>'front9')::int BETWEEN 25 AND 95 AND (card->>'back9')::int BETWEEN 25 AND 95
    GROUP BY card->>'memberId' HAVING count(*) = 1
  ) valid;
  RETURN base || jsonb_build_object(
    'scorePrivacy', 'sealed-v1', 'submittedIds', submitted,
    'scores', CASE WHEN ready THEN base->'scores' ELSE '[]'::jsonb END
  );
END;
$$;

-- No caller-specified member ID. Even the captain sees only their own card while scoring is sealed.
CREATE OR REPLACE FUNCTION public.kl_masters_my_score(p_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT jsonb_build_object('memberId', c.member_id, 'front9', c.front9, 'back9', c.back9,
    'gross', c.gross, 'pars', c.pars, 'birdies', c.birdies, 'bonusPoints', c.bonus_points,
    'note', c.note, 'updatedAt', c.updated_at)
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  JOIN public.kl_masters_scores c ON c.member_id = u.squad_member_id AND c.event_id = 'masters-2026'
  WHERE s.token = p_token;
$$;

-- Serialize the six-card boundary with any simultaneous edit, proxy entry or withdrawal.
CREATE OR REPLACE FUNCTION kl_masters_private.authorize_card(p_token text, p_target text, removing boolean)
RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  caller text;
  target text;
  ready boolean;
  submitted boolean;
BEGIN
  SELECT u.squad_member_id INTO caller FROM public.kl_sessions s
    JOIN public.kl_users u ON u.id = s.user_id WHERE s.token = p_token;
  target := coalesce(nullif(lower(btrim(p_target)), ''), caller);
  IF caller IS NULL OR target NOT IN ('adx','jhm','jmh','csl','clt','lmz','lj')
      OR (caller <> target AND caller <> 'jmh') THEN
    RAISE EXCEPTION '无权操作这张成绩卡';
  END IF;
  PERFORM pg_advisory_xact_lock(20261226, 6);
  SELECT count(*) FILTER (WHERE member_id IN ('adx','jhm','jmh','csl','clt','lmz')) = 6,
         count(*) FILTER (WHERE member_id = target) > 0
    INTO ready, submitted FROM public.kl_masters_scores WHERE event_id = 'masters-2026'
      AND front9 BETWEEN 25 AND 95 AND back9 BETWEEN 25 AND 95;
  -- Never reopen a published field by deleting a card. LJ may still enter a first non-ranking card.
  IF ready AND (removing OR (caller <> 'jmh' AND (target <> 'lj' OR submitted))) THEN
    RAISE EXCEPTION '成绩已公布并锁定，仅 JMH 可更正，不能删除';
  END IF;
  IF NOT ready AND caller <> target AND (submitted OR removing) THEN
    RAISE EXCEPTION '交齐前仅可代录尚未提交的成绩，已交卡由本人修改';
  END IF;
  RETURN target;
END;
$$;
REVOKE ALL ON FUNCTION kl_masters_private.authorize_card(text,text,boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.kl_masters_upsert_score(
  p_token text, p_front9 int, p_back9 int, p_pars int DEFAULT 0, p_birdies int DEFAULT 0,
  p_bonus_points numeric DEFAULT 0, p_note text DEFAULT '', p_target_member_id text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  target text := kl_masters_private.authorize_card(p_token, p_target_member_id, false);
BEGIN
  IF p_front9 IS NULL OR p_back9 IS NULL OR p_front9 NOT BETWEEN 25 AND 95 OR p_back9 NOT BETWEEN 25 AND 95
     OR coalesce(p_pars,0) < 0 OR coalesce(p_birdies,0) < 0 OR coalesce(p_pars,0) + coalesce(p_birdies,0) > 18 THEN
    RAISE EXCEPTION '请检查前九、后九和保帕、小鸟数';
  END IF;
  INSERT INTO public.kl_masters_scores(event_id,member_id,front9,back9,gross,pars,birdies,bonus_points,note,updated_at)
  VALUES ('masters-2026',target,p_front9,p_back9,p_front9+p_back9,coalesce(p_pars,0),coalesce(p_birdies,0),
          coalesce(p_bonus_points,0),left(btrim(coalesce(p_note,'')),80),clock_timestamp())
  ON CONFLICT (event_id,member_id) DO UPDATE SET
    front9=excluded.front9, back9=excluded.back9, gross=excluded.gross, pars=excluded.pars,
    birdies=excluded.birdies, bonus_points=excluded.bonus_points, note=excluded.note, updated_at=excluded.updated_at;
  RETURN public.kl_build_masters_public_state('masters-2026');
END;
$$;

CREATE OR REPLACE FUNCTION public.kl_masters_delete_score(p_token text, p_target_member_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  target text := kl_masters_private.authorize_card(p_token, p_target_member_id, true);
BEGIN
  DELETE FROM public.kl_masters_scores WHERE event_id = 'masters-2026' AND member_id = target;
  RETURN public.kl_build_masters_public_state('masters-2026');
END;
$$;

REVOKE EXECUTE ON FUNCTION public.kl_build_masters_public_state(text),
  public.kl_masters_my_score(text), public.kl_masters_upsert_score(text,int,int,int,int,numeric,text,text),
  public.kl_masters_delete_score(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.kl_build_masters_public_state(text),
  public.kl_masters_my_score(text), public.kl_masters_upsert_score(text,int,int,int,int,numeric,text,text),
  public.kl_masters_delete_score(text,text) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
