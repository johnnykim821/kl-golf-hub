-- ============================================================================
-- KL Fairway · 升级脚本：赛事助威应援 + 年终大赛 1对1 独家押注 & 晚饭局 + 赛前 2 天自动锁定
-- 特性：
--   1. 点赞助威（周六球赛 & 年终大赛）：
--      - 允许：非 7 位核心球友的已注册账号 + 本场不参加（请假/遗憾缺席/未入选已锁阵容）的核心球友
--      - 禁止：本场参赛球友点赞助威、禁止给自己点赞
--   2. 年终大赛 1对1 独家押注 & 晚饭局（kl_masters_bets）：
--      - 允许：非 7 位核心球友的已注册账号 + 年终大赛选择「遗憾缺席 (out)」的核心球友
--      - 只能押注已「确认参赛 (in)」的球友，且数据库级双重唯一约束：
--        * 每位押注者只能押注 1 位参赛球友 (UNIQUE event_id, bettor_user_id)
--        * 每位参赛球友只能被押注 1 次 (UNIQUE event_id, target_member_id)
--      - 押注人分享所押球友的奖励与惩罚；想参加大赛当天晚饭局即可选择押注
--   3. 赛前 2 天自动锁定停止（MYT 马来西亚时间 UTC+8）：
--      - 按大赛官方敲定日期（若未敲定则按当前投票领先日期）前 2 天 00:00 MYT 自动锁定
--      - 锁定后自动停止「大赛各项选项匿名投票」与「大赛押注/取消押注」
--   4. 报名联动防脏数据：
--      - 核心球友若从「缺席」改为「确认参赛」，自动清理其在大赛的押注与助威，释放名额
--      - 核心球友若从「参赛」改为「缺席」，自动释放押在他身上的押注，让押注人可改选其他参赛者
-- 用法：登录 Supabase → SQL Editor → New query → 粘贴全部内容 → Run（幂等，可重复执行）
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

-- 2. 年终总决赛 1对1 独家押注 & 晚饭局表
CREATE TABLE IF NOT EXISTS public.kl_masters_bets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL DEFAULT 'masters-2026',
  bettor_user_id uuid NOT NULL REFERENCES public.kl_users(id) ON DELETE CASCADE,
  bettor_username text NOT NULL,
  bettor_member_id text CHECK (
    bettor_member_id IS NULL OR
    bettor_member_id IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj')
  ),
  target_member_id text NOT NULL CHECK (
    target_member_id IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj')
  ),
  join_dinner boolean NOT NULL DEFAULT true,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, bettor_user_id),
  UNIQUE (event_id, target_member_id)
);

CREATE INDEX IF NOT EXISTS idx_kl_masters_bets_event_updated
  ON public.kl_masters_bets (event_id, updated_at DESC);

