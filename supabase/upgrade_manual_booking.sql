-- ============================================================================
-- KL Fairway · 升级脚本：外部/他人订场模式（仅更新网站展示，不触发球场自动改单）
-- 功能：
--   1. kl_weekly_bookings 新增 manual_only boolean 字段（默认 false，兼容既有全部自动改单订单）
--   2. 管理员在「订单信息」开启外部订场模式后：
--      - 保存时间/发球台/球场时自动清理历史待改单或报错状态；若为临时加场且已填开球时间，同步更新加场状态为 booked
--      - 下面选人支持从全部 7 位核心球友中自由勾选 1~4 人（不强制包含 JMH）
--      - 提交后直接置为 edit_status = 'synced' 并写入展示名单，绝不进入 pending 队列、不触发 Mac 改单脚本
--   3. 同步更新 kl_get_state / kl_bot_pull_booking_tasks / kl_club_hub / kl_toggle_event_cheer，
--      确保外部订场模式下的预测名单、助威权限与工单隔离全部一致
-- 用法：登录 Supabase → SQL Editor → New query → 粘贴全部内容 → Run
-- ============================================================================

BEGIN;

ALTER TABLE public.kl_weekly_bookings
  ADD COLUMN IF NOT EXISTS manual_only boolean NOT NULL DEFAULT false;

-- ============================================================================
-- RPC 1: 公共状态 kl_get_state() — 保留全部既有字段并补出 manualOnly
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
        'manualOnly', coalesce(manual_only, false),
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

-- ============================================================================
-- RPC 2: JMH 队长更新订单基础信息（支持显式切换外部订场模式 manual_only）
-- ============================================================================
DROP FUNCTION IF EXISTS public.kl_admin_update_booking_meta(text, text, text, text, text, text, text, boolean);
DROP FUNCTION IF EXISTS public.kl_admin_update_booking_meta(text, text, text, text, text, text, text, boolean, boolean);

