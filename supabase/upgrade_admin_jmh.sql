-- ============================================================================
-- KL Fairway · 升级脚本：仅授予 JMH 队长编辑全队 7 人 PB 与每场成绩的权限
-- 用法：登录 Supabase → SQL Editor → New query → 粘贴全部内容 → Run
-- ============================================================================

-- 清理旧签名，避免 PostgREST 函数重载冲突
DROP FUNCTION IF EXISTS public.kl_update_member_profile(text, int, int, text);
DROP FUNCTION IF EXISTS public.kl_upsert_round(text, text, text, text, int, int, int, int, int, text);

-- 1. 编辑 PB / 目标 / 签名（普通核心成员仅限改自己；JMH 可指定任意 7 人）
CREATE OR REPLACE FUNCTION public.kl_update_member_profile(
  p_token text,
  p_pb int,
  p_target int,
  p_motto text DEFAULT '',
  p_target_member_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
  v_target text;
BEGIN
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS NULL THEN
    RAISE EXCEPTION '仅 7 位小分队核心球友登录后可编辑 PB';
  END IF;

  v_target := coalesce(NULLIF(lower(btrim(coalesce(p_target_member_id, ''))), ''), v_caller);

  IF v_target NOT IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj') THEN
    RAISE EXCEPTION '无效的目标球友 ID';
  END IF;

  IF v_target <> v_caller AND v_caller <> 'jmh' THEN
    RAISE EXCEPTION '无权修改其他球友的 PB（仅 JMH 管理员可代为编辑）';
  END IF;

  INSERT INTO public.kl_member_stats (member_id, pb, target, motto, updated_at)
  VALUES (v_target, p_pb, p_target, coalesce(p_motto, ''), now())
  ON CONFLICT (member_id) DO UPDATE SET
    pb = EXCLUDED.pb,
    target = EXCLUDED.target,
    motto = CASE WHEN EXCLUDED.motto <> '' THEN EXCLUDED.motto ELSE public.kl_member_stats.motto END,
    updated_at = now();

  RETURN jsonb_build_object(
    'memberId', v_target,
    'pb', p_pb,
    'target', p_target,
    'motto', coalesce(p_motto, '')
  );
END;
$$;

-- 2. 新增/修改下场记录（普通核心成员仅限自己；JMH 可为任意 7 人录入/修改）
CREATE OR REPLACE FUNCTION public.kl_upsert_round(
  p_token text,
  p_id text,
  p_date text,
  p_course text,
  p_front9 int,
  p_back9 int,
  p_pars int DEFAULT 0,
  p_birdies int DEFAULT 0,
  p_putts int DEFAULT 34,
  p_note text DEFAULT '',
  p_target_member_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
  v_target text;
  v_existing_owner text;
  v_score int := p_front9 + p_back9;
  v_round_id text := coalesce(NULLIF(btrim(p_id), ''), 'r-' || encode(gen_random_bytes(6), 'hex'));
BEGIN
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS NULL THEN
    RAISE EXCEPTION '仅 7 位小分队核心球友登录后可记录下场成绩';
  END IF;

  v_target := coalesce(NULLIF(lower(btrim(coalesce(p_target_member_id, ''))), ''), v_caller);

  IF v_target NOT IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj') THEN
    RAISE EXCEPTION '无效的目标球友 ID';
  END IF;

  IF v_target <> v_caller AND v_caller <> 'jmh' THEN
    RAISE EXCEPTION '无权为其他球友录入或修改下场成绩（仅 JMH 管理员可操作）';
  END IF;

  SELECT player_id INTO v_existing_owner FROM public.kl_rounds WHERE id = v_round_id;
  IF v_existing_owner IS NOT NULL AND v_existing_owner <> v_caller AND v_caller <> 'jmh' THEN
    RAISE EXCEPTION '无权修改其他球友的下场记录';
  END IF;

  INSERT INTO public.kl_rounds (id, player_id, date, course, score, front9, back9, pars, birdies, putts, note)
  VALUES (v_round_id, v_target, p_date, p_course, v_score, p_front9, p_back9, p_pars, p_birdies, p_putts, coalesce(p_note, ''))
  ON CONFLICT (id) DO UPDATE SET
    player_id = EXCLUDED.player_id,
    date = EXCLUDED.date,
    course = EXCLUDED.course,
    score = EXCLUDED.score,
    front9 = EXCLUDED.front9,
    back9 = EXCLUDED.back9,
    pars = EXCLUDED.pars,
    birdies = EXCLUDED.birdies,
    putts = EXCLUDED.putts,
    note = EXCLUDED.note;

  RETURN jsonb_build_object(
    'id', v_round_id,
    'playerId', v_target,
    'date', p_date,
    'course', p_course,
    'score', v_score,
    'front9', p_front9,
    'back9', p_back9,
    'pars', p_pars,
    'birdies', p_birdies,
    'putts', p_putts,
    'note', coalesce(p_note, '')
  );
END;
$$;

-- 3. 删除下场记录（普通核心成员仅限删除自己的；JMH 可删除任意人的记录）
CREATE OR REPLACE FUNCTION public.kl_delete_round(
  p_token text,
  p_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
BEGIN
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS NULL THEN
    RAISE EXCEPTION '仅 7 位小分队核心球友登录后可管理下场记录';
  END IF;

  IF v_caller = 'jmh' THEN
    DELETE FROM public.kl_rounds WHERE id = p_id;
  ELSE
    DELETE FROM public.kl_rounds WHERE id = p_id AND player_id = v_caller;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.kl_update_member_profile(text, int, int, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_upsert_round(text, text, text, text, int, int, int, int, int, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_delete_round(text, text) TO anon, authenticated;
