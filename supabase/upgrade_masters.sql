-- ============================================================================
-- KL Fairway · 升级脚本：2026 年终总决赛「Bukit Jalil Masters」报名与匿名投票
-- 特性：
--   1. 7 位核心球友 (ADX/JHM/JMH/CSL/CLT/LMZ/LJ) 登录后可报名参赛并参与全部匿名投票
--   2. 真正数据库级匿名：公共接口 kl_get_state() 只返回汇总票数 (tally)，绝不返回谁投了什么
--   3. 每人 1 张选票（可随时修改更新），登录者仅可通过 kl_masters_get_my_ballot() 查看自己的选票
--   4. 涵盖：日期投票（可多选）、赛制投票（8种）、个人赛让杆投票、分组赛两两搭伙投票
-- 用法：登录 Supabase → SQL Editor → New query → 粘贴全部内容 → Run
-- ============================================================================

-- 1. 年终总决赛报名表（实名展示谁报名参赛）
CREATE TABLE IF NOT EXISTS public.kl_masters_signups (
  event_id text NOT NULL DEFAULT 'masters-2026',
  member_id text NOT NULL CHECK (
    member_id IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj')
  ),
  status text NOT NULL CHECK (status IN ('in', 'maybe', 'out')),
  note text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, member_id)
);

-- 2. 年终总决赛匿名选票表（开启 RLS，禁止直接查询，公共接口仅输出聚合计数）
CREATE TABLE IF NOT EXISTS public.kl_masters_ballots (
  event_id text NOT NULL DEFAULT 'masters-2026',
  voter_member_id text NOT NULL CHECK (
    voter_member_id IN ('adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj')
  ),
  dates jsonb NOT NULL DEFAULT '[]'::jsonb,
  formats jsonb NOT NULL DEFAULT '[]'::jsonb,
  handicaps jsonb NOT NULL DEFAULT '{}'::jsonb,
  pairing_strategy text NOT NULL DEFAULT '',
  preferred_pairs jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, voter_member_id)
);

ALTER TABLE public.kl_masters_signups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kl_masters_ballots ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 内部辅助函数：聚合 Bukit Jalil Masters 2026 报名与纯匿名投票统计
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
  v_date_counts jsonb;
  v_format_counts jsonb;
  v_handicap_counts jsonb;
  v_strategy_counts jsonb;
  v_pair_counts jsonb;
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
  FROM public.kl_masters_ballots
  WHERE event_id = p_event_id;

  SELECT coalesce(jsonb_object_agg(dt, cnt), '{}'::jsonb)
  INTO v_date_counts
  FROM (
    SELECT d AS dt, count(*)::int AS cnt
    FROM public.kl_masters_ballots b,
         jsonb_array_elements_text(coalesce(b.dates, '[]'::jsonb)) AS d
    WHERE b.event_id = p_event_id
    GROUP BY d
  ) t;

  SELECT coalesce(jsonb_object_agg(fmt, cnt), '{}'::jsonb)
  INTO v_format_counts
  FROM (
    SELECT f AS fmt, count(*)::int AS cnt
    FROM public.kl_masters_ballots b,
         jsonb_array_elements_text(coalesce(b.formats, '[]'::jsonb)) AS f
    WHERE b.event_id = p_event_id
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
      GROUP BY kv.key, kv.value
    ) inner_t
    GROUP BY target_member
  ) outer_t;

  SELECT coalesce(jsonb_object_agg(pairing_strategy, cnt), '{}'::jsonb)
  INTO v_strategy_counts
  FROM (
    SELECT pairing_strategy, count(*)::int AS cnt
    FROM public.kl_masters_ballots
    WHERE event_id = p_event_id
      AND btrim(coalesce(pairing_strategy, '')) <> ''
    GROUP BY pairing_strategy
  ) t;

  SELECT coalesce(jsonb_object_agg(pair_key, cnt), '{}'::jsonb)
  INTO v_pair_counts
  FROM (
    SELECT p AS pair_key, count(*)::int AS cnt
    FROM public.kl_masters_ballots b,
         jsonb_array_elements_text(coalesce(b.preferred_pairs, '[]'::jsonb)) AS p
    WHERE b.event_id = p_event_id
    GROUP BY p
  ) t;

  RETURN jsonb_build_object(
    'eventId', p_event_id,
    'signups', v_signups,
    'tally', jsonb_build_object(
      'totalVoters', v_total_voters,
      'dateCounts', v_date_counts,
      'formatCounts', v_format_counts,
      'handicapCounts', v_handicap_counts,
      'pairingStrategyCounts', v_strategy_counts,
      'pairCounts', v_pair_counts
    )
  );