ALTER TABLE public.kl_masters_bets ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 辅助函数 1：计算年终大赛赛前 2 天自动锁定状态（按 MYT Asia/Kuala_Lumpur 日历）
--   优先使用官方敲定的 final_date；若尚未敲定，则回退使用有效投票领先日期
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_masters_get_lock_info(
  p_event_id text DEFAULT 'masters-2026'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_final_date text := '';
  v_top_date text := '';
  v_effective_str text := '';
  v_source text := 'none';
  v_effective_date date;
  v_lock_date date;
  v_today_myt date := (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date;
  v_is_locked boolean := false;
  v_days_until_lock int := NULL;
BEGIN
  SELECT btrim(coalesce(final_date, ''))
  INTO v_final_date
  FROM public.kl_masters_config
  WHERE event_id = p_event_id;

  IF v_final_date ~ '^\d{4}-\d{2}-\d{2}$' THEN
    v_effective_str := v_final_date;
    v_source := 'official';
  ELSE
    SELECT d
    INTO v_top_date
    FROM (
      SELECT d, count(*)::int AS cnt
      FROM public.kl_masters_ballots b,
           jsonb_array_elements_text(coalesce(b.dates, '[]'::jsonb)) AS d
      WHERE b.event_id = p_event_id
        AND d ~ '^\d{4}-\d{2}-\d{2}$'
        AND jsonb_array_length(coalesce(b.dates, '[]'::jsonb)) >= 1
        AND jsonb_array_length(coalesce(b.formats, '[]'::jsonb)) >= 1
        AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
        AND (
          NOT (coalesce(b.formats, '[]'::jsonb) ?| array['scramble-2', 'best-ball-2', 'combo-dual', 'vegas-wolf'])
          OR btrim(coalesce(b.pairing_strategy, '')) <> ''
        )
      GROUP BY d
      ORDER BY cnt DESC, d ASC
      LIMIT 1
    ) t;

    IF v_top_date IS NOT NULL AND v_top_date ~ '^\d{4}-\d{2}-\d{2}$' THEN
      v_effective_str := v_top_date;
      v_source := 'leading_vote';
    END IF;
  END IF;

  IF v_effective_str <> '' THEN
    v_effective_date := v_effective_str::date;
    v_lock_date := v_effective_date - 2;
    v_is_locked := (v_today_myt >= v_lock_date);
    v_days_until_lock := (v_lock_date - v_today_myt);
  END IF;

  RETURN jsonb_build_object(
    'effectiveDate', CASE WHEN v_effective_str <> '' THEN v_effective_str ELSE NULL END,
    'dateSource', v_source,
    'lockDate', CASE WHEN v_lock_date IS NOT NULL THEN to_char(v_lock_date, 'YYYY-MM-DD') ELSE NULL END,
    'isLocked', v_is_locked,
    'daysUntilLock', v_days_until_lock
  );
END;
$$;

-- ============================================================================
-- 辅助函数 2：读取最近 300 条赛事助威记录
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
-- 更新辅助函数：聚合 Bukit Jalil Masters 2026 状态（新增 bets 与 lockInfo）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_build_masters_public_state(
  p_event_id text DEFAULT 'masters-2026'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_signups jsonb;
  v_total_voters int := 0;
  v_incomplete_voters int := 0;
  v_date_counts jsonb;
  v_format_counts jsonb;
  v_handicap_counts jsonb;
  v_strategy_counts jsonb;
  v_pair_counts jsonb;
  v_config jsonb;
  v_scores jsonb;
  v_bets jsonb;
  v_lock_info jsonb;
BEGIN
  SELECT coalesce(
    jsonb_object_agg(
      member_id,
      jsonb_build_object(
        'status', status,
        'note', note,
        'updatedAt', updated_at
      )
    ),
    '{}'::jsonb
  )
  INTO v_signups
  FROM public.kl_masters_signups
  WHERE event_id = p_event_id;

  SELECT count(*)::int
  INTO v_total_voters
  FROM public.kl_masters_ballots b
  WHERE b.event_id = p_event_id
    AND jsonb_array_length(coalesce(b.dates, '[]'::jsonb)) >= 1
    AND jsonb_array_length(coalesce(b.formats, '[]'::jsonb)) >= 1
    AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
    AND (
      NOT (coalesce(b.formats, '[]'::jsonb) ?| array['scramble-2', 'best-ball-2', 'combo-dual', 'vegas-wolf'])
      OR btrim(coalesce(b.pairing_strategy, '')) <> ''
    );

  SELECT count(*)::int
  INTO v_incomplete_voters
  FROM public.kl_masters_ballots b
  WHERE b.event_id = p_event_id
    AND NOT (
      jsonb_array_length(coalesce(b.dates, '[]'::jsonb)) >= 1
      AND jsonb_array_length(coalesce(b.formats, '[]'::jsonb)) >= 1
      AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
      AND (
        NOT (coalesce(b.formats, '[]'::jsonb) ?| array['scramble-2', 'best-ball-2', 'combo-dual', 'vegas-wolf'])
        OR btrim(coalesce(b.pairing_strategy, '')) <> ''
      )
    );

  SELECT coalesce(jsonb_object_agg(dt, cnt), '{}'::jsonb)
  INTO v_date_counts
  FROM (
    SELECT d AS dt, count(*)::int AS cnt
    FROM public.kl_masters_ballots b,
         jsonb_array_elements_text(coalesce(b.dates, '[]'::jsonb)) AS d
    WHERE b.event_id = p_event_id
      AND jsonb_array_length(coalesce(b.dates, '[]'::jsonb)) >= 1
      AND jsonb_array_length(coalesce(b.formats, '[]'::jsonb)) >= 1
      AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
      AND (
        NOT (coalesce(b.formats, '[]'::jsonb) ?| array['scramble-2', 'best-ball-2', 'combo-dual', 'vegas-wolf'])
        OR btrim(coalesce(b.pairing_strategy, '')) <> ''
      )
    GROUP BY d
  ) t;

  SELECT coalesce(jsonb_object_agg(fmt, cnt), '{}'::jsonb)
  INTO v_format_counts
  FROM (
    SELECT f AS fmt, count(*)::int AS cnt
    FROM public.kl_masters_ballots b,
         jsonb_array_elements_text(coalesce(b.formats, '[]'::jsonb)) AS f
    WHERE b.event_id = p_event_id
      AND jsonb_array_length(coalesce(b.dates, '[]'::jsonb)) >= 1
      AND jsonb_array_length(coalesce(b.formats, '[]'::jsonb)) >= 1
      AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
      AND (
        NOT (coalesce(b.formats, '[]'::jsonb) ?| array['scramble-2', 'best-ball-2', 'combo-dual', 'vegas-wolf'])
        OR btrim(coalesce(b.pairing_strategy, '')) <> ''
      )
    GROUP BY f
  ) t;

  SELECT coalesce(jsonb_object_agg(target_member, val_map), '{}'::jsonb)
  INTO v_handicap_counts
  FROM (
    SELECT target_member, jsonb_object_agg(stroke_val, cnt) AS val_map
    FROM (
      SELECT kv.key AS target_member, kv.value AS stroke_val, count(*)::int AS cnt
      FROM public.kl_masters_ballots b,
           jsonb_each_text(coalesce(b.handicaps, '{}'::jsonb)) AS kv
      WHERE b.event_id = p_event_id
        AND jsonb_array_length(coalesce(b.dates, '[]'::jsonb)) >= 1
        AND jsonb_array_length(coalesce(b.formats, '[]'::jsonb)) >= 1
        AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
        AND (
          NOT (coalesce(b.formats, '[]'::jsonb) ?| array['scramble-2', 'best-ball-2', 'combo-dual', 'vegas-wolf'])
          OR btrim(coalesce(b.pairing_strategy, '')) <> ''
        )
      GROUP BY kv.key, kv.value
    ) inner_t
    GROUP BY target_member
  ) outer_t;

  SELECT coalesce(jsonb_object_agg(pairing_strategy, cnt), '{}'::jsonb)
  INTO v_strategy_counts
  FROM (
    SELECT pairing_strategy, count(*)::int AS cnt
    FROM public.kl_masters_ballots b
    WHERE b.event_id = p_event_id
      AND btrim(coalesce(b.pairing_strategy, '')) <> ''
      AND jsonb_array_length(coalesce(b.dates, '[]'::jsonb)) >= 1
      AND jsonb_array_length(coalesce(b.formats, '[]'::jsonb)) >= 1
      AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
      AND (
        NOT (coalesce(b.formats, '[]'::jsonb) ?| array['scramble-2', 'best-ball-2', 'combo-dual', 'vegas-wolf'])
        OR btrim(coalesce(b.pairing_strategy, '')) <> ''
      )
    GROUP BY pairing_strategy
  ) t;

  SELECT coalesce(jsonb_object_agg(pair_key, cnt), '{}'::jsonb)
  INTO v_pair_counts
  FROM (
    SELECT p AS pair_key, count(*)::int AS cnt
    FROM public.kl_masters_ballots b,
         jsonb_array_elements_text(coalesce(b.preferred_pairs, '[]'::jsonb)) AS p
    WHERE b.event_id = p_event_id
      AND jsonb_array_length(coalesce(b.dates, '[]'::jsonb)) >= 1
      AND jsonb_array_length(coalesce(b.formats, '[]'::jsonb)) >= 1
      AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
      AND (
        NOT (coalesce(b.formats, '[]'::jsonb) ?| array['scramble-2', 'best-ball-2', 'combo-dual', 'vegas-wolf'])
        OR btrim(coalesce(b.pairing_strategy, '')) <> ''
      )
    GROUP BY p
  ) t;

  SELECT jsonb_build_object(
    'finalDate', final_date,
    'finalFormat', final_format,
    'finalHandicaps', final_handicaps,
    'teams', teams,
    'rulesLocked', rules_locked,
    'updatedAt', updated_at
  )
  INTO v_config
  FROM public.kl_masters_config
  WHERE event_id = p_event_id;

  IF v_config IS NULL THEN
    v_config := jsonb_build_object(
      'finalDate', '',
      'finalFormat', 'net-stroke',
      'finalHandicaps', '{"adx":0,"jhm":1,"jmh":10,"csl":10,"clt":15,"lmz":20,"lj":30}'::jsonb,
      'teams', '[]'::jsonb,
      'rulesLocked', false,
      'updatedAt', NULL
    );
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'memberId', member_id,
        'front9', front9,
        'back9', back9,
        'gross', gross,
        'pars', pars,
        'birdies', birdies,
        'bonusPoints', bonus_points,
        'note', note,
        'updatedAt', updated_at
      )
      ORDER BY gross ASC, updated_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_scores
  FROM public.kl_masters_scores
  WHERE event_id = p_event_id;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'eventId', event_id,
        'bettorUserId', bettor_user_id,
        'bettorUsername', bettor_username,
        'bettorMemberId', bettor_member_id,
        'targetMemberId', target_member_id,
        'joinDinner', join_dinner,
        'note', note,
        'updatedAt', updated_at
      )
      ORDER BY created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_bets
  FROM public.kl_masters_bets
  WHERE event_id = p_event_id;

  v_lock_info := public.kl_masters_get_lock_info(p_event_id);

  RETURN jsonb_build_object(
    'eventId', p_event_id,
    'signups', v_signups,
    'tally', jsonb_build_object(
      'totalVoters', v_total_voters,
      'incompleteVoters', v_incomplete_voters,
      'dateCounts', v_date_counts,
      'formatCounts', v_format_counts,
      'handicapCounts', v_handicap_counts,
      'pairingStrategyCounts', v_strategy_counts,
      'pairCounts', v_pair_counts
    ),
    'config', v_config,
    'scores', v_scores,
    'bets', v_bets,
    'lockInfo', v_lock_info
  );
END;
$$;

-- ============================================================================
-- RPC 1: 切换点赞助威 / 更新加油口号
--   权限：
--     1. 非 7 位核心球友的已注册账号（随时可助威）
--     2. 周六球赛 (booking:YYYY-MM-DD)：本场点「请假 (out)」或未入选已锁阵容的非出战核心球友
--     3. 年终大赛 (masters-2026)：已选择「遗憾缺席 (out)」的核心球友
--   禁止：本场参赛选手助威、禁止给自己点赞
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

  -- 核心球友权限校验：仅当本场不参加时才可为其他参赛球友点赞助威
  IF v_user.squad_member_id IS NOT NULL THEN
    IF v_user.squad_member_id = v_target THEN
      RAISE EXCEPTION '不能给自己点赞助威，把加油送给参赛队友吧！';
    END IF;

    IF v_event_key LIKE 'booking:%' THEN
      v_play_date := substr(v_event_key, 9);
      SELECT signups, selected_partners
      INTO v_booking
      FROM public.kl_weekly_bookings
      WHERE play_date = v_play_date;

      IF FOUND THEN
        v_my_booking_status := lower(coalesce(v_booking.signups -> v_user.squad_member_id ->> 'status', ''));
        v_has_locked_lineup := jsonb_array_length(coalesce(v_booking.selected_partners, '[]'::jsonb)) > 0;
        v_is_in_lineup := (
          v_user.squad_member_id = 'jmh'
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

-- ============================================================================
-- RPC 2: 年终大赛 1对1 独家押注 & 晚饭局登记
--   - 开赛前 2 天自动锁定停止
--   - 仅非 7 位核心球友 OR 大赛「遗憾缺席 (out)」核心球友可押注
--   - 只能押注「确认参赛 (in)」的球友，1人1注、1人仅被押1次
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_masters_place_bet(
  p_token text,
  p_target_member_id text,
  p_join_dinner boolean DEFAULT true,
  p_note text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user record;
  v_target text := lower(btrim(coalesce(p_target_member_id, '')));
  v_clean_note text := left(btrim(coalesce(p_note, '')), 40);
  v_lock_info jsonb;
  v_my_signup text;
  v_target_signup text;
  v_existing_my_bet record;
  v_existing_target_bet record;
BEGIN
  IF NULLIF(btrim(coalesce(p_token, '')), '') IS NULL THEN
    RAISE EXCEPTION '请先登录后再参与年终大赛押注';
  END IF;

  v_lock_info := public.kl_masters_get_lock_info('masters-2026');
  IF coalesce((v_lock_info ->> 'isLocked')::boolean, false) THEN
    RAISE EXCEPTION '年终大赛押注已于开赛前 2 天（% 00:00 MYT）自动锁定停止！',
      coalesce(v_lock_info ->> 'lockDate', '');
  END IF;

  SELECT u.id, u.username, u.squad_member_id
  INTO v_user
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF NOT FOUND THEN
    RAISE EXCEPTION '登录状态已失效，请重新登录';
  END IF;

  IF v_target NOT IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj') THEN
    RAISE EXCEPTION '无效的参赛球友代码';
  END IF;

  -- 校验押注人资格：非 7 位核心球友 OR 大赛缺席的核心球友
  IF v_user.squad_member_id IS NOT NULL THEN
    IF v_user.squad_member_id = v_target THEN
      RAISE EXCEPTION '不能押注自己！';
    END IF;

    SELECT status
    INTO v_my_signup
    FROM public.kl_masters_signups
    WHERE event_id = 'masters-2026'
      AND member_id = v_user.squad_member_id;

    IF coalesce(v_my_signup, '') <> 'out' THEN
      RAISE EXCEPTION '年终大赛押注仅限非 7 位核心球友，或已选择「遗憾缺席」不参赛的核心球友参与';
    END IF;
  END IF;

  -- 校验被押注对象必须是已确认参赛球友
  SELECT status
  INTO v_target_signup
  FROM public.kl_masters_signups
  WHERE event_id = 'masters-2026'
    AND member_id = v_target;

  IF coalesce(v_target_signup, '') <> 'in' THEN
    RAISE EXCEPTION '只能押注已「确认参赛」的年终大赛球友';
  END IF;

  -- 校验该参赛球友是否已被他人押注（1对1 独占）
  SELECT bettor_user_id, bettor_username, bettor_member_id
  INTO v_existing_target_bet
  FROM public.kl_masters_bets
  WHERE event_id = 'masters-2026'
    AND target_member_id = v_target;

  IF FOUND AND v_existing_target_bet.bettor_user_id <> v_user.id THEN
    RAISE EXCEPTION '% 已被 % 抢先押注（每位参赛球友只能被押注 1 次）',
      upper(v_target),
      CASE
        WHEN v_existing_target_bet.bettor_member_id IS NOT NULL
          THEN upper(v_existing_target_bet.bettor_member_id)
        ELSE '@' || v_existing_target_bet.bettor_username
      END;
  END IF;

  -- 校验当前用户是否已押注过其他参赛球友（1人仅限押注 1 位）
  SELECT id, target_member_id
  INTO v_existing_my_bet
  FROM public.kl_masters_bets
  WHERE event_id = 'masters-2026'
    AND bettor_user_id = v_user.id;

  IF FOUND THEN
    IF v_existing_my_bet.target_member_id <> v_target THEN
      RAISE EXCEPTION '你已经押注了 %（每位球友只能押注 1 位参赛球友，如需更换请先取消当前押注）',
        upper(v_existing_my_bet.target_member_id);
    END IF;

    UPDATE public.kl_masters_bets
    SET join_dinner = coalesce(p_join_dinner, true),
        note = v_clean_note,
        bettor_username = v_user.username,
        updated_at = now()
    WHERE id = v_existing_my_bet.id;
  ELSE
    INSERT INTO public.kl_masters_bets (
      event_id, bettor_user_id, bettor_username, bettor_member_id, target_member_id, join_dinner, note
    )
    VALUES (
      'masters-2026', v_user.id, v_user.username, v_user.squad_member_id, v_target, coalesce(p_join_dinner, true), v_clean_note
    );
  END IF;

  RETURN public.kl_build_masters_public_state('masters-2026');
END;
$$;

-- ============================================================================
-- RPC 3: 取消本人年终大赛押注（仅赛前 2 天锁定前允许取消）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_masters_cancel_bet(
  p_token text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user_id uuid;
  v_lock_info jsonb;
BEGIN
  IF NULLIF(btrim(coalesce(p_token, '')), '') IS NULL THEN
    RAISE EXCEPTION '请先登录';
  END IF;

  v_lock_info := public.kl_masters_get_lock_info('masters-2026');
  IF coalesce((v_lock_info ->> 'isLocked')::boolean, false) THEN
    RAISE EXCEPTION '年终大赛押注已于开赛前 2 天（% 00:00 MYT）自动锁定，无法再取消或更改！',
      coalesce(v_lock_info ->> 'lockDate', '');
  END IF;

  SELECT u.id
  INTO v_user_id
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION '登录状态已失效，请重新登录';
  END IF;

  DELETE FROM public.kl_masters_bets
  WHERE event_id = 'masters-2026'
    AND bettor_user_id = v_user_id;

  RETURN public.kl_build_masters_public_state('masters-2026');
END;
$$;

-- ============================================================================
-- RPC 4: 更新年终大赛报名 RPC — 切换参赛/缺席时自动维护押注与助威一致性
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_masters_rsvp(
  p_token text,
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
  v_clean_status text := lower(btrim(coalesce(p_status, '')));
BEGIN
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS NULL THEN
    RAISE EXCEPTION '仅 7 位核心球友登录后可报名 Bukit Jalil Masters';
  END IF;

  IF v_clean_status NOT IN ('in', 'maybe', 'out') THEN
    RAISE EXCEPTION '无效的报名状态';
  END IF;

  v_target := coalesce(NULLIF(lower(btrim(coalesce(p_target_member_id, ''))), ''), v_caller);
  IF v_target NOT IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj') THEN
    RAISE EXCEPTION '无效的球友 ID';
  END IF;

  IF v_target <> v_caller AND v_caller <> 'jmh' THEN
    RAISE EXCEPTION '只能修改自己的参赛状态（仅 JMH 队长可代其他球友调整）';
  END IF;

  INSERT INTO public.kl_masters_signups (event_id, member_id, status, note, updated_at)
  VALUES ('masters-2026', v_target, v_clean_status, left(btrim(coalesce(p_note, '')), 60), now())
  ON CONFLICT (event_id, member_id) DO UPDATE SET
    status = EXCLUDED.status,
    note = EXCLUDED.note,
    updated_at = now();

  -- 若改为确认参赛/待定：清理该核心球友作为「不参赛者」提交的押注与大赛助威
  IF v_clean_status <> 'out' THEN
    DELETE FROM public.kl_masters_bets
    WHERE event_id = 'masters-2026'
      AND bettor_member_id = v_target;

    DELETE FROM public.kl_event_cheers
    WHERE event_key = 'masters-2026'
      AND user_id IN (
        SELECT id FROM public.kl_users WHERE squad_member_id = v_target
      );
  END IF;

  -- 若改为遗憾缺席（不再参赛）：释放押在该球友身上的押注名额，避免押注人被锁在退赛选手上
  IF v_clean_status = 'out' THEN
    DELETE FROM public.kl_masters_bets
    WHERE event_id = 'masters-2026'
      AND target_member_id = v_target;
  END IF;

  RETURN public.kl_build_masters_public_state('masters-2026');
END;
$$;

-- ============================================================================
-- RPC 5: 更新年终大赛匿名投票 RPC — 新增「开赛前 2 天自动锁定停止」校验
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_masters_submit_ballot(
  p_token text,
  p_dates jsonb DEFAULT '[]'::jsonb,
  p_formats jsonb DEFAULT '[]'::jsonb,
  p_handicaps jsonb DEFAULT '{}'::jsonb,
  p_pairing_strategy text DEFAULT '',
  p_preferred_pairs jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
  v_lock_info jsonb;
  v_clean_dates jsonb := '[]'::jsonb;
  v_clean_formats jsonb := '[]'::jsonb;
  v_clean_handicaps jsonb := '{}'::jsonb;
  v_clean_strategy text := btrim(coalesce(p_pairing_strategy, ''));
  v_clean_pairs jsonb := '[]'::jsonb;
  v_val text;
  v_kv record;
  v_p1 text;
  v_p2 text;
  v_canon_pair text;
BEGIN
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS NULL THEN
    RAISE EXCEPTION '请先使用 7 位核心球友账号登录后再进行匿名投票';
  END IF;

  -- 赛前 2 天自动锁定校验
  v_lock_info := public.kl_masters_get_lock_info('masters-2026');
  IF coalesce((v_lock_info ->> 'isLocked')::boolean, false) THEN
    RAISE EXCEPTION '年终大赛各项选项投票已于开赛前 2 天（% 00:00 MYT）自动锁定停止！',
      coalesce(v_lock_info ->> 'lockDate', '');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.kl_masters_signups
    WHERE event_id = 'masters-2026'
      AND member_id = v_caller
      AND status = 'in'
  ) THEN
    RAISE EXCEPTION '请先点击「确认参赛」报名后，再参与匿名投票';
  END IF;

  SELECT coalesce(jsonb_agg(d), '[]'::jsonb)
  INTO v_clean_dates
  FROM (
    SELECT DISTINCT d
    FROM jsonb_array_elements_text(coalesce(p_dates, '[]'::jsonb)) AS d
    WHERE d IN ('2026-12-25', '2026-12-26', '2027-01-01', '2027-01-02', '2027-01-09')
    LIMIT 1
  ) sub_d;

  SELECT coalesce(jsonb_agg(f), '[]'::jsonb)
  INTO v_clean_formats
  FROM (
    SELECT DISTINCT f
    FROM jsonb_array_elements_text(coalesce(p_formats, '[]'::jsonb)) AS f
    WHERE f IN (
      'net-stroke',
      'scramble-2',
      'best-ball-2',
      'skins',
      'stableford',
      'match-play',
      'vegas-wolf',
      'combo-dual'
    )
    LIMIT 1
  ) sub_f;

  FOR v_kv IN
    SELECT lower(btrim(key)) AS m_id, btrim(value) AS stroke_txt
    FROM jsonb_each_text(coalesce(p_handicaps, '{}'::jsonb))
  LOOP
    IF v_kv.m_id = 'jhm' AND v_kv.stroke_txt IN ('0', '1', '2') THEN
      v_clean_handicaps := v_clean_handicaps || jsonb_build_object('jhm', v_kv.stroke_txt::int);
    ELSIF v_kv.m_id IN ('jmh', 'csl', 'clt') AND v_kv.stroke_txt IN ('5', '10', '15') THEN
      v_clean_handicaps := v_clean_handicaps || jsonb_build_object(v_kv.m_id, v_kv.stroke_txt::int);
    ELSIF v_kv.m_id = 'lmz' AND v_kv.stroke_txt IN ('15', '20', '25') THEN
      v_clean_handicaps := v_clean_handicaps || jsonb_build_object('lmz', v_kv.stroke_txt::int);
    ELSIF v_kv.m_id = 'lj' AND v_kv.stroke_txt IN ('25', '30', '35') THEN
      v_clean_handicaps := v_clean_handicaps || jsonb_build_object('lj', v_kv.stroke_txt::int);
    END IF;
  END LOOP;

  IF jsonb_array_length(v_clean_dates) < 1 THEN
    RAISE EXCEPTION '请先在第 1 步选择 1 个比赛日期';
  END IF;

  IF jsonb_array_length(v_clean_formats) < 1 THEN
    RAISE EXCEPTION '请先在第 2 步选择 1 种比赛方式';
  END IF;

  IF NOT (v_clean_handicaps ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']) THEN
    RAISE EXCEPTION '「个人赛 7 人让杆」为必投项，请投满全部 6 位待投球友（JHM/JMH/CSL/CLT/LMZ/LJ）后再提交';
  END IF;

  IF v_clean_strategy NOT IN ('', 'snake-balanced', 'live-draw', 'rivalry-fun', 'tier-matched') THEN
    v_clean_strategy := '';
  END IF;

  IF (v_clean_formats ?| array['scramble-2', 'best-ball-2', 'combo-dual', 'vegas-wolf'])
     AND v_clean_strategy = '' THEN
    RAISE EXCEPTION '「分组赛分队方式」为必投项，请先选择分队方式（不能只投热门两两搭档）';
  END IF;

  FOR v_val IN
    SELECT value
    FROM jsonb_array_elements_text(coalesce(p_preferred_pairs, '[]'::jsonb))
    LIMIT 10
  LOOP
    v_p1 := lower(btrim(split_part(v_val, '+', 1)));
    v_p2 := lower(btrim(split_part(v_val, '+', 2)));
    IF v_p1 IN ('adx','jhm','jmh','csl','clt','lmz','lj')
       AND v_p2 IN ('adx','jhm','jmh','csl','clt','lmz','lj')
       AND v_p1 <> v_p2 THEN
      v_canon_pair := CASE WHEN v_p1 < v_p2 THEN v_p1 || '+' || v_p2 ELSE v_p2 || '+' || v_p1 END;
      IF NOT (v_clean_pairs ? v_canon_pair) AND jsonb_array_length(v_clean_pairs) < 3 THEN
        v_clean_pairs := v_clean_pairs || to_jsonb(v_canon_pair);
      END IF;
    END IF;
  END LOOP;

  INSERT INTO public.kl_masters_ballots (
    event_id, voter_member_id, dates, formats, handicaps, pairing_strategy, preferred_pairs, updated_at
  )
  VALUES (
    'masters-2026', v_caller, v_clean_dates, v_clean_formats, v_clean_handicaps, v_clean_strategy, v_clean_pairs, now()
  )
  ON CONFLICT (event_id, voter_member_id) DO UPDATE SET
    dates = EXCLUDED.dates,
    formats = EXCLUDED.formats,
    handicaps = EXCLUDED.handicaps,
    pairing_strategy = EXCLUDED.pairing_strategy,
    preferred_pairs = EXCLUDED.preferred_pairs,
    updated_at = now();

  RETURN jsonb_build_object(
    'masters2026', public.kl_build_masters_public_state('masters-2026'),
    'myBallot', jsonb_build_object(
      'dates', v_clean_dates,
      'formats', v_clean_formats,
      'handicaps', v_clean_handicaps,
      'pairingStrategy', v_clean_strategy,
      'preferredPairs', v_clean_pairs,
      'updatedAt', now()
    )
  );
END;
$$;

-- ============================================================================
-- RPC 6: 更新公共状态 kl_get_state() — 完整保留全部既有字段 + eventCheers + masters2026(含 bets/lockInfo)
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
GRANT EXECUTE ON FUNCTION public.kl_masters_place_bet(text, text, boolean, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_masters_cancel_bet(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_masters_rsvp(text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_masters_submit_ballot(text, jsonb, jsonb, jsonb, text, jsonb) TO anon, authenticated;