CREATE OR REPLACE FUNCTION public.kl_admin_update_booking_meta(
  p_token text,
  p_play_date text,
  p_booking_id text DEFAULT '',
  p_tee_time text DEFAULT '',
  p_tee_box text DEFAULT '',
  p_session_name text DEFAULT 'Morning',
  p_course_name text DEFAULT 'Bukit Jalil',
  p_require_buggy boolean DEFAULT false,
  p_manual_only boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
  v_clean_date text := btrim(coalesce(p_play_date, ''));
  v_clean_tee text := btrim(coalesce(p_tee_time, ''));
  v_clean_box text := btrim(coalesce(p_tee_box, ''));
  v_clean_bid text := btrim(coalesce(p_booking_id, ''));
  v_existing public.kl_weekly_bookings%ROWTYPE;
  v_has_existing boolean := false;
  v_next_manual boolean;
  v_mode_changed boolean := false;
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

  SELECT *
  INTO v_existing
  FROM public.kl_weekly_bookings
  WHERE play_date = v_clean_date;
  v_has_existing := FOUND;

  v_next_manual := coalesce(
    p_manual_only,
    CASE WHEN v_has_existing THEN coalesce(v_existing.manual_only, false) ELSE false END
  );
  v_mode_changed := v_has_existing AND (coalesce(v_existing.manual_only, false) IS DISTINCT FROM v_next_manual);

  INSERT INTO public.kl_weekly_bookings (
    play_date, course_name, booking_id, tee_time, tee_box, session_name, require_buggy, manual_only, updated_at
  )
  VALUES (
    v_clean_date,
    coalesce(NULLIF(btrim(p_course_name), ''), 'Bukit Jalil'),
    v_clean_bid,
    v_clean_tee,
    v_clean_box,
    coalesce(NULLIF(btrim(p_session_name), ''), 'Morning'),
    coalesce(p_require_buggy, false),
    v_next_manual,
    now()
  )
  ON CONFLICT (play_date) DO UPDATE SET
    course_name = EXCLUDED.course_name,
    booking_id = EXCLUDED.booking_id,
    tee_time = EXCLUDED.tee_time,
    tee_box = EXCLUDED.tee_box,
    session_name = EXCLUDED.session_name,
    require_buggy = EXCLUDED.require_buggy,
    manual_only = EXCLUDED.manual_only,
    selected_partners = CASE
      WHEN v_mode_changed THEN '[]'::jsonb
      ELSE public.kl_weekly_bookings.selected_partners
    END,
    synced_players = CASE
      WHEN v_mode_changed THEN '[]'::jsonb
      ELSE public.kl_weekly_bookings.synced_players
    END,
    edit_status = CASE
      WHEN v_mode_changed THEN 'idle'
      WHEN EXCLUDED.manual_only AND public.kl_weekly_bookings.edit_status IN ('pending', 'running', 'failed') THEN 'idle'
      ELSE public.kl_weekly_bookings.edit_status
    END,
    edit_completed_at = CASE
      WHEN v_mode_changed THEN NULL
      WHEN EXCLUDED.manual_only AND public.kl_weekly_bookings.edit_status IN ('pending', 'running', 'failed') THEN NULL
      ELSE public.kl_weekly_bookings.edit_completed_at
    END,
    edit_message = CASE
      WHEN v_mode_changed THEN ''
      WHEN EXCLUDED.manual_only AND public.kl_weekly_bookings.edit_status IN ('pending', 'running', 'failed') THEN ''
      ELSE public.kl_weekly_bookings.edit_message
    END,
    updated_at = now()
  RETURNING * INTO v_saved;

  -- 若为非周六临时加场且在外部订场模式下已填开球时间，同步更新加场状态并停止尚未开始的自动抢位
  IF v_next_manual AND v_clean_tee <> '' AND to_regclass('public.kl_extra_rounds') IS NOT NULL THEN
    UPDATE public.kl_extra_rounds
    SET status = 'booked',
        updated = now()
    WHERE day = v_clean_date::date
      AND status IN ('pending', 'scheduled', 'failed', 'uncertain');
  END IF;

  RETURN jsonb_build_object(
    'playDate', v_saved.play_date,
    'bookingId', v_saved.booking_id,
    'teeTime', v_saved.tee_time,
    'teeBox', v_saved.tee_box,
    'sessionName', v_saved.session_name,
    'courseName', v_saved.course_name,
    'requireBuggy', v_saved.require_buggy,
    'manualOnly', coalesce(v_saved.manual_only, false)
  );
END;
$$;

-- ============================================================================
-- RPC 3: JMH 队长提交阵容（自动改单模式进入 pending；外部订场模式 1~4 人直落 synced）
-- ============================================================================
DROP FUNCTION IF EXISTS public.kl_admin_submit_booking_edit(text, text, jsonb, text, boolean);
DROP FUNCTION IF EXISTS public.kl_admin_submit_booking_edit(text, text, jsonb, text, boolean, boolean);

CREATE OR REPLACE FUNCTION public.kl_admin_submit_booking_edit(
  p_token text,
  p_play_date text,
  p_selected_partners jsonb,
  p_booking_id text DEFAULT NULL,
  p_require_buggy boolean DEFAULT false,
  p_manual_only boolean DEFAULT NULL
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
  v_existing_manual boolean := false;
  v_manual_only boolean := false;
  v_pending_msg text;
  v_synced_players jsonb := '[]'::jsonb;
  v_upper_names text[] := ARRAY[]::text[];
  v_idx int := 0;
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

  SELECT coalesce(manual_only, false)
  INTO v_existing_manual
  FROM public.kl_weekly_bookings
  WHERE play_date = v_clean_date;

  v_manual_only := coalesce(p_manual_only, v_existing_manual, false);

  SELECT array_agg(lower(btrim(val)))
  INTO v_partners
  FROM jsonb_array_elements_text(p_selected_partners) AS val
  WHERE btrim(val) <> '';

  IF v_manual_only THEN
    IF v_partners IS NULL OR array_length(v_partners, 1) < 1 OR array_length(v_partners, 1) > 4 THEN
      RAISE EXCEPTION '外部订场模式请从 7 位核心球友中勾选 1 到 4 位上场球友';
    END IF;

    FOREACH v_partner IN ARRAY v_partners LOOP
      IF v_partner NOT IN ('jmh', 'adx', 'jhm', 'csl', 'clt', 'lmz', 'lj') THEN
        RAISE EXCEPTION '包含无效的球友代号: %', v_partner;
      END IF;
      IF v_partner = ANY(v_clean_partners) THEN
        RAISE EXCEPTION '球友列表不能重复: %', upper(v_partner);
      END IF;
      v_clean_partners := array_append(v_clean_partners, v_partner);
      v_upper_names := array_append(v_upper_names, upper(v_partner));
      v_idx := v_idx + 1;
      v_synced_players := v_synced_players || jsonb_build_array(
        jsonb_build_object(
          'counter', v_idx,
          'guestType', 'Member',
          'name', upper(v_partner),
          'squadMemberId', v_partner
        )
      );
    END LOOP;

    v_pending_msg := '✅ 已登记本场名单（外部订场 · 仅网站展示）：' || array_to_string(v_upper_names, ' / ');

    INSERT INTO public.kl_weekly_bookings (
      play_date,
      booking_id,
      pax,
      require_buggy,
      manual_only,
      selected_partners,
      synced_players,
      edit_status,
      edit_requested_at,
      edit_completed_at,
      edit_message,
      updated_at
    )
    VALUES (
      v_clean_date,
      btrim(coalesce(p_booking_id, '')),
      array_length(v_clean_partners, 1),
      coalesce(p_require_buggy, false),
      true,
      to_jsonb(v_clean_partners),
      v_synced_players,
      'synced',
      now(),
      now(),
      v_pending_msg,
      now()
    )
    ON CONFLICT (play_date) DO UPDATE SET
      booking_id = CASE
        WHEN p_booking_id IS NOT NULL AND btrim(p_booking_id) <> '' THEN btrim(p_booking_id)
        ELSE public.kl_weekly_bookings.booking_id
      END,
      pax = array_length(v_clean_partners, 1),
      require_buggy = coalesce(p_require_buggy, false),
      manual_only = true,
      selected_partners = to_jsonb(v_clean_partners),
      synced_players = v_synced_players,
      edit_status = 'synced',
      edit_requested_at = now(),
      edit_completed_at = now(),
      edit_message = v_pending_msg,
      updated_at = now()
    RETURNING * INTO v_saved;
  ELSE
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
      manual_only,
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
      false,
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
      manual_only = false,
      selected_partners = to_jsonb(v_clean_partners),
      edit_status = 'pending',
      edit_requested_at = now(),
      edit_completed_at = NULL,
      edit_message = v_pending_msg,
      updated_at = now()
    RETURNING * INTO v_saved;
  END IF;

  RETURN jsonb_build_object(
    'playDate', v_saved.play_date,
    'bookingId', v_saved.booking_id,
    'selectedPartners', v_saved.selected_partners,
    'requireBuggy', v_saved.require_buggy,
    'manualOnly', coalesce(v_saved.manual_only, false),
    'editStatus', v_saved.edit_status,
    'editMessage', v_saved.edit_message,
    'editRequestedAt', v_saved.edit_requested_at
  );
END;
$$;

-- ============================================================================
-- RPC 4: 本机 Worker 拉取改单任务 — 严禁领取 manual_only = true 的外部订场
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
      AND NOT coalesce(manual_only, false)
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
-- RPC 5: 趣味预测 kl_club_hub() — 外部订场模式下按实际阵容校验，不强制拼接 JMH
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_club_hub(
  p_token text default '', p_day date default null, p_pick text default null,
  p_course text default null, p_holes int default null, p_score int default null
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  actor uuid;
  local_now timestamp := clock_timestamp() AT TIME ZONE 'Asia/Kuala_Lumpur';
  monday date := date_trunc('week', local_now)::date;
  closing timestamp;
  lineup jsonb;
  tee text;
  is_manual boolean := false;
BEGIN
  SELECT user_id INTO actor FROM public.kl_sessions WHERE token = nullif(p_token, '');
  IF actor IS NULL AND (p_day IS NOT NULL OR p_course IS NOT NULL OR p_score IS NOT NULL) THEN
    RAISE EXCEPTION '请先登录后再参加。';
  END IF;
  IF p_day IS NOT NULL THEN
    IF p_pick IS NULL OR p_course IS NOT NULL OR p_score IS NULL OR p_score NOT BETWEEN 50 AND 190 THEN
      RAISE EXCEPTION '请核对预测球友和杆数。';
    END IF;
    IF p_day = monday + 5 THEN
      IF EXISTS (SELECT FROM public.kl_skipped_saturdays WHERE day = p_day) THEN
        RAISE EXCEPTION '本周六休战，请刷新预测。';
      END IF;
    ELSE
      PERFORM 1 FROM public.kl_extra_rounds g WHERE g.day = p_day
        AND g.status IN ('manual', 'booked') FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION '加场已取消或订场未确认，请刷新预测。'; END IF;
    END IF;
    IF p_day = date '2026-12-26' THEN
      lineup := '["adx","jhm","jmh","clt","csl","lmz"]'::jsonb;
      closing := p_day + time '07:33';
    ELSE
      SELECT selected_partners, tee_time, coalesce(manual_only, false)
        INTO lineup, tee, is_manual
        FROM public.kl_weekly_bookings
        WHERE play_date = to_char(p_day, 'YYYY-MM-DD') AND edit_status = 'synced' FOR SHARE;
      IF lineup IS NULL OR jsonb_array_length(lineup) = 0 THEN
        RAISE EXCEPTION '等待本场阵容确认。';
      END IF;
      IF NOT is_manual THEN
        lineup := lineup || '["jmh"]'::jsonb;
      END IF;
      IF tee IS NULL OR tee !~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$' THEN
        RAISE EXCEPTION '等待开球时间确认。';
      END IF;
      closing := p_day + tee::time;
    END IF;
    local_now := clock_timestamp() AT TIME ZONE 'Asia/Kuala_Lumpur';
    IF NOT (lineup ? p_pick) OR local_now >= closing THEN
      RAISE EXCEPTION '预测已截止或选手不在本场名单中。';
    END IF;
    INSERT INTO public.kl_fun_picks VALUES (p_day, actor, p_pick, p_score, closing)
      ON CONFLICT (day, player) DO UPDATE SET pick = excluded.pick, total = excluded.total, cutoff = excluded.cutoff;
  ELSIF p_course IS NOT NULL THEN
    IF p_course NOT IN ('bukit-jalil', 'klgcc', 'the-mines') THEN RAISE EXCEPTION '无效球场'; END IF;
    INSERT INTO public.kl_weekly_game VALUES (monday, actor, p_course, p_holes, p_score)
      ON CONFLICT (week, player, course, holes) DO UPDATE SET total = least(kl_weekly_game.total, excluded.total);
  END IF;
  RETURN jsonb_build_object(
    'week', monday, 'now', local_now, 'predictionVersion', 2,
    'games', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'week', g.week, 'course', g.course, 'holes', g.holes, 'total', g.total,
      'name', coalesce(upper(u.squad_member_id), '@' || u.username), 'me', coalesce(g.player = actor, false)))
      FROM public.kl_weekly_game g JOIN public.kl_users u ON g.player = u.id WHERE g.week >= monday - 77), '[]'::jsonb),
    'picks', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'day', p.day, 'pick', p.pick, 'total', p.total, 'title', g.title,
      'name', coalesce(upper(u.squad_member_id), '@' || u.username), 'me', coalesce(p.player = actor, false)))
      FROM public.kl_fun_picks p JOIN public.kl_users u ON p.player = u.id
      LEFT JOIN public.kl_extra_rounds g ON g.day = p.day
      LEFT JOIN public.kl_weekly_bookings b ON b.play_date = to_char(p.day, 'YYYY-MM-DD')
      WHERE p.day >= monday - 77
        AND NOT EXISTS (SELECT FROM public.kl_skipped_saturdays s WHERE s.day = p.day)
        AND (extract(isodow FROM p.day) = 6 OR g.status IN ('manual', 'booked'))
        AND (p.player = actor OR local_now >= CASE
          WHEN p.day <> date '2026-12-26' AND b.tee_time ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$'
            THEN p.day + b.tee_time::time ELSE p.cutoff END)), '[]'::jsonb)
  );
