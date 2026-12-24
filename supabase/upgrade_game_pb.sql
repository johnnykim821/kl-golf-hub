-- ============================================================================
-- KL Fairway · 升级脚本：18洞小游戏各球场真实玩家 PB 排行榜
-- 规则：
--   1. 只有用户真实完成小游戏才会上榜（零初始假数据）
--   2. 7 位核心球友显示 ADX / JHM / JMH / CSL / CLT / LMZ / LJ
--   3. 注册但非 7 人的用户显示其注册用户名
--   4. 未登录访客按顺序分配并固定显示 访客1、访客2、访客3...
-- 用法：登录 Supabase → SQL Editor → New query → 粘贴全部内容 → Run
-- ============================================================================

CREATE SEQUENCE IF NOT EXISTS public.kl_guest_number_seq START 1;

CREATE TABLE IF NOT EXISTS public.kl_guest_identities (
  guest_id text PRIMARY KEY,
  guest_num int UNIQUE NOT NULL DEFAULT nextval('public.kl_guest_number_seq'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kl_game_pbs (
  id text PRIMARY KEY,
  course_id text NOT NULL CHECK (course_id IN ('bukit-jalil', 'klgcc', 'the-mines')),
  hole_count int NOT NULL CHECK (hole_count IN (9, 18)),
  player_key text NOT NULL,
  player_type text NOT NULL CHECK (player_type IN ('squad', 'registered', 'guest')),
  display_name text NOT NULL,
  best_score int NOT NULL CHECK (best_score BETWEEN 18 AND 200),
  to_par int NOT NULL,
  birdies int NOT NULL DEFAULT 0,
  pars int NOT NULL DEFAULT 0,
  rounds_played int NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kl_game_pbs_course
  ON public.kl_game_pbs (course_id, hole_count, best_score ASC, updated_at ASC);

ALTER TABLE public.kl_guest_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kl_game_pbs ENABLE ROW LEVEL SECURITY;

-- 更新公共状态 RPC：一并返回所有球场真实游戏 PB 排行榜
CREATE OR REPLACE FUNCTION public.kl_get_state()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_claimed jsonb;
  v_stats jsonb;
  v_rounds jsonb;
  v_avatars jsonb;
  v_game_pbs jsonb;
BEGIN
  SELECT coalesce(jsonb_agg(squad_member_id), '[]'::jsonb)
  INTO v_claimed
  FROM public.kl_users
  WHERE squad_member_id IS NOT NULL;

  SELECT coalesce(
    jsonb_object_agg(
      member_id,
      jsonb_build_object(
        'memberId', member_id,
        'pb', pb,
        'target', target,
        'motto', motto
      )
    ),
    '{}'::jsonb
  )
  INTO v_stats
  FROM public.kl_member_stats;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'playerId', player_id,
        'date', date,
        'course', course,
        'score', score,
        'front9', front9,
        'back9', back9,
        'pars', pars,
        'birdies', birdies,
        'putts', putts,
        'note', note
      )
      ORDER BY date ASC, created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_rounds
  FROM public.kl_rounds;

  SELECT coalesce(jsonb_object_agg(member_id, avatar), '{}'::jsonb)
  INTO v_avatars
  FROM public.kl_member_avatars;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'courseId', course_id,
        'holeCount', hole_count,
        'playerKey', player_key,
        'playerType', player_type,
        'displayName', display_name,
        'bestScore', best_score,
        'toPar', to_par,
        'birdies', birdies,
        'pars', pars,
        'roundsPlayed', rounds_played,
        'updatedAt', updated_at
      )
      ORDER BY best_score ASC, updated_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_game_pbs
  FROM public.kl_game_pbs;

  RETURN jsonb_build_object(
    'claimedMemberIds', v_claimed,
    'memberStats', v_stats,
    'rounds', v_rounds,
    'avatars', v_avatars,
    'gamePbs', v_game_pbs
  );
END;
$$;

-- 提交一局真实完赛成绩并更新该球场 PB（7人显示ADX等，注册非7人显示用户名，访客自动分配 访客1/2/3）
CREATE OR REPLACE FUNCTION public.kl_submit_game_score(
  p_token text DEFAULT NULL,
  p_guest_id text DEFAULT NULL,
  p_course_id text DEFAULT 'bukit-jalil',
  p_hole_count int DEFAULT 18,
  p_score int DEFAULT 72,
  p_to_par int DEFAULT 0,
  p_birdies int DEFAULT 0,
  p_pars int DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user record;
  v_player_key text;
  v_player_type text;
  v_display_name text;
  v_guest_key text;
  v_guest_num int;
  v_row_id text;
  v_existing public.kl_game_pbs%ROWTYPE;
  v_is_new_pb boolean := false;
  v_saved public.kl_game_pbs%ROWTYPE;
BEGIN
  IF p_course_id NOT IN ('bukit-jalil', 'klgcc', 'the-mines') THEN
    RAISE EXCEPTION '无效球场 ID';
  END IF;
  IF p_hole_count NOT IN (9, 18) THEN
    RAISE EXCEPTION '无效洞数（仅支持 9 洞或 18 洞）';
  END IF;
  IF p_score < 18 OR p_score > 200 THEN
    RAISE EXCEPTION '无效总杆数';
  END IF;

  -- 1. 判定玩家身份与榜上展示名
  -- SELECT INTO sets the record shape even when there is no guest session.
  SELECT u.id, u.username, u.squad_member_id
  INTO v_user
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = NULLIF(btrim(p_token), '');

  IF v_user.id IS NOT NULL THEN
    IF v_user.squad_member_id IS NOT NULL THEN
      v_player_key := 'squad:' || v_user.squad_member_id;
      v_player_type := 'squad';
      v_display_name := upper(v_user.squad_member_id);
    ELSE
      v_player_key := 'user:' || v_user.id::text;
      v_player_type := 'registered';
      v_display_name := v_user.username;
    END IF;
  ELSE
    v_guest_key := NULLIF(btrim(coalesce(p_guest_id, '')), '');
    IF v_guest_key IS NULL THEN
      v_guest_key := 'anon-' || gen_random_uuid()::text;
    END IF;

    INSERT INTO public.kl_guest_identities (guest_id)
    VALUES (v_guest_key)
    ON CONFLICT (guest_id) DO NOTHING;

    SELECT guest_num INTO v_guest_num
    FROM public.kl_guest_identities
    WHERE guest_id = v_guest_key;

    v_player_key := 'guest:' || v_guest_key;
    v_player_type := 'guest';
    v_display_name := '访客' || v_guest_num::text;
  END IF;

  v_row_id := p_course_id || ':' || p_hole_count::text || ':' || v_player_key;

  SELECT * INTO v_existing FROM public.kl_game_pbs WHERE id = v_row_id;

  IF NOT FOUND THEN
    v_is_new_pb := true;
    INSERT INTO public.kl_game_pbs (
      id, course_id, hole_count, player_key, player_type, display_name,
      best_score, to_par, birdies, pars, rounds_played, updated_at
    ) VALUES (
      v_row_id, p_course_id, p_hole_count, v_player_key, v_player_type, v_display_name,
      p_score, p_to_par, greatest(0, p_birdies), greatest(0, p_pars), 1, now()
    )
    RETURNING * INTO v_saved;
  ELSIF p_score < v_existing.best_score THEN
    v_is_new_pb := true;
    UPDATE public.kl_game_pbs SET
      display_name = v_display_name,
      best_score = p_score,
      to_par = p_to_par,
      birdies = greatest(0, p_birdies),
      pars = greatest(0, p_pars),
      rounds_played = v_existing.rounds_played + 1,
      updated_at = now()
    WHERE id = v_row_id
    RETURNING * INTO v_saved;
  ELSE
    v_is_new_pb := false;
    UPDATE public.kl_game_pbs SET
      display_name = v_display_name,
      rounds_played = v_existing.rounds_played + 1
    WHERE id = v_row_id
    RETURNING * INTO v_saved;
  END IF;

  RETURN jsonb_build_object(
    'isNewPb', v_is_new_pb,
    'entry', jsonb_build_object(
      'id', v_saved.id,
      'courseId', v_saved.course_id,
      'holeCount', v_saved.hole_count,
      'playerKey', v_saved.player_key,
      'playerType', v_saved.player_type,
      'displayName', v_saved.display_name,
      'bestScore', v_saved.best_score,
      'toPar', v_saved.to_par,
      'birdies', v_saved.birdies,
      'pars', v_saved.pars,
      'roundsPlayed', v_saved.rounds_played,
      'updatedAt', v_saved.updated_at
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.kl_get_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_submit_game_score(text, text, text, int, int, int, int, int) TO anon, authenticated;
