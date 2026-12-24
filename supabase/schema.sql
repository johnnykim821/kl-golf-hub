-- ============================================================================
-- KL Fairway · 吉隆坡高球志 — Supabase Cloud Schema & Secure RPCs
-- 用法：登录 Supabase (推荐选 Singapore 节点) → SQL Editor → 粘贴全部内容 → Run
-- 特性：
--   1. 纯用户名 + 密码注册/登录（无需邮箱），密码使用 pgcrypto bcrypt 哈希加密
--   2. 7 位核心球友 (adx/jhm/jmh/csl/clt/lmz/lj) 数据库级 UNIQUE 唯一认领，绝不重复
--   3. 第 8 选项 "我不是上面任何人" 存为 NULL，允许任意访客注册
--   4. 只有认领 7 人之一的已登录用户，可编辑自己的 PB、目标、签名及增删改自己的下场记录
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. 用户表
CREATE TABLE IF NOT EXISTS public.kl_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL,
  username_lower text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  squad_member_id text UNIQUE CHECK (
    squad_member_id IS NULL OR
    squad_member_id IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj')
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. 会话表
CREATE TABLE IF NOT EXISTS public.kl_sessions (
  token text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.kl_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. 7位核心成员个人 PB / 目标覆盖表
CREATE TABLE IF NOT EXISTS public.kl_member_stats (
  member_id text PRIMARY KEY CHECK (
    member_id IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj')
  ),
  pb int NOT NULL CHECK (pb >= 55 AND pb <= 180),
  target int NOT NULL CHECK (target >= 55 AND target <= 180),
  motto text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. 球友下场记录表
CREATE TABLE IF NOT EXISTS public.kl_rounds (
  id text PRIMARY KEY,
  player_id text NOT NULL CHECK (
    player_id IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj')
  ),
  date text NOT NULL,
  course text NOT NULL,
  score int NOT NULL CHECK (score >= 55 AND score <= 180),
  front9 int NOT NULL CHECK (front9 >= 25 AND front9 <= 95),
  back9 int NOT NULL CHECK (back9 >= 25 AND back9 <= 95),
  pars int NOT NULL DEFAULT 0,
  birdies int NOT NULL DEFAULT 0,
  putts int NOT NULL DEFAULT 34,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 启用 RLS（禁止直接读写底层表，统一走下方安全 RPC）
ALTER TABLE public.kl_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kl_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kl_member_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kl_rounds ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RPC 1: 获取公共同步状态（已认领名单、PB覆盖、下场记录，绝不返回密码）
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

  RETURN jsonb_build_object(
    'claimedMemberIds', v_claimed,
    'memberStats', v_stats,
    'rounds', v_rounds
  );
END;
$$;

-- ============================================================================
-- RPC 2: 用户名 + 密码注册（无需邮箱，7 人唯一认领）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_register(
  p_username text,
  p_password text,
  p_squad_member_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean_name text := btrim(coalesce(p_username, ''));
  v_lower_name text := lower(btrim(coalesce(p_username, '')));
  v_member text := NULLIF(lower(btrim(coalesce(p_squad_member_id, ''))), '');
  v_user_id uuid;
  v_token text;
BEGIN
  IF char_length(v_clean_name) < 2 OR char_length(v_clean_name) > 24 THEN
    RAISE EXCEPTION '用户名长度需在 2 到 24 个字符之间';
  END IF;

  IF char_length(coalesce(p_password, '')) < 4 THEN
    RAISE EXCEPTION '密码至少需要 4 位字符';
  END IF;

  IF v_member IS NOT NULL AND v_member NOT IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj') THEN
    RAISE EXCEPTION '无效的球友身份选项';
  END IF;

  IF EXISTS (SELECT 1 FROM public.kl_users WHERE username_lower = v_lower_name) THEN
    RAISE EXCEPTION '该用户名已被注册，请换一个或直接登录';
  END IF;

  IF v_member IS NOT NULL AND EXISTS (SELECT 1 FROM public.kl_users WHERE squad_member_id = v_member) THEN
    RAISE EXCEPTION '该球友身份已被其他账号认领，请刷新列表重新选择';
  END IF;

  INSERT INTO public.kl_users (username, username_lower, password_hash, squad_member_id)
  VALUES (v_clean_name, v_lower_name, crypt(p_password, gen_salt('bf')), v_member)
  RETURNING id INTO v_user_id;

  v_token := encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.kl_sessions (token, user_id) VALUES (v_token, v_user_id);

  RETURN jsonb_build_object(
    'token', v_token,
    'user', jsonb_build_object(
      'id', v_user_id,
      'username', v_clean_name,
      'squadMemberId', v_member
    )
  );
END;
$$;

-- ============================================================================
-- RPC 3: 用户名 + 密码登录
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_login(
  p_username text,
  p_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user record;
  v_token text;
BEGIN
  SELECT id, username, password_hash, squad_member_id
  INTO v_user
  FROM public.kl_users
  WHERE username_lower = lower(btrim(coalesce(p_username, '')));

  IF NOT FOUND OR crypt(coalesce(p_password, ''), v_user.password_hash) <> v_user.password_hash THEN
    RAISE EXCEPTION '用户名或密码错误';
  END IF;

  v_token := encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.kl_sessions (token, user_id) VALUES (v_token, v_user.id);

  RETURN jsonb_build_object(
    'token', v_token,
    'user', jsonb_build_object(
      'id', v_user.id,
      'username', v_user.username,
      'squadMemberId', v_user.squad_member_id
    )
  );
END;
$$;

-- ============================================================================
-- RPC 4: 会话校验 & 登出
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_whoami(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user record;
BEGIN
  SELECT u.id, u.username, u.squad_member_id
  INTO v_user
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_user.id,
    'username', v_user.username,
    'squadMemberId', v_user.squad_member_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.kl_logout(p_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  DELETE FROM public.kl_sessions WHERE token = p_token;
END;
$$;

-- ============================================================================
-- RPC 5: 编辑 PB / 目标 / 签名（普通核心成员仅限改自己；JMH 队长可代改任意 7 人）
-- ============================================================================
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

-- ============================================================================
-- RPC 6: 新增/修改下场记录（普通核心成员仅限自己；JMH 队长可为任意 7 人录入/修改）
-- ============================================================================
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

-- ============================================================================
-- RPC 7: 删除下场记录（普通核心成员仅限删自己；JMH 队长可删除任意人的记录）
-- ============================================================================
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

-- 授权 anon / authenticated 调用安全 RPC
GRANT EXECUTE ON FUNCTION public.kl_get_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_register(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_login(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_whoami(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_logout(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_update_member_profile(text, int, int, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_upsert_round(text, text, text, text, int, int, int, int, int, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_delete_round(text, text) TO anon, authenticated;

-- ============================================================================
-- RPC 8-11: 仅 JMH 管理员可见的用户管理接口（查看列表 / 取消或改绑认领 / 删用户 / 重置密码）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_admin_list_users(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
  v_users jsonb;
BEGIN
  SELECT u.squad_member_id INTO v_caller
  FROM public.kl_sessions s JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS DISTINCT FROM 'jmh' THEN
    RAISE EXCEPTION '无权访问用户管理（仅 JMH 管理员可查看）';
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'username', username,
        'squadMemberId', squad_member_id,
        'createdAt', created_at
      )
      ORDER BY created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_users
  FROM public.kl_users;

  RETURN v_users;
END;
$$;

CREATE OR REPLACE FUNCTION public.kl_admin_set_user_member(
  p_token text,
  p_user_id uuid,
  p_squad_member_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
  v_target record;
  v_new_member text := NULLIF(lower(btrim(coalesce(p_squad_member_id, ''))), '');
BEGIN
  SELECT u.squad_member_id INTO v_caller
  FROM public.kl_sessions s JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS DISTINCT FROM 'jmh' THEN
    RAISE EXCEPTION '无权修改用户认领状态（仅 JMH 管理员可操作）';
  END IF;

  SELECT id, username, squad_member_id, created_at INTO v_target
  FROM public.kl_users WHERE id = p_user_id;

  IF NOT FOUND THEN RAISE EXCEPTION '目标用户不存在'; END IF;
  IF v_target.squad_member_id = 'jmh' THEN
    RAISE EXCEPTION '为防止失去管理员权限，不能取消或更改 JMH 本人的身份绑定';
  END IF;

  IF v_new_member IS NOT NULL THEN
    IF v_new_member NOT IN ('adx', 'jhm', 'csl', 'clt', 'lmz', 'lj') THEN
      RAISE EXCEPTION '无效的球友身份选项';
    END IF;
    IF EXISTS (SELECT 1 FROM public.kl_users WHERE squad_member_id = v_new_member AND id <> p_user_id) THEN
      RAISE EXCEPTION '该球友身份已被其他账号占用，请先取消原账号认领';
    END IF;
  END IF;

  UPDATE public.kl_users SET squad_member_id = v_new_member WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'id', v_target.id,
    'username', v_target.username,
    'squadMemberId', v_new_member,
    'createdAt', v_target.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.kl_admin_delete_user(
  p_token text,
  p_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
  v_target_member text;
BEGIN
  SELECT u.squad_member_id INTO v_caller
  FROM public.kl_sessions s JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS DISTINCT FROM 'jmh' THEN
    RAISE EXCEPTION '无权删除用户（仅 JMH 管理员可操作）';
  END IF;

  SELECT squad_member_id INTO v_target_member FROM public.kl_users WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION '目标用户不存在'; END IF;
  IF v_target_member = 'jmh' THEN RAISE EXCEPTION '不能删除 JMH 管理员本人账号'; END IF;

  DELETE FROM public.kl_users WHERE id = p_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.kl_admin_reset_password(
  p_token text,
  p_user_id uuid,
  p_new_password text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
BEGIN
  SELECT u.squad_member_id INTO v_caller
  FROM public.kl_sessions s JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS DISTINCT FROM 'jmh' THEN
    RAISE EXCEPTION '无权重置用户密码（仅 JMH 管理员可操作）';
  END IF;

  IF char_length(coalesce(p_new_password, '')) < 4 THEN
    RAISE EXCEPTION '新密码至少需要 4 位字符';
  END IF;

  UPDATE public.kl_users SET password_hash = crypt(p_new_password, gen_salt('bf')) WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION '目标用户不存在'; END IF;

  DELETE FROM public.kl_sessions WHERE user_id = p_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.kl_admin_list_users(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_set_user_member(text, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_delete_user(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_reset_password(text, uuid, text) TO anon, authenticated;

-- ============================================================================
-- 7 位球友自定义卡通形象云端持久化（捏脸 / 身材 / 穿搭）
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.kl_member_avatars (
  member_id text PRIMARY KEY CHECK (
    member_id IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj')
  ),
  avatar jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.kl_member_avatars ENABLE ROW LEVEL SECURITY;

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

  RETURN jsonb_build_object(
    'claimedMemberIds', v_claimed,
    'memberStats', v_stats,
    'rounds', v_rounds,
    'avatars', v_avatars
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.kl_save_avatar(
  p_token text,
  p_avatar jsonb,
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
    RAISE EXCEPTION '请先使用 7 位核心球友账号登录后再保存到云端';
  END IF;

  v_target := coalesce(NULLIF(lower(btrim(coalesce(p_target_member_id, ''))), ''), v_caller);

  IF v_target NOT IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj') THEN
    RAISE EXCEPTION '无效的球友 ID';
  END IF;

  IF v_target <> v_caller AND v_caller <> 'jmh' THEN
    RAISE EXCEPTION '只能保存自己的卡通形象（仅 JMH 队长可帮其他球友保存）';
  END IF;

  INSERT INTO public.kl_member_avatars (member_id, avatar, updated_at)
  VALUES (v_target, coalesce(p_avatar, '{}'::jsonb), now())
  ON CONFLICT (member_id) DO UPDATE SET
    avatar = EXCLUDED.avatar,
    updated_at = now();

  RETURN jsonb_build_object('memberId', v_target, 'avatar', coalesce(p_avatar, '{}'::jsonb));
END;
$$;

GRANT EXECUTE ON FUNCTION public.kl_get_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_save_avatar(text, jsonb, text) TO anon, authenticated;

-- ============================================================================
-- 18 洞小游戏各球场真实玩家 PB 排行榜（7人显示ADX等 / 非7人注册用户显示用户名 / 访客显示 访客1,2,3）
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
