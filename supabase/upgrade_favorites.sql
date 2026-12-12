-- ============================================================================
-- KL Fairway · 升级脚本：球星关注收藏（每个注册账号不限个数关注任意世界排名球星）
-- 特性：
--   1. 支持所有已登录账号（7 位核心球友 + 非 7 位普通注册球友）关注任意数量的球星
--   2. 点击球员条目上的爱心按钮即可关注/取消关注，云端多设备实时同步
--   3. 开启严格 RLS，仅允许通过 SECURITY DEFINER RPC 操作本人关注列表
--   4. 完全独立，不影响既有 kl_get_state() 或任何其他业务表
-- 用法：登录 Supabase → SQL Editor → New query → 粘贴全部内容 → Run（幂等，可重复执行）
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.kl_user_favorite_players (
  user_id uuid NOT NULL REFERENCES public.kl_users(id) ON DELETE CASCADE,
  player_key text NOT NULL CHECK (char_length(btrim(player_key)) BETWEEN 1 AND 120),
  player_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, player_key)
);

CREATE INDEX IF NOT EXISTS idx_kl_user_favorite_players_user
  ON public.kl_user_favorite_players (user_id, created_at DESC);

ALTER TABLE public.kl_user_favorite_players ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RPC 1: 读取当前登录用户的关注球星 key 列表
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_get_my_favorite_players(
  p_token text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user_id uuid;
  v_list jsonb;
BEGIN
  IF NULLIF(btrim(coalesce(p_token, '')), '') IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT u.id
  INTO v_user_id
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_user_id IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT coalesce(jsonb_agg(player_key ORDER BY created_at DESC), '[]'::jsonb)
  INTO v_list
  FROM public.kl_user_favorite_players
  WHERE user_id = v_user_id;

  RETURN v_list;
END;
$$;

-- ============================================================================
-- RPC 2: 关注 / 取消关注一位球星（不限个数，支持所有已登录账号）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_toggle_favorite_player(
  p_token text,
  p_player_key text,
  p_player_name text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user_id uuid;
  v_clean_key text := lower(btrim(coalesce(p_player_key, '')));
  v_clean_name text := left(btrim(coalesce(p_player_name, '')), 120);
  v_action text;
  v_list jsonb;
BEGIN
  IF NULLIF(btrim(coalesce(p_token, '')), '') IS NULL THEN
    RAISE EXCEPTION '请先登录后再关注喜欢的球星';
  END IF;

  SELECT u.id
  INTO v_user_id
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION '登录状态已失效，请重新登录';
  END IF;

  IF char_length(v_clean_key) < 1 OR char_length(v_clean_key) > 120 THEN
    RAISE EXCEPTION '无效的球员标识';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.kl_user_favorite_players
    WHERE user_id = v_user_id
      AND player_key = v_clean_key
  ) THEN
    DELETE FROM public.kl_user_favorite_players
    WHERE user_id = v_user_id
      AND player_key = v_clean_key;
    v_action := 'removed';
  ELSE
    INSERT INTO public.kl_user_favorite_players (user_id, player_key, player_name)
    VALUES (v_user_id, v_clean_key, v_clean_name);
    v_action := 'added';
  END IF;

  SELECT coalesce(jsonb_agg(player_key ORDER BY created_at DESC), '[]'::jsonb)
  INTO v_list
  FROM public.kl_user_favorite_players
  WHERE user_id = v_user_id;

  RETURN jsonb_build_object(
    'action', v_action,
    'favorites', v_list
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.kl_get_my_favorite_players(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_toggle_favorite_player(text, text, text) TO anon, authenticated;
