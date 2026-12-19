-- ============================================================================
-- KL Fairway · 升级脚本：2026 年终大赛精简版（已定个人+分组双轨赛 + 方案一/方案三投票）
-- 特性：
--   1. 比赛日期聚焦为 12/25（周五）与 12/26（周六）二选一
--   2. 比赛方式锁定为「个人 + 分组双轨赛 (combo-dual)」
--   3. 取消旧的蛇形/抽签等分队方式，改用 pairing_strategy 字段记录「双轨赛 3 人受罚玩法」二选一：
--      - dual-points      : 方案一 · 双榜综合排名积分（个人名次 + 团队名次×2，最高 3 人受罚）
--      - dual-team-shield : 方案三 · 团队冠军免死 + 个人榜定生死（冠军队免罚，其余净杆最差 3 人受罚）
--   4. 保留 7 人参赛报名、7 人让杆匿名投票与热门两两搭伙推荐（自由组合，不限蛇形）
--   5. 保留已投日期/让杆/搭档数据，补投双轨玩法后即算完整有效票
-- 用法：登录 Supabase → SQL Editor → New query → 粘贴全部内容 → Run
-- ============================================================================

CREATE OR REPLACE FUNCTION public.kl_masters_get_lock_info(p_event_id text DEFAULT 'masters-2026')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_final_date text;
  v_leading_date text;
  v_effective_date text := NULL;
  v_source text := 'none';
  v_lock_date date := NULL;
  v_today_myt date := (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date;
  v_is_locked boolean := false;
  v_days_until_lock int := NULL;
BEGIN
  SELECT NULLIF(btrim(coalesce(final_date, '')), '')
  INTO v_final_date
  FROM public.kl_masters_config
  WHERE event_id = p_event_id;

  IF v_final_date IS NOT NULL AND v_final_date ~ '^\d{4}-\d{2}-\d{2}$' THEN
    v_effective_date := v_final_date;
    v_source := 'official';
  ELSE
    SELECT dt
    INTO v_leading_date
    FROM (
      SELECT d AS dt, count(*)::int AS cnt
      FROM public.kl_masters_ballots b
      CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(b.dates, '[]'::jsonb)) AS d
      WHERE b.event_id = p_event_id
        AND d IN ('2026-12-25', '2026-12-26')
        AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
        AND btrim(coalesce(b.pairing_strategy, '')) IN ('dual-points', 'dual-team-shield')
      GROUP BY d
      ORDER BY cnt DESC, d ASC
      LIMIT 1
    ) t;

    IF v_leading_date IS NULL THEN
      -- Fallback to any ballot with 12/25 or 12/26 while voters are transitioning
      SELECT dt
      INTO v_leading_date
      FROM (
        SELECT d AS dt, count(*)::int AS cnt
        FROM public.kl_masters_ballots b
        CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(b.dates, '[]'::jsonb)) AS d
        WHERE b.event_id = p_event_id
          AND d IN ('2026-12-25', '2026-12-26')
        GROUP BY d
        ORDER BY cnt DESC, d ASC
        LIMIT 1
      ) t2;
    END IF;

    IF v_leading_date IS NOT NULL AND v_leading_date ~ '^\d{4}-\d{2}-\d{2}$' THEN
      v_effective_date := v_leading_date;
      v_source := 'leading_vote';
    END IF;
  END IF;

  IF v_effective_date IS NOT NULL THEN
    v_lock_date := (v_effective_date::date - 2);
    v_is_locked := (v_today_myt >= v_lock_date);
    v_days_until_lock := (v_lock_date - v_today_myt);
  END IF;

  RETURN jsonb_build_object(
    'effectiveDate', v_effective_date,
    'dateSource', v_source,
    'lockDate', CASE WHEN v_lock_date IS NOT NULL THEN to_char(v_lock_date, 'YYYY-MM-DD') ELSE NULL END,
    'isLocked', v_is_locked,
    'daysUntilLock', v_days_until_lock
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.kl_build_masters_public_state(p_event_id text DEFAULT 'masters-2026')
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

  -- Complete ballot for final dual-track phase:
  -- 12/25 or 12/26 date + all 6 handicaps + dual-track scheme (dual-points / dual-team-shield)
  SELECT count(*)::int
  INTO v_total_voters
  FROM public.kl_masters_ballots b
  WHERE b.event_id = p_event_id
    AND (coalesce(b.dates, '[]'::jsonb) ?| array['2026-12-25', '2026-12-26'])
    AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
    AND btrim(coalesce(b.pairing_strategy, '')) IN ('dual-points', 'dual-team-shield');

  SELECT count(*)::int
  INTO v_incomplete_voters
  FROM public.kl_masters_ballots b
  WHERE b.event_id = p_event_id
    AND NOT (
      (coalesce(b.dates, '[]'::jsonb) ?| array['2026-12-25', '2026-12-26'])
      AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
      AND btrim(coalesce(b.pairing_strategy, '')) IN ('dual-points', 'dual-team-shield')
    );

  -- Date votes (12/25 & 12/26 across all submitted ballots so prior date votes stay visible!)
  SELECT coalesce(jsonb_object_agg(dt, cnt), '{}'::jsonb)
  INTO v_date_counts
  FROM (
    SELECT d AS dt, count(*)::int AS cnt
    FROM public.kl_masters_ballots b
    CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(b.dates, '[]'::jsonb)) AS d
    WHERE b.event_id = p_event_id
      AND d IN ('2026-12-25', '2026-12-26')
    GROUP BY d
  ) t;

  -- Format counts (kept for compatibility; locked to combo-dual)
  SELECT coalesce(jsonb_object_agg(fmt, cnt), '{}'::jsonb)
  INTO v_format_counts
  FROM (
    SELECT f AS fmt, count(*)::int AS cnt
    FROM public.kl_masters_ballots b
    CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(b.formats, '[]'::jsonb)) AS f
    WHERE b.event_id = p_event_id
    GROUP BY f
  ) t;

  -- Handicap votes (across all ballots that filled handicaps so prior votes remain intact!)
  SELECT coalesce(jsonb_object_agg(target_member, val_map), '{}'::jsonb)
  INTO v_handicap_counts
  FROM (
    SELECT target_member, jsonb_object_agg(stroke_val, cnt) AS val_map
    FROM (
      SELECT kv.key AS target_member, kv.value AS stroke_val, count(*)::int AS cnt
      FROM public.kl_masters_ballots b
      CROSS JOIN LATERAL jsonb_each_text(coalesce(b.handicaps, '{}'::jsonb)) AS kv(key, value)
      WHERE b.event_id = p_event_id
        AND coalesce(b.handicaps, '{}'::jsonb) ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']
      GROUP BY kv.key, kv.value
    ) inner_t
    GROUP BY target_member
  ) outer_t;

  -- Dual-track punishment rule votes (ONLY count the 2 new options: dual-points & dual-team-shield)
  SELECT coalesce(jsonb_object_agg(strat, cnt), '{}'::jsonb)
  INTO v_strategy_counts
  FROM (
    SELECT btrim(pairing_strategy) AS strat, count(*)::int AS cnt
    FROM public.kl_masters_ballots b
    WHERE b.event_id = p_event_id
      AND btrim(coalesce(b.pairing_strategy, '')) IN ('dual-points', 'dual-team-shield')
    GROUP BY btrim(pairing_strategy)
  ) t;

  -- Preferred 2-player pairs (keep all prior & new pair votes!)
  SELECT coalesce(jsonb_object_agg(pair_key, cnt), '{}'::jsonb)
  INTO v_pair_counts
  FROM (
    SELECT p AS pair_key, count(*)::int AS cnt
    FROM public.kl_masters_ballots b
    CROSS JOIN LATERAL jsonb_array_elements_text(coalesce(b.preferred_pairs, '[]'::jsonb)) AS p
    WHERE b.event_id = p_event_id
    GROUP BY p
  ) t;

  SELECT jsonb_build_object(
    'finalDate', coalesce(final_date, ''),
    'finalFormat', CASE WHEN coalesce(final_format, '') = '' THEN 'combo-dual' ELSE final_format END,
    'finalHandicaps', coalesce(final_handicaps, '{}'::jsonb),
    'teams', coalesce(teams, '[]'::jsonb),
    'rulesLocked', coalesce(rules_locked, false),
    'updatedAt', updated_at
  )
  INTO v_config
  FROM public.kl_masters_config
  WHERE event_id = p_event_id;

  IF v_config IS NULL THEN
    v_config := jsonb_build_object(
      'finalDate', '',
      'finalFormat', 'combo-dual',
      'finalHandicaps', '{}'::jsonb,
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
      ORDER BY gross ASC, back9 ASC
    ),
    '[]'::jsonb
  )
  INTO v_scores
  FROM public.kl_masters_scores
  WHERE event_id = p_event_id;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', b.id,
        'eventId', b.event_id,
        'bettorUserId', b.bettor_user_id,
        'bettorUsername', coalesce(u.username, '球友'),
        'bettorMemberId', u.squad_member_id,
        'targetMemberId', b.target_member_id,
        'joinDinner', b.join_dinner,
        'note', b.note,
        'updatedAt', b.updated_at
      )
      ORDER BY b.updated_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_bets
  FROM public.kl_masters_bets b
  LEFT JOIN public.kl_users u ON u.id = b.bettor_user_id
  WHERE b.event_id = p_event_id;

  v_lock_info := public.kl_masters_get_lock_info(p_event_id);

  RETURN jsonb_build_object(
    'eventId', p_event_id,
    'signups', coalesce(v_signups, '{}'::jsonb),
    'tally', jsonb_build_object(
      'totalVoters', v_total_voters,
      'incompleteVoters', v_incomplete_voters,
      'dateCounts', coalesce(v_date_counts, '{}'::jsonb),
      'formatCounts', coalesce(v_format_counts, '{}'::jsonb),
      'handicapCounts', coalesce(v_handicap_counts, '{}'::jsonb),
      'pairingStrategyCounts', coalesce(v_strategy_counts, '{}'::jsonb),
      'pairCounts', coalesce(v_pair_counts, '{}'::jsonb)
    ),
    'config', v_config,
    'scores', coalesce(v_scores, '[]'::jsonb),
    'bets', coalesce(v_bets, '[]'::jsonb),
    'lockInfo', v_lock_info
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.kl_masters_submit_ballot(
  p_token text,
  p_dates jsonb DEFAULT '[]'::jsonb,
  p_formats jsonb DEFAULT '["combo-dual"]'::jsonb,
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
  v_clean_formats jsonb := '["combo-dual"]'::jsonb;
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
    WHERE d IN ('2026-12-25', '2026-12-26')
    LIMIT 1
  ) sub_d;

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
    RAISE EXCEPTION '请先在第 1 步选择比赛日期（12/25 或 12/26）';
  END IF;

  IF v_clean_strategy NOT IN ('dual-points', 'dual-team-shield') THEN
    RAISE EXCEPTION '请先在第 2 步选择 1 种「双轨赛 3 人受罚玩法」（方案一或方案三）';
  END IF;

  IF NOT (v_clean_handicaps ?& array['jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj']) THEN
    RAISE EXCEPTION '「个人让杆」为必投项，请投满全部 6 位待投球友（JHM/JMH/CSL/CLT/LMZ/LJ）后再提交';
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

GRANT EXECUTE ON FUNCTION public.kl_masters_get_lock_info(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_build_masters_public_state(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kl_masters_submit_ballot(text, jsonb, jsonb, jsonb, text, jsonb) TO anon, authenticated;
