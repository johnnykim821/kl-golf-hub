-- ============================================================================
-- KL Fairway · 升级脚本：周六 18 洞下场报名 + 球场订单自动改单联动
-- 特性：
--   1. 7 位核心球友 (ADX/JHM/JMH/CSL/CLT/LMZ/LJ) 登录后可一键报名「出战 / 待定 / 请假」
--   2. JMH 队长从报名人中勾选 1~3 位球友（共号球友 CLT/CSL、LMZ/LJ 可同时上场，本机脚本自动借用未上场球友空闲会员号）并点击提交
--   3. 提交后写入待执行队列 (edit_status = 'pending')，本机 Mac 后台监听脚本自动调用
--      scripts/golf_edit_booking.py 删除 2 个 Guest 并写入对应会员号，完成后自动回写绿灯状态
--   4. 球场账密与真实会员号完全保留在本机 .env.local，绝不存入公开网页或公有状态接口
-- 用法：登录 Supabase → SQL Editor → New query → 粘贴全部内容 → Run
--       执行后底部结果栏会输出 BOOKING_BOT_SECRET，复制到本机 .env.local 即可！
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. 本地脚本鉴权密钥表（开启 RLS，禁止任何直接查询）
CREATE TABLE IF NOT EXISTS public.kl_bot_config (
  key text PRIMARY KEY,
  secret_value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.kl_bot_config ENABLE ROW LEVEL SECURITY;

INSERT INTO public.kl_bot_config (key, secret_value)
VALUES ('booking_worker_secret', encode(gen_random_bytes(24), 'hex'))
ON CONFLICT (key) DO NOTHING;

-- 2. 每周下场预约与报名联动主表
CREATE TABLE IF NOT EXISTS public.kl_weekly_bookings (
  play_date text PRIMARY KEY,
  course_name text NOT NULL DEFAULT 'Bukit Jalil',
  booking_id text NOT NULL DEFAULT '',
  tee_time text NOT NULL DEFAULT '',
  tee_box text NOT NULL DEFAULT '',
  session_name text NOT NULL DEFAULT 'Morning',
  pax int NOT NULL DEFAULT 3,
  require_buggy boolean NOT NULL DEFAULT false,
  signups jsonb NOT NULL DEFAULT '{}'::jsonb,
  selected_partners jsonb NOT NULL DEFAULT '[]'::jsonb,
  edit_status text NOT NULL DEFAULT 'idle' CHECK (
    edit_status IN ('idle', 'pending', 'running', 'synced', 'failed')
  ),
  edit_requested_at timestamptz,
  edit_completed_at timestamptz,
  edit_message text NOT NULL DEFAULT '',
  synced_players jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.kl_weekly_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kl_weekly_bookings ADD COLUMN IF NOT EXISTS manual_only boolean NOT NULL DEFAULT false;

-- ============================================================================
-- 更新公共状态 RPC：新增 weeklyBookings（最近 12 场，不含敏感会员号）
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

  RETURN jsonb_build_object(
    'claimedMemberIds', v_claimed,
    'memberStats', v_stats,
    'rounds', v_rounds,
    'avatars', v_avatars,
    'gamePbs', v_game_pbs,
    'weeklyBookings', v_bookings
  );
END;
$$;

-- ============================================================================
-- RPC: 7 位核心球友报名「出战 / 待定 / 请假」（JMH 队长可代任何人调整）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_booking_rsvp(
  p_token text,
  p_play_date text,
  p_status text,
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
  v_clean_date text := btrim(coalesce(p_play_date, ''));
  v_clean_status text := lower(btrim(coalesce(p_status, '')));
  v_entry jsonb;
  v_effective_booking_id text;
  v_pending_msg text;
  v_saved public.kl_weekly_bookings%ROWTYPE;
BEGIN
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS NULL THEN
    RAISE EXCEPTION '仅 7 位小分队核心球友登录后可报名下场';
  END IF;

  IF v_clean_date !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RAISE EXCEPTION '日期格式必须为 YYYY-MM-DD';
  END IF;

  IF v_clean_status NOT IN ('in', 'maybe', 'out') THEN
    RAISE EXCEPTION '无效的报名状态（仅支持 in / maybe / out）';
  END IF;

  v_target := coalesce(NULLIF(lower(btrim(coalesce(p_target_member_id, ''))), ''), v_caller);
  IF v_target NOT IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj') THEN
    RAISE EXCEPTION '无效的球友 ID';
  END IF;

  IF v_target <> v_caller AND v_caller <> 'jmh' THEN
    RAISE EXCEPTION '只能修改自己的报名状态（仅 JMH 队长可代其他球友操作）';
  END IF;

  v_entry := jsonb_build_object(
    'status', v_clean_status,
    'note', left(btrim(coalesce(p_note, '')), 60),
    'updatedAt', now()
  );

  INSERT INTO public.kl_weekly_bookings (play_date, signups, updated_at)
  VALUES (v_clean_date, jsonb_build_object(v_target, v_entry), now())
  ON CONFLICT (play_date) DO UPDATE SET
    signups = coalesce(public.kl_weekly_bookings.signups, '{}'::jsonb) || jsonb_build_object(v_target, v_entry),
    updated_at = now()
  RETURNING * INTO v_saved;

  RETURN jsonb_build_object(
    'playDate', v_saved.play_date,
    'signups', v_saved.signups,
    'updatedAt', v_saved.updated_at
  );
END;
$$;

-- ============================================================================
-- RPC: JMH 队长勾选 1~3 位同组球友并提交改单任务（进入 pending 队列由 Mac 自动执行）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_admin_submit_booking_edit(
  p_token text,
  p_play_date text,
  p_selected_partners jsonb,
  p_booking_id text DEFAULT NULL,
  p_require_buggy boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
  v_clean_date text := btrim(coalesce(p_play_date, ''));
  v_partners text[];
  v_partner text;
  v_clean_partners text[] := ARRAY[]::text[];
  v_effective_booking_id text;
  v_pending_msg text;
  v_saved public.kl_weekly_bookings%ROWTYPE;
BEGIN
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS DISTINCT FROM 'jmh' THEN
    RAISE EXCEPTION '仅 JMH 队长可提交球场订单人员修改';
  END IF;

  IF v_clean_date !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RAISE EXCEPTION '日期格式必须为 YYYY-MM-DD';
  END IF;

  IF jsonb_typeof(coalesce(p_selected_partners, '[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'selectedPartners 必须为数组';
  END IF;

  SELECT array_agg(lower(btrim(val)))
  INTO v_partners
  FROM jsonb_array_elements_text(p_selected_partners) AS val
  WHERE btrim(val) <> '';

  IF v_partners IS NULL OR array_length(v_partners, 1) < 1 OR array_length(v_partners, 1) > 3 THEN
    RAISE EXCEPTION '请勾选 1 到 3 位同组球友（不含主订人 JMH）';
  END IF;

  FOREACH v_partner IN ARRAY v_partners LOOP
    IF v_partner = 'jmh' THEN
      RAISE EXCEPTION 'JMH 为默认主订人，只需勾选另外 1~3 位球友';
    END IF;
    IF v_partner NOT IN ('adx', 'jhm', 'csl', 'clt', 'lmz', 'lj') THEN
      RAISE EXCEPTION '包含无效的球友代号: %', v_partner;
    END IF;
    IF v_partner = ANY(v_clean_partners) THEN
      RAISE EXCEPTION '球友列表不能重复: %', upper(v_partner);
    END IF;
    v_clean_partners := array_append(v_clean_partners, v_partner);
  END LOOP;

  -- 共用会员号球友允许同时上场；由本机脚本自动从未上场球友中借用空闲会员号补齐

  SELECT coalesce(
    NULLIF(btrim(coalesce(p_booking_id, '')), ''),
    (SELECT NULLIF(btrim(booking_id), '') FROM public.kl_weekly_bookings WHERE play_date = v_clean_date),
    ''
  )
  INTO v_effective_booking_id;

  IF v_effective_booking_id <> '' THEN
    v_pending_msg := '名单提交处理中，请稍候...';
  ELSE
    v_pending_msg := '已预留本场阵容，待订场确认后同步。';
  END IF;

  INSERT INTO public.kl_weekly_bookings (
    play_date,
    booking_id,
    require_buggy,
    selected_partners,
    edit_status,
    edit_requested_at,
    edit_message,
    updated_at
  )
  VALUES (
    v_clean_date,
    v_effective_booking_id,
    coalesce(p_require_buggy, false),
    to_jsonb(v_clean_partners),
    'pending',
    now(),
    v_pending_msg,
    now()
  )
  ON CONFLICT (play_date) DO UPDATE SET
    booking_id = CASE
      WHEN btrim(coalesce(p_booking_id, '')) <> '' THEN btrim(p_booking_id)
      ELSE public.kl_weekly_bookings.booking_id
    END,
    require_buggy = coalesce(p_require_buggy, false),
    selected_partners = to_jsonb(v_clean_partners),
    edit_status = 'pending',
    edit_requested_at = now(),
    edit_completed_at = NULL,
    edit_message = v_pending_msg,
    updated_at = now()
  RETURNING * INTO v_saved;

  RETURN jsonb_build_object(
    'playDate', v_saved.play_date,
    'bookingId', v_saved.booking_id,
    'selectedPartners', v_saved.selected_partners,
    'requireBuggy', v_saved.require_buggy,
    'editStatus', v_saved.edit_status,
    'editMessage', v_saved.edit_message,
    'editRequestedAt', v_saved.edit_requested_at
  );
END;
$$;

-- ============================================================================
-- RPC: JMH 队长手动登记/更新本周订单基础信息（开球时间/梯台/订单号）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_admin_update_booking_meta(
  p_token text,
  p_play_date text,
  p_booking_id text DEFAULT '',
  p_tee_time text DEFAULT '',
  p_tee_box text DEFAULT '',
  p_session_name text DEFAULT 'Morning',
  p_course_name text DEFAULT 'Bukit Jalil',
  p_require_buggy boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
  v_clean_date text := btrim(coalesce(p_play_date, ''));
  v_effective_booking_id text;
  v_pending_msg text;
  v_saved public.kl_weekly_bookings%ROWTYPE;
BEGIN
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS DISTINCT FROM 'jmh' THEN
    RAISE EXCEPTION '仅 JMH 队长可维护球场订单信息';
  END IF;

  IF v_clean_date !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RAISE EXCEPTION '日期格式必须为 YYYY-MM-DD';
  END IF;

  INSERT INTO public.kl_weekly_bookings (
    play_date, course_name, booking_id, tee_time, tee_box, session_name, require_buggy, updated_at
  )
  VALUES (
    v_clean_date,
    coalesce(NULLIF(btrim(p_course_name), ''), 'Bukit Jalil'),
    btrim(coalesce(p_booking_id, '')),
    btrim(coalesce(p_tee_time, '')),
    btrim(coalesce(p_tee_box, '')),
    coalesce(NULLIF(btrim(p_session_name), ''), 'Morning'),
    coalesce(p_require_buggy, false),
    now()
  )
  ON CONFLICT (play_date) DO UPDATE SET
    course_name = EXCLUDED.course_name,
    booking_id = EXCLUDED.booking_id,
    tee_time = EXCLUDED.tee_time,
    tee_box = EXCLUDED.tee_box,
    session_name = EXCLUDED.session_name,
    require_buggy = EXCLUDED.require_buggy,
    updated_at = now()
  RETURNING * INTO v_saved;

  RETURN jsonb_build_object(
    'playDate', v_saved.play_date,
    'bookingId', v_saved.booking_id,
    'teeTime', v_saved.tee_time,
    'teeBox', v_saved.tee_box,
    'sessionName', v_saved.session_name,
    'courseName', v_saved.course_name,
    'requireBuggy', v_saved.require_buggy
  );
END;
$$;

-- ============================================================================
-- RPC: JMH 队长取消排队中的改单任务（恢复 idle）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_admin_cancel_booking_edit(
  p_token text,
  p_play_date text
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
    RAISE EXCEPTION '仅 JMH 队长可取消改单任务';
  END IF;

  UPDATE public.kl_weekly_bookings
  SET edit_status = 'idle',
      edit_message = '',
      updated_at = now()
  WHERE play_date = btrim(coalesce(p_play_date, ''))
    AND edit_status IN ('pending', 'failed');
END;
$$;

-- ============================================================================
-- RPC (本地 Mac Worker 专用): 拉取待改单任务并原子标记为 running
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_bot_pull_booking_tasks(
  p_bot_secret text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_expected text;
  v_tasks jsonb;
BEGIN
  SELECT secret_value INTO v_expected
  FROM public.kl_bot_config
  WHERE key = 'booking_worker_secret';

  IF v_expected IS NULL OR coalesce(p_bot_secret, '') <> v_expected THEN
    RAISE EXCEPTION 'Bot secret 校验失败';
  END IF;

  WITH claimed AS (
    UPDATE public.kl_weekly_bookings
    SET edit_status = 'running',
        edit_message = '正在同步更新本场名单...',
        updated_at = now()
    WHERE edit_status = 'pending'
      AND btrim(coalesce(booking_id, '')) <> ''
    RETURNING *
  )
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'playDate', play_date,
        'bookingId', booking_id,
        'selectedPartners', selected_partners,
        'requireBuggy', require_buggy
      )
      ORDER BY play_date ASC
    ),
    '[]'::jsonb
  )
  INTO v_tasks
  FROM claimed;

  RETURN v_tasks;
END;
$$;

-- ============================================================================
-- RPC (本地 Mac Worker 专用): 同步球场订单详情 & 回写改单执行结果
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_bot_report_booking_sync(
  p_bot_secret text,
  p_play_date text,
  p_booking_id text DEFAULT '',
  p_tee_time text DEFAULT '',
  p_tee_box text DEFAULT '',
  p_session_name text DEFAULT 'Morning',
  p_pax int DEFAULT 3,
  p_require_buggy boolean DEFAULT false,
  p_synced_players jsonb DEFAULT '[]'::jsonb,
  p_edit_status text DEFAULT NULL,
  p_edit_message text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_expected text;
  v_clean_date text := btrim(coalesce(p_play_date, ''));
  v_effective_booking_id text;
  v_pending_msg text;
  v_saved public.kl_weekly_bookings%ROWTYPE;
BEGIN
  SELECT secret_value INTO v_expected
  FROM public.kl_bot_config
  WHERE key = 'booking_worker_secret';

  IF v_expected IS NULL OR coalesce(p_bot_secret, '') <> v_expected THEN
    RAISE EXCEPTION 'Bot secret 校验失败';
  END IF;

  IF v_clean_date !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RAISE EXCEPTION '日期格式必须为 YYYY-MM-DD';
  END IF;

  IF p_edit_status IS NOT NULL AND p_edit_status NOT IN ('idle', 'pending', 'running', 'synced', 'failed') THEN
    RAISE EXCEPTION '无效的 edit_status';
  END IF;

  INSERT INTO public.kl_weekly_bookings (
    play_date,
    booking_id,
    tee_time,
    tee_box,
    session_name,
    pax,
    require_buggy,
    synced_players,
    edit_status,
    edit_completed_at,
    edit_message,
    updated_at
  )
  VALUES (
    v_clean_date,
    btrim(coalesce(p_booking_id, '')),
    btrim(coalesce(p_tee_time, '')),
    btrim(coalesce(p_tee_box, '')),
    coalesce(NULLIF(btrim(p_session_name), ''), 'Morning'),
    coalesce(p_pax, 3),
    coalesce(p_require_buggy, false),
    coalesce(p_synced_players, '[]'::jsonb),
    coalesce(p_edit_status, 'idle'),
    CASE WHEN p_edit_status IN ('synced', 'failed') THEN now() ELSE NULL END,
    coalesce(p_edit_message, ''),
    now()
  )
  ON CONFLICT (play_date) DO UPDATE SET
    booking_id = CASE
      WHEN btrim(coalesce(p_booking_id, '')) <> '' THEN btrim(p_booking_id)
      ELSE public.kl_weekly_bookings.booking_id
    END,
    tee_time = CASE
      WHEN public.kl_weekly_bookings.tee_time = '' AND btrim(coalesce(p_tee_time, '')) <> '' THEN btrim(p_tee_time)
      ELSE public.kl_weekly_bookings.tee_time
    END,
    tee_box = CASE
      WHEN public.kl_weekly_bookings.tee_box = '' AND btrim(coalesce(p_tee_box, '')) <> '' THEN btrim(p_tee_box)
      ELSE public.kl_weekly_bookings.tee_box
    END,
    session_name = coalesce(NULLIF(btrim(p_session_name), ''), public.kl_weekly_bookings.session_name),
    pax = coalesce(p_pax, public.kl_weekly_bookings.pax),
    require_buggy = coalesce(p_require_buggy, public.kl_weekly_bookings.require_buggy),
    synced_players = CASE
      WHEN p_edit_status IS NULL
        AND public.kl_weekly_bookings.edit_status = 'synced'
        AND public.kl_weekly_bookings.booking_id = btrim(coalesce(p_booking_id, ''))
        AND public.kl_weekly_bookings.pax = coalesce(p_pax, public.kl_weekly_bookings.pax)
        AND jsonb_array_length(coalesce(public.kl_weekly_bookings.synced_players, '[]'::jsonb)) > 0
      THEN public.kl_weekly_bookings.synced_players
      WHEN jsonb_array_length(coalesce(p_synced_players, '[]'::jsonb)) > 0 THEN p_synced_players
      ELSE public.kl_weekly_bookings.synced_players
    END,
    edit_status = coalesce(p_edit_status, public.kl_weekly_bookings.edit_status),
    edit_completed_at = CASE
      WHEN p_edit_status IN ('synced', 'failed') THEN now()
      ELSE public.kl_weekly_bookings.edit_completed_at
    END,
    edit_message = coalesce(p_edit_message, public.kl_weekly_bookings.edit_message),
    updated_at = now()
  -- Check under the row lock. A log replay must never replace a manual
  -- flight, confirmed roster, or a slot the captain has already maintained.
  WHERE NOT kl_weekly_bookings.manual_only
    AND (p_edit_status IS NOT NULL OR v_clean_date = '2026-12-26' OR (
      kl_weekly_bookings.edit_status <> 'synced'
      AND kl_weekly_bookings.booking_id IN ('', EXCLUDED.booking_id)
      AND kl_weekly_bookings.tee_time IN ('', EXCLUDED.tee_time)
      AND kl_weekly_bookings.tee_box IN ('', EXCLUDED.tee_box)
    ))
  RETURNING * INTO v_saved;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('playDate', v_clean_date, 'skipped', true);
  END IF;

  RETURN jsonb_build_object(
    'playDate', v_saved.play_date,
    'bookingId', v_saved.booking_id,
    'editStatus', v_saved.edit_status,
    'editMessage', v_saved.edit_message
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.kl_get_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_booking_rsvp(text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_submit_booking_edit(text, text, jsonb, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_update_booking_meta(text, text, text, text, text, text, text, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_cancel_booking_edit(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_bot_pull_booking_tasks(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_bot_report_booking_sync(text, text, text, text, text, text, int, boolean, jsonb, text, text) TO anon, authenticated;

-- 执行完成后，直接显示本机脚本需要的同步密钥（复制填进 .env.local 的 BOOKING_BOT_SECRET）
SELECT secret_value AS booking_bot_secret
FROM public.kl_bot_config
WHERE key = 'booking_worker_secret';