END;
$$;

-- ============================================================================
-- RPC 6: 赛事点赞助威 kl_toggle_event_cheer() — 外部订场模式下 JMH 未出场也可助威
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
  v_play_date text;
  v_booking record;
  v_my_booking_status text;
  v_has_locked_lineup boolean := false;
  v_is_in_lineup boolean := false;
  v_my_masters_status text;
BEGIN
  IF NULLIF(btrim(coalesce(p_token, '')), '') IS NULL THEN
    RAISE EXCEPTION '请先登录后再为参赛球友点赞助威';
  END IF;

  SELECT u.id, u.username, u.squad_member_id
  INTO v_user
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF NOT FOUND THEN
    RAISE EXCEPTION '登录状态已失效，请重新登录';
  END IF;

  IF char_length(v_event_key) < 3 THEN
    RAISE EXCEPTION '无效的赛事标识';
  END IF;

  IF v_target NOT IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj') THEN
    RAISE EXCEPTION '无效的参赛球友代码';
  END IF;

  IF v_user.squad_member_id IS NOT NULL THEN
    IF v_user.squad_member_id = v_target THEN
      RAISE EXCEPTION '不能给自己点赞助威，把加油送给参赛队友吧！';
    END IF;

    IF v_event_key LIKE 'booking:%' THEN
      v_play_date := substr(v_event_key, 9);
      SELECT signups, selected_partners, coalesce(manual_only, false) AS manual_only
      INTO v_booking
      FROM public.kl_weekly_bookings
      WHERE play_date = v_play_date;

      IF FOUND THEN
        v_my_booking_status := lower(coalesce(v_booking.signups -> v_user.squad_member_id ->> 'status', ''));
        v_has_locked_lineup := jsonb_array_length(coalesce(v_booking.selected_partners, '[]'::jsonb)) > 0;
        v_is_in_lineup := (
          (NOT v_booking.manual_only AND v_user.squad_member_id = 'jmh')
          OR coalesce(v_booking.selected_partners, '[]'::jsonb) ? v_user.squad_member_id
        );
      ELSE
        v_my_booking_status := '';
        v_has_locked_lineup := false;
        v_is_in_lineup := false;
      END IF;

      IF NOT (
        v_my_booking_status = 'out'
        OR (v_has_locked_lineup AND NOT v_is_in_lineup AND v_my_booking_status <> 'in')
      ) THEN
        RAISE EXCEPTION '周六球赛仅限非 7 位核心球友，或本场不参加（已点「请假」/未入选阵容）的核心球友点赞助威';
      END IF;

    ELSIF v_event_key = 'masters-2026' THEN
      SELECT status
      INTO v_my_masters_status
      FROM public.kl_masters_signups
      WHERE event_id = 'masters-2026'
        AND member_id = v_user.squad_member_id;

      IF coalesce(v_my_masters_status, '') <> 'out' THEN
        RAISE EXCEPTION '年终大赛点赞助威仅限非 7 位核心球友，或已选择「遗憾缺席」不参赛的核心球友使用';
      END IF;
    ELSE
      RAISE EXCEPTION '仅非 7 位核心球友或本场不参加的球友可以点赞助威';
    END IF;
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

GRANT EXECUTE ON FUNCTION public.kl_get_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_update_booking_meta(text, text, text, text, text, text, text, boolean, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_admin_submit_booking_edit(text, text, jsonb, text, boolean, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_bot_pull_booking_tasks(text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.kl_club_hub(text, date, text, text, int, int) FROM public;
GRANT EXECUTE ON FUNCTION public.kl_club_hub(text, date, text, text, int, int) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_toggle_event_cheer(text, text, text, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
