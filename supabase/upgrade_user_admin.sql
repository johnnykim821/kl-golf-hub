-- ============================================================================
-- KL Fairway · 升级脚本：新增仅 JMH 管理员可用的用户管理 RPC
-- 功能：查看全部注册用户、取消认领/改绑身份、重置密码、删除用户
-- 用法：登录 Supabase → SQL Editor → New query → 粘贴全部内容 → Run
-- ============================================================================

-- 1. 列出所有注册用户（绝不返回密码哈希）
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
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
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

-- 2. 取消认领或重新绑定某个用户的 7 人球友身份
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
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS DISTINCT FROM 'jmh' THEN
    RAISE EXCEPTION '无权修改用户认领状态（仅 JMH 管理员可操作）';
  END IF;

  SELECT id, username, squad_member_id, created_at
  INTO v_target
  FROM public.kl_users
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '目标用户不存在';
  END IF;

  IF v_target.squad_member_id = 'jmh' THEN
    RAISE EXCEPTION '为防止失去管理员权限，不能取消或更改 JMH 本人的身份绑定';
  END IF;

  IF v_new_member IS NOT NULL THEN
    IF v_new_member NOT IN ('adx', 'jhm', 'csl', 'clt', 'lmz', 'lj') THEN
      RAISE EXCEPTION '无效的球友身份选项';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.kl_users
      WHERE squad_member_id = v_new_member AND id <> p_user_id
    ) THEN
      RAISE EXCEPTION '该球友身份已被其他账号占用，请先取消原账号认领';
    END IF;
  END IF;

  UPDATE public.kl_users
  SET squad_member_id = v_new_member
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'id', v_target.id,
    'username', v_target.username,
    'squadMemberId', v_new_member,
    'createdAt', v_target.created_at
  );
END;
$$;

-- 3. 删除指定注册用户（自动级联清理登录会话并释放球友认领位）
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
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS DISTINCT FROM 'jmh' THEN
    RAISE EXCEPTION '无权删除用户（仅 JMH 管理员可操作）';
  END IF;

  SELECT squad_member_id INTO v_target_member FROM public.kl_users WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION '目标用户不存在';
  END IF;

  IF v_target_member = 'jmh' THEN
    RAISE EXCEPTION '不能删除 JMH 管理员本人账号';
  END IF;

  DELETE FROM public.kl_users WHERE id = p_user_id;
END;
$$;

-- 4. 管理员为忘记密码的球友重置密码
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
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS DISTINCT FROM 'jmh' THEN
    RAISE EXCEPTION '无权重置用户密码（仅 JMH 管理员可操作）';
  END IF;

  IF char_length(coalesce(p_new_password, '')) < 4 THEN
    RAISE EXCEPTION '新密码至少需要 4 位字符';
  END IF;

  UPDATE public.kl_users
  SET password_hash = crypt(p_new_password, gen_salt('bf'))
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION '目标用户不存在';
  END IF;

  DELETE FROM public.kl_sessions WHERE user_id = p_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.kl_admin_list_users(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_set_user_member(text, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_delete_user(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_reset_password(text, uuid, text) TO anon, authenticated;
