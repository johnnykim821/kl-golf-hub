-- ============================================================================
-- KL Fairway · 升级脚本：赛事应援点赞助威（专供非 7 位核心球友的注册账号使用）
-- 特性：
--   1. 支持在「周六球赛 (booking:YYYY-MM-DD)」和「年终总决赛 (masters-2026)」板块为参赛球友点赞助威
--   2. 严格数据库级权限校验：仅允许已登录且 squad_member_id IS NULL 的普通注册球友点赞/留言
--      （7 位核心球友 ADX/JHM/JMH/CSL/CLT/LMZ/LJ 与未登录访客仅可查看应援人气与加油口号）
--   3. 支持一人对同一场赛事的多位参赛球友分别点赞助威，可随时取消点赞或更新加油口号
--   4. 更新公共状态接口 kl_get_state()，完整保留所有既有字段并新增 eventCheers
-- 用法：登录 Supabase → SQL Editor → New query → 粘贴全部内容 → Run
-- ============================================================================

-- 1. 赛事点赞助威表
CREATE TABLE IF NOT EXISTS public.kl_event_cheers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text NOT NULL CHECK (char_length(btrim(event_key)) BETWEEN 3 AND 64),
  target_member_id text NOT NULL CHECK (
    target_member_id IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj')
  ),
  user_id uuid NOT NULL REFERENCES public.kl_users(id) ON DELETE CASCADE,
  username text NOT NULL,
  message text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_key, target_member_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_kl_event_cheers_event_updated
  ON public.kl_event_cheers (event_key, updated_at DESC);

ALTER TABLE public.kl_event_cheers ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 内部辅助函数：读取最近 300 条赛事助威记录
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_list_event_cheers()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_cheers jsonb;
BEGIN
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'eventKey', event_key,
        'targetMemberId', target_member_id,
        'userId', user_id,
        'username', username,
        'message', message,
        'updatedAt', updated_at
      )
      ORDER BY updated_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_cheers
  FROM (
    SELECT *
    FROM public.kl_event_cheers
    ORDER BY updated_at DESC
    LIMIT 300
  ) recent_cheers;

  RETURN v_cheers;
END;
$$;

-- ============================================================================
-- RPC 1: 切换点赞助威 / 更新加油口号（严格仅限非 7 位核心球友的注册用户）
--   - p_message IS NULL 且已点赞：取消点赞（removed）
--   - p_message IS NOT NULL 且已点赞：更新加油口号（updated）
--   - 未点赞：新增点赞与可选加油口号（added）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_toggle_event_cheer(
  p_token text,
  p_event_key text,
  p_target_member_id text,
  p_message text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user record;
  v_event_key text := left(btrim(coalesce(p_event_key, '')), 64);
  v_target text := lower(btrim(coalesce(p_target_member_id, '')));
  v_clean_msg text := CASE
    WHEN p_message IS NULL THEN NULL
    ELSE left(btrim(p_message), 40)
  END;
  v_existing_id uuid;
  v_action text;
BEGIN
  IF NULLIF(btrim(coalesce(p_token, '')), '') IS NULL THEN
    RAISE EXCEPTION '请先登录普通球友账号后再为参赛球友点赞助威';
  END IF;

  SELECT u.id, u.username, u.squad_member_id
  INTO v_user
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF NOT FOUND THEN
    RAISE EXCEPTION '登录状态已失效，请重新登录普通球友账号';
  END IF;

  -- 核心权限校验：禁止 7 位核心球友账号使用点赞助威功能
  IF v_user.squad_member_id IS NOT NULL THEN
    RAISE EXCEPTION '点赞助威专供非 7 位核心球友的注册账号使用，核心球友请安心备战！';
  END IF;

  IF char_length(v_event_key) < 3 THEN
    RAISE EXCEPTION '无效的赛事标识';
  END IF;

  IF v_target NOT IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj') THEN
    RAISE EXCEPTION '无效的参赛球友代码';
  END IF;

  SELECT id
  INTO v_existing_id
  FROM public.kl_event_cheers
  WHERE event_key = v_event_key
    AND target_member_id = v_target
    AND user_id = v_user.id;

  IF v_existing_id IS NOT NULL THEN
    IF v_clean_msg IS NULL THEN
      DELETE FROM public.kl_event_cheers WHERE id = v_existing_id;
      v_action := 'removed';
    ELSE
      UPDATE public.kl_event_cheers
      SET message = v_clean_msg,
          username = v_user.username,
          updated_at = now()
      WHERE id = v_existing_id;
      v_action := 'updated';
    END IF;
  ELSE
    INSERT INTO public.kl_event_cheers (
      event_key, target_member_id, user_id, username, message
    )
    VALUES (
      v_event_key, v_target, v_user.id, v_user.username, coalesce(v_clean_msg, '')
    );
    v_action := 'added';
  END IF;

  RETURN jsonb_build_object(
    'action', v_action,
    'eventCheers', public.kl_list_event_cheers()
  );
END;
$$;

-- ============================================================================
-- RPC 2: 更新公共状态 kl_get_state() — 完整保留全部原有字段 + 新增 eventCheers
-- ============================================================================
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
  v_bookings jsonb;
  v_masters jsonb;
  v_cheers jsonb;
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

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'playDate', play_date,
        'courseName', course_name,
        'bookingId', booking_id,
        'teeTime', tee_time,
        'teeBox', tee_box,
        'sessionName', session_name,
        'pax', pax,
        'requireBuggy', require_buggy,
        'signups', signups,
        'selectedPartners', selected_partners,
        'editStatus', edit_status,
        'editRequestedAt', edit_requested_at,
        'editCompletedAt', edit_completed_at,
        'editMessage', edit_message,
        'syncedPlayers', synced_players,
        'updatedAt', updated_at
      )
      ORDER BY play_date DESC
    ),
    '[]'::jsonb
  )
  INTO v_bookings
  FROM (
    SELECT *
    FROM public.kl_weekly_bookings
    ORDER BY play_date DESC
    LIMIT 12
  ) recent_bookings;

  v_masters := public.kl_build_masters_public_state('masters-2026');
  v_cheers := public.kl_list_event_cheers();

  RETURN jsonb_build_object(
    'claimedMemberIds', v_claimed,
    'memberStats', v_stats,
    'rounds', v_rounds,
    'avatars', v_avatars,
    'gamePbs', v_game_pbs,
    'weeklyBookings', v_bookings,
    'masters2026', v_masters,
    'eventCheers', v_cheers
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.kl_get_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_toggle_event_cheer(text, text, text, text) TO anon, authenticated;