END;
$$;

-- ============================================================================
-- 更新公共状态 RPC：保留原有全部字段 + 新增 masters2026（纯聚合匿名票数）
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

  RETURN jsonb_build_object(
    'claimedMemberIds', v_claimed,
    'memberStats', v_stats,
    'rounds', v_rounds,
    'avatars', v_avatars,
    'gamePbs', v_game_pbs,
    'weeklyBookings', v_bookings,
    'masters2026', v_masters
  );
END;
$$;

-- ============================================================================
-- RPC: 年终总决赛参赛报名（7 位核心球友可报自己，JMH 队长可代标）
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

  RETURN public.kl_build_masters_public_state('masters-2026');
END;
$$;

-- ============================================================================
-- RPC: 获取当前登录球友自己的匿名选票（严格仅返回本人，不可查他人）
-- ============================================================================
CREATE OR REPLACE FUNCTION public.kl_masters_get_my_ballot(
  p_token text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller text;
  v_row public.kl_masters_ballots%ROWTYPE;
BEGIN
  SELECT u.squad_member_id
  INTO v_caller
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF v_caller IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_row
  FROM public.kl_masters_ballots
  WHERE event_id = 'masters-2026'
    AND voter_member_id = v_caller;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'dates', v_row.dates,
    'formats', v_row.formats,
    'handicaps', v_row.handicaps,
    'pairingStrategy', v_row.pairing_strategy,
    'preferredPairs', v_row.preferred_pairs,
    'updatedAt', v_row.updated_at
  );
END;
$$;

-- ============================================================================
-- RPC: 提交/更新当前球友的匿名选票（1 人 1 票，绝不对外公开投票人身份）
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

  -- 1. 过滤合法日期选项（单选，仅保留 1 项）
  SELECT coalesce(jsonb_agg(d), '[]'::jsonb)
  INTO v_clean_dates
  FROM (
    SELECT DISTINCT d
    FROM jsonb_array_elements_text(coalesce(p_dates, '[]'::jsonb)) AS d
    WHERE d IN ('2026-12-25', '2026-12-26', '2027-01-01', '2027-01-02', '2027-01-09')
    LIMIT 1
  ) sub_d;

  -- 2. 过滤合法赛制选项（单选，仅保留 1 项）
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

  -- 3. 校验每位球友的让杆档位（ADX 固定 0 杆无需投票）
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

  -- 4. 校验分组策略
  IF v_clean_strategy NOT IN ('', 'snake-balanced', 'live-draw', 'rivalry-fun', 'tier-matched') THEN
    v_clean_strategy := '';
  END IF;

  -- 5. 校验自定义推荐两两搭档（最多 3 对，标准化为 a+b 顺序去重）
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
      IF NOT (v_clean_pairs ? v_canon_pair) AND jsonb_array_length(v_clean_pairs) < 1 THEN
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

GRANT EXECUTE ON FUNCTION public.kl_get_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_masters_rsvp(text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_masters_get_my_ballot(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_masters_submit_ballot(text, jsonb, jsonb, jsonb, text, jsonb) TO anon, authenticated;
